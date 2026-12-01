import { createSign } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const API_URL = "https://searchconsole.googleapis.com/v1/urlInspection/index:inspect";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";
const OUTPUT_DIR = join(process.cwd(), "playwright-report");

function requiredEnv(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

function base64url(value) {
  return Buffer.from(value).toString("base64url");
}

function parseUrls(raw) {
  let urls;
  try {
    urls = JSON.parse(raw);
  } catch {
    throw new Error("GOOGLE_INSPECTION_URLS must be a JSON array of absolute URLs.");
  }
  if (!Array.isArray(urls) || urls.length === 0 || urls.some((url) => typeof url !== "string")) {
    throw new Error("GOOGLE_INSPECTION_URLS must be a non-empty JSON array of URL strings.");
  }
  const normalized = [...new Set(urls.map((value) => new URL(value).href))];
  if (normalized.length > 100) {
    throw new Error("Refusing to inspect more than 100 URLs in one CI run; keep within the Search Console quota.");
  }
  return normalized;
}

async function getAccessToken(serviceAccount) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64url(JSON.stringify({
    iss: serviceAccount.client_email,
    scope: SCOPE,
    aud: TOKEN_URL,
    iat: now,
    exp: now + 3600,
  }));
  const unsigned = `${header}.${claims}`;
  const signer = createSign("RSA-SHA256");
  signer.update(unsigned);
  signer.end();
  const assertion = `${unsigned}.${signer.sign(serviceAccount.private_key).toString("base64url")}`;

  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  const payload = await response.json();
  if (!response.ok || !payload.access_token) {
    throw new Error(`Google OAuth token exchange failed (HTTP ${response.status}): ${JSON.stringify(payload)}`);
  }
  return payload.access_token;
}

async function inspectUrl(accessToken, inspectionUrl, siteUrl) {
  const body = { inspectionUrl, siteUrl, languageCode: "en-US" };
  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(API_URL, {
        method: "POST",
        headers: {
          authorization: `Bearer ${accessToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify(body),
      });
      const payload = await response.json();
      if (response.ok) return payload.inspectionResult ?? {};
      const message = JSON.stringify(payload);
      if (![429, 500, 502, 503, 504].includes(response.status)) {
        throw new Error(`URL Inspection API rejected ${inspectionUrl} (HTTP ${response.status}): ${message}`);
      }
      lastError = new Error(`Transient Google API error (HTTP ${response.status}): ${message}`);
    } catch (error) {
      if (error instanceof Error && !/Transient Google API error/.test(error.message)) throw error;
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000 * (2 ** attempt)));
  }
  throw lastError ?? new Error(`Could not inspect ${inspectionUrl}`);
}

function summarize(url, result) {
  const rich = result.richResultsResult;
  const detectedItems = rich?.detectedItems ?? [];
  const items = detectedItems.flatMap((group) =>
    (group.items ?? []).map((item) => ({
      type: group.richResultType,
      name: item.name ?? "",
      issues: (item.issues ?? []).map((issue) => ({
        severity: issue.severity ?? "UNKNOWN",
        message: issue.issueMessage ?? "",
      })),
    })),
  );
  const issues = items.flatMap((item) =>
    item.issues.map((issue) => ({ type: item.type, name: item.name, ...issue })),
  );
  return {
    url,
    inspectedAt: new Date().toISOString(),
    indexedRichResultsVerdict: rich?.verdict ?? "NO_RICH_RESULTS_DATA",
    detectedTypes: [...new Set(detectedItems.map((item) => item.richResultType))],
    detectedItemCount: items.length,
    errorCount: issues.filter((issue) => issue.severity === "ERROR").length,
    warningCount: issues.filter((issue) => issue.severity === "WARNING").length,
    issues,
    inspectionResultLink: result.inspectionResultLink ?? null,
    lastCrawlTime: result.indexStatusResult?.lastCrawlTime ?? null,
    googleCanonical: result.indexStatusResult?.googleCanonical ?? null,
    userCanonical: result.indexStatusResult?.userCanonical ?? null,
  };
}

const serviceAccountRaw = requiredEnv("GSC_SERVICE_ACCOUNT_JSON");
const siteUrl = requiredEnv("GSC_SITE_URL");
const urls = parseUrls(requiredEnv("GOOGLE_INSPECTION_URLS"));
const serviceAccount = JSON.parse(serviceAccountRaw);
if (!serviceAccount.client_email || !serviceAccount.private_key) {
  throw new Error("GSC_SERVICE_ACCOUNT_JSON must contain client_email and private_key.");
}
if (!siteUrl.startsWith("https://") && !siteUrl.startsWith("sc-domain:")) {
  throw new Error("GSC_SITE_URL must be an HTTPS URL-prefix property or sc-domain: property.");
}

console.log(`Requesting indexed Rich Results inspection for ${urls.length} URL(s) in Search Console property ${siteUrl}.`);
const accessToken = await getAccessToken(serviceAccount);
const results = [];
for (const url of urls) {
  console.log(`Inspecting indexed Google data: ${url}`);
  const result = await inspectUrl(accessToken, url, siteUrl);
  results.push(summarize(url, result));
}

await mkdir(OUTPUT_DIR, { recursive: true });
const jsonPath = join(OUTPUT_DIR, "google-search-console-rich-results.json");
const markdownPath = join(OUTPUT_DIR, "google-search-console-rich-results.md");
const report = {
  generatedAt: new Date().toISOString(),
  source: "Google Search Console URL Inspection API",
  inspectionMode: "indexed-url-only",
  siteUrl,
  inspectedUrlCount: results.length,
  results,
  limitations: [
    "This API reports Google's indexed version, not a live test of the latest deployment.",
    "A missing richResultsResult means Google did not return Rich Results data for this URL; it is not proof that all Schema.org markup is invalid.",
    "PASS means the indexed structured data passed Google's reported Rich Results checks; it does not guarantee display in Search.",
  ],
};
await writeFile(jsonPath, JSON.stringify(report, null, 2) + "\n");
const markdown = [
  "# Google Search Console — Rich Results inspection",
  "",
  `Generated: ${report.generatedAt}`,
  `Property: ${siteUrl}`,
  "Mode: Indexed URL inspection (not live deployment validation)",
  "",
  "| URL | Google verdict | Detected types | Errors | Warnings | Last crawl |",
  "|---|---|---|---:|---:|---|",
  ...results.map((item) =>
    `| ${item.url} | ${item.indexedRichResultsVerdict} | ${item.detectedTypes.join(", ") || "None returned"} | ${item.errorCount} | ${item.warningCount} | ${item.lastCrawlTime ?? "Unknown"} |`,
  ),
  "",
  "## Issues",
  "",
  ...results.flatMap((item) => [
    `### ${item.url}`,
    ...(item.issues.length
      ? item.issues.map((issue) => `- **${issue.severity}** (${issue.type} / ${issue.name || "unnamed"}): ${issue.message}`)
      : ["- No item-level errors or warnings were returned."]),
    item.inspectionResultLink ? `- [Open Search Console inspection](${item.inspectionResultLink})` : "",
    "",
  ]),
  "## Limitations",
  "",
  ...report.limitations.map((limitation) => `- ${limitation}`),
  "",
].join("\n");
await writeFile(markdownPath, markdown);

const errors = results.reduce((sum, item) => sum + item.errorCount, 0);
const failed = results.filter((item) => item.indexedRichResultsVerdict === "FAIL");
const missing = results.filter((item) => item.indexedRichResultsVerdict === "NO_RICH_RESULTS_DATA");
console.log(`Google indexed Rich Results inspection: ${results.length} URL(s), ${errors} item error(s), ${results.reduce((sum, item) => sum + item.warningCount, 0)} warning(s), ${failed.length} FAIL verdict(s), ${missing.length} URL(s) without Rich Results data.`);
console.log(`Reports: ${jsonPath} and ${markdownPath}`);
if (errors > 0 || failed.length > 0) process.exitCode = 1;
