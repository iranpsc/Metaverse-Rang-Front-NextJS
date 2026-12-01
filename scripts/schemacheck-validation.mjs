import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const API_URL = "https://schemacheck.dev/api/v1/validate";
const OUTPUT_DIR = join(process.cwd(), "playwright-report");
const INPUT_PATH = join(OUTPUT_DIR, "schemacheck-input.json");

// Types listed by SchemaCheck's published API reference. Other Schema.org
// types remain covered by the repository's own registry and schema tests.
const SUPPORTED_TYPES = new Set([
  "Article", "NewsArticle", "BlogPosting", "Product", "LocalBusiness",
  "Organization", "BreadcrumbList", "WebSite", "FAQPage", "Review",
  "Recipe", "Event", "VideoObject", "SoftwareApplication", "JobPosting",
  "Course", "ItemList", "QAPage", "ProductGroup", "Book", "Dataset",
  "DiscussionForumPosting", "EmployerAggregateRating", "Movie", "ImageObject",
  "ProfilePage", "MerchantReturnPolicy", "OfferShippingDetails", "ClaimReview",
  "MathSolver", "Quiz", "LoyaltyProgram", "VacationRental", "CreativeWork",
  "HowTo", "SpecialAnnouncement", "Vehicle",
]);

function normalizeType(type) {
  if (typeof type !== "string") return [];
  const normalized = type.replace(/^https?:\/\/schema\.org\//i, "").replace(/^schema:/i, "");
  return normalized.split(/[\s,]+/).filter(Boolean);
}

function collectTypes(value, output = []) {
  if (Array.isArray(value)) {
    for (const item of value) collectTypes(item, output);
    return output;
  }
  if (!value || typeof value !== "object") return output;
  const object = value;
  for (const type of normalizeType(object["@type"])) output.push(type);
  if (Array.isArray(object["@graph"])) collectTypes(object["@graph"], output);
  return output;
}

function formatIssue(issue) {
  const property = issue?.property ? ` [${issue.property}]` : "";
  const message = issue?.message ?? "Unspecified validation issue";
  const fix = issue?.fix ? ` Fix: ${issue.fix}` : "";
  return `${message}${property}.${fix}`;
}

const apiKey = process.env.SCHEMACHECK_API_KEY?.trim();
if (!apiKey) {
  throw new Error("SCHEMACHECK_API_KEY is required. Add it as a GitHub Actions repository secret; SchemaCheck CI validation cannot be silently skipped.");
}

const input = JSON.parse(await readFile(INPUT_PATH, "utf8"));
if (!Array.isArray(input.payloads) || input.payloads.length === 0) {
  throw new Error(`SchemaCheck input is missing or empty: ${INPUT_PATH}. Run the schema E2E test first.`);
}

const payloads = input.payloads.filter((entry) => entry?.jsonld && typeof entry.jsonld === "object");
const expectedTypes = new Set(payloads.flatMap((entry) =>
  collectTypes(entry.jsonld).filter((type) => SUPPORTED_TYPES.has(type)),
));
if (expectedTypes.size === 0) {
  throw new Error("No SchemaCheck-supported schema types were emitted by the route/locale E2E test.");
}

console.log(`Submitting ${payloads.length} distinct JSON-LD payload(s) in one SchemaCheck API request.`);
const response = await fetch(API_URL, {
  method: "POST",
  headers: {
    "content-type": "application/json",
    "x-api-key": apiKey,
  },
  body: JSON.stringify({ jsonld: payloads.map((entry) => entry.jsonld) }),
  signal: AbortSignal.timeout(60_000),
});

let data;
try {
  data = await response.json();
} catch {
  throw new Error(`SchemaCheck returned non-JSON content (HTTP ${response.status}).`);
}
if (!response.ok || data?.success !== true) {
  throw new Error(`SchemaCheck API request failed (HTTP ${response.status}): ${JSON.stringify(data?.error ?? data)}`);
}
if (!Array.isArray(data.schemas) || data.schemas.length === 0) {
  throw new Error("SchemaCheck returned no schema validation results; refusing to treat an empty response as a pass.");
}

const results = data.schemas.map((schema) => ({
  type: schema.type ?? "UNKNOWN",
  valid: schema.valid === true,
  richResultEligible: schema.rich_result_eligible ?? null,
  validationDepth: schema.validation_depth ?? "unknown",
  deprecated: schema.deprecated === true,
  errors: Array.isArray(schema.errors) ? schema.errors : [],
  warnings: Array.isArray(schema.warnings) ? schema.warnings : [],
  propertiesMissingRequired: schema.properties_missing_required ?? [],
  googleDocsUrl: schema.rich_result?.google_docs_url ?? schema.errors?.[0]?.google_docs_url ?? null,
}));

const returnedTypes = new Set(results.flatMap((schema) => normalizeType(schema.type)));
const missingTypes = [...expectedTypes].filter((type) => !returnedTypes.has(type));
const invalidResults = results.filter((schema) =>
  schema.valid !== true || schema.errors.length > 0 || schema.deprecated,
);
const parseErrors = Array.isArray(data.parse_errors) ? data.parse_errors : [];

const report = {
  generatedAt: new Date().toISOString(),
  provider: "SchemaCheck REST API",
  apiEndpoint: API_URL,
  inputPayloadCount: payloads.length,
  returnedSchemaCount: results.length,
  expectedSupportedTypes: [...expectedTypes].sort(),
  returnedTypes: [...returnedTypes].sort(),
  missingExpectedTypes: missingTypes,
  summary: data.summary ?? null,
  meta: data.meta ?? null,
  invalidSchemaCount: invalidResults.length,
  parseErrors,
  schemas: results,
  sourceLocations: payloads.map((entry) => ({
    locations: [...new Set(entry.locations ?? [])],
    types: [...new Set(collectTypes(entry.jsonld))].sort(),
  })),
  limitations: [
    "SchemaCheck is an independent third-party validator, not Google's own Rich Results Test.",
    "The API documents different validation depths; basic-tier types receive required-property checks only.",
    "Schema.org types outside the provider's published supported list remain covered by the repository's local registry tests.",
  ],
};

await mkdir(OUTPUT_DIR, { recursive: true });
const jsonPath = join(OUTPUT_DIR, "schemacheck-report.json");
const markdownPath = join(OUTPUT_DIR, "schemacheck-report.md");
await writeFile(jsonPath, JSON.stringify(report, null, 2) + "\n", "utf8");

const markdown = [
  "# SchemaCheck CI validation",
  "",
  `Generated: ${report.generatedAt}`,
  `Distinct input payloads: ${report.inputPayloadCount}`,
  `Returned schemas: ${report.returnedSchemaCount}`,
  `Invalid/deprecated schemas: ${report.invalidSchemaCount}`,
  `Warnings: ${results.reduce((sum, item) => sum + item.warnings.length, 0)}`,
  `Credits used: ${data.meta?.credits_used ?? "not reported"}`,
  "",
  "| Type | Valid | Rich Result Eligible | Validation Depth | Errors | Warnings |",
  "|---|---:|---:|---|---:|---:|",
  ...results.map((item) => `| ${item.type} | ${item.valid ? "yes" : "NO"} | ${item.richResultEligible ?? "n/a"} | ${item.validationDepth} | ${item.errors.length} | ${item.warnings.length} |`),
  "",
  "## Errors",
  "",
  ...results.flatMap((item) => item.errors.map((issue) => `- **${item.type}**: ${formatIssue(issue)}`)),
  ...(parseErrors.length ? ["", "## Parse errors", "", ...parseErrors.map((item) => `- ${item}`)] : []),
  ...(missingTypes.length ? ["", "## Expected types missing from API response", "", ...missingTypes.map((type) => `- ${type}`)] : []),
  "",
  "Warnings are reported but do not fail CI. Invalid schemas, deprecated types, parse errors, missing supported types, and API failures fail CI.",
  "",
].join("\n");
await writeFile(markdownPath, markdown, "utf8");

console.log(`SchemaCheck: ${results.length} schema result(s), ${invalidResults.length} invalid/deprecated, ${missingTypes.length} expected type(s) missing, ${parseErrors.length} parse error(s).`);
console.log(`Reports: ${jsonPath} and ${markdownPath}`);

if (invalidResults.length || missingTypes.length || parseErrors.length) {
  process.exitCode = 1;
}
