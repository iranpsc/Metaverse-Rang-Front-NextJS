import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { init, schemaVersion, validateHtml } from "@schemaorg-rs/wasm";

const OUTPUT_DIR = join(process.cwd(), "playwright-report");
const INPUT_PATH = join(OUTPUT_DIR, "schemaorg-input.json");
const BEACON_INPUT_DIR = join(OUTPUT_DIR, "schema-beacon-input");

const input = JSON.parse(await readFile(INPUT_PATH, "utf8"));
if (!Array.isArray(input.payloads) || input.payloads.length === 0) {
  throw new Error(`Schema.org input is missing or empty: ${INPUT_PATH}. Run the schema E2E test first.`);
}

await init("nodejs");
const vocabularyVersion = await schemaVersion();
await rm(BEACON_INPUT_DIR, { recursive: true, force: true });
await mkdir(BEACON_INPUT_DIR, { recursive: true });

const results = [];
const beaconManifest = [];
for (const [index, entry] of input.payloads.entries()) {
  if (!entry?.jsonld || typeof entry.jsonld !== "object" || Array.isArray(entry.jsonld)) {
    results.push({
      index: index + 1,
      locations: entry?.locations ?? [],
      extractionError: "Input payload is not a JSON-LD object.",
      errors: [],
      warnings: [],
      extractedNodeCount: 0,
      googleEligibility: "NotEligible",
    });
    continue;
  }

  // Escape HTML-sensitive characters before embedding the JSON object in a
  // synthetic script element. This preserves JSON semantics and prevents an
  // embedded </script> sequence from truncating the validator input.
  const jsonld = JSON.stringify(entry.jsonld)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
  const html = `<!doctype html><html><head><meta charset="utf-8"></head><body><script type="application/ld+json">${jsonld}</script></body></html>`;

  const routeSlug = (entry.locations ?? [])
    .slice(0, 2)
    .join("-")
    .replace(/[^a-zA-Z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80) || "unmapped";
  const beaconFile = `payload-${String(index + 1).padStart(4, "0")}-${routeSlug}.html`;
  await writeFile(join(BEACON_INPUT_DIR, beaconFile), html, "utf8");
  beaconManifest.push({ file: beaconFile, index: index + 1, locations: entry.locations ?? [] });

  try {
    // The google profile adds Google rich-result eligibility checks on top
    // of the Schema.org vocabulary validation.
    const validation = await validateHtml(html, "google");
    const vocabularyDiagnostics = validation.validation?.diagnostics ?? [];
    const profileDiagnostics = validation.profile?.diagnostics ?? [];
    const errors = [
      ...vocabularyDiagnostics.filter((item) => item.severity === "Error"),
      ...profileDiagnostics.filter((item) => item.severity === "Error"),
    ];
    const warnings = [
      ...vocabularyDiagnostics.filter((item) => item.severity === "Warning"),
      ...profileDiagnostics.filter((item) => item.severity === "Warning"),
    ];
    const extractionError = validation.error ?? validation.extraction?.error ?? null;
    const extractedNodeCount = validation.extraction?.nodes?.length ?? 0;

    const googleTypeResults = validation.profile?.type_results ?? [];
    const googleEligibility = googleTypeResults.length > 0
      ? (validation.profile?.eligibility ?? "Unavailable")
      : "NotApplicable";

    results.push({
      index: index + 1,
      locations: [...new Set(entry.locations ?? [])],
      types: [...new Set(
        (validation.extraction?.nodes ?? []).flatMap((node) => node.types ?? []),
      )].sort(),
      extractedNodeCount,
      extractionError,
      hasValidationErrors: validation.validation?.has_errors === true,
      googleEligibility,
      googleTypeResults,
      errors,
      warnings,
      info: [
        ...(validation.profile?.diagnostics ?? []).filter((item) => item.severity === "Info"),
        ...(validation.extraction?.warnings ?? []),
      ],
      profile: "google",
    });
  } catch (error) {
    results.push({
      index: index + 1,
      locations: [...new Set(entry.locations ?? [])],
      extractedNodeCount: 0,
      extractionError: error instanceof Error ? error.message : String(error),
      errors: [],
      warnings: [],
      googleEligibility: "Unavailable",
      profile: "google",
    });
  }
}

await writeFile(
  join(OUTPUT_DIR, "schema-beacon-input-manifest.json"),
  JSON.stringify({ generatedAt: new Date().toISOString(), payloads: beaconManifest }, null, 2) + "\n",
  "utf8",
);

const failed = results.filter((item) =>
  Boolean(item.extractionError) ||
  item.extractedNodeCount === 0 ||
  item.hasValidationErrors ||
  item.errors.length > 0 ||
  item.googleEligibility === "NotEligible"
);
const warningCount = results.reduce((sum, item) => sum + item.warnings.length, 0);
const errorCount = results.reduce((sum, item) => sum + item.errors.length, 0);
const eligibilityCounts = results.reduce((counts, item) => {
  counts[item.googleEligibility] = (counts[item.googleEligibility] ?? 0) + 1;
  return counts;
}, {});
const report = {
  generatedAt: new Date().toISOString(),
  validator: "@schemaorg-rs/wasm",
  packageVersion: "0.3.0",
  vocabularyVersion,
  mode: "google",
  inputPayloadCount: input.payloads.length,
  validatedPayloadCount: results.length,
  failedPayloadCount: failed.length,
  errorCount,
  warningCount,
  googleEligibilityCounts: eligibilityCounts,
  schemaBeaconInputDirectory: "playwright-report/schema-beacon-input",
  results,
  limitations: [
    "This is an independent offline implementation of Schema.org vocabulary and selected Google rich-result profile rules, not Google's Rich Results Test.",
    "The schemaorg-rs Google profile currently covers a limited set of rich-result types; unsupported types are not thereby certified eligible.",
    "Google eligibility also depends on page content, visibility, crawlability, and policies that an offline validator cannot fully establish.",
    `The installed package bundles Schema.org vocabulary ${vocabularyVersion}; check upstream releases before claiming latest-vocabulary parity.`,
    "Mock-backed route fixtures verify generated structure, not the truth or visibility of live production content.",
    "schema-beacon is run separately by the CI workflow against one generated HTML file per distinct JSON-LD payload.",
  ],
};

await mkdir(OUTPUT_DIR, { recursive: true });
const jsonPath = join(OUTPUT_DIR, "schemaorg-validation-report.json");
const markdownPath = join(OUTPUT_DIR, "schemaorg-validation-report.md");
await writeFile(jsonPath, JSON.stringify(report, null, 2) + "\n", "utf8");

const markdown = [
  "# Offline Schema.org and Google profile validation",
  "",
  `Generated: ${report.generatedAt}`,
  `Validator: ${report.validator}@${report.packageVersion}`,
  `Bundled Schema.org vocabulary: ${vocabularyVersion}`,
  `Mode: ${report.mode}`,
  `Distinct JSON-LD payloads: ${report.inputPayloadCount}`,
  `Failed payloads: ${report.failedPayloadCount}`,
  `Google profile eligibility: ${JSON.stringify(eligibilityCounts)}`,
  `Errors: ${report.errorCount}`,
  `Warnings: ${report.warningCount}`,
  "",
  "| # | Types | Google eligibility | Extracted nodes | Errors | Warnings | Status |",
  "|---:|---|---|---:|---:|---:|---|",
  ...results.map((item) =>
    `| ${item.index} | ${(item.types ?? []).join(", ") || "—"} | ${item.googleEligibility} | ${item.extractedNodeCount} | ${item.errors.length} | ${item.warnings.length} | ${failed.includes(item) ? "FAIL" : "PASS"} |`,
  ),
  "",
  "## Diagnostics",
  "",
  ...results.flatMap((item) => [
    `### Payload #${item.index}`,
    ...(item.locations?.length ? item.locations.map((location) => `- Route: ${location}`) : []),
    `- Google profile: ${item.googleEligibility}`,
    ...(item.extractionError ? [`- **Extraction error:** ${item.extractionError}`] : []),
    ...item.errors.map((diagnostic) =>
      `- **ERROR** ${diagnostic.path || ""}: ${diagnostic.message} (${diagnostic.code})`,
    ),
    ...item.warnings.map((diagnostic) =>
      `- **WARNING** ${diagnostic.path || ""}: ${diagnostic.message} (${diagnostic.code})`,
    ),
    "",
  ]),
  "## Limitations",
  "",
  ...report.limitations.map((limitation) => `- ${limitation}`),
  "",
].join("\n");
await writeFile(markdownPath, markdown, "utf8");

console.log(
  `Schema.org + Google profile validation: ${results.length} payload(s), ${failed.length} failed, ${errorCount} error(s), ${warningCount} warning(s); vocabulary ${vocabularyVersion}; eligibility ${JSON.stringify(eligibilityCounts)}.`,
);
console.log(`Reports: ${jsonPath} and ${markdownPath}`);
console.log(`schema-beacon input: ${BEACON_INPUT_DIR} (${beaconManifest.length} HTML page(s)).`);

if (failed.length > 0) process.exitCode = 1;
