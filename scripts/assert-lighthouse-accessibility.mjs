import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const manifestPath = path.resolve("lighthouse-reports/manifest.json");
const matrixPath = path.resolve(".lighthouseci/route-matrix.json");
const waivedAuditId = "link-in-text-block";
const waivedPathnames = new Set([
  "/fa/education/category/general/basics/1",
  "/en/education/category/general/basics/1",
]);

function fail(message) {
  console.error(`[Lighthouse accessibility gate] FAIL: ${message}`);
  process.exitCode = 1;
}

if (!existsSync(manifestPath)) {
  fail("Lighthouse report manifest is missing; accessibility validation cannot be considered successful.");
  process.exit(1);
}
if (!existsSync(matrixPath)) {
  fail("The generated route matrix is missing; expected coverage cannot be verified.");
  process.exit(1);
}

const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const matrix = JSON.parse(readFileSync(matrixPath, "utf8"));
const expectedCount = matrix.expectedAudits;
if (!Number.isInteger(expectedCount) || expectedCount < 1) {
  fail("The route matrix does not declare a valid expectedAudits count.");
}
if (!Array.isArray(manifest) || manifest.length !== expectedCount) {
  fail(`Expected ${expectedCount} Lighthouse reports from the route matrix, received ${manifest?.length ?? 0}.`);
}

const expectedKeys = new Set();
for (const route of matrix.routes ?? []) {
  const url = new URL(route.url);
  for (const profile of matrix.deviceProfiles ?? []) {
    const expected = new URL(url);
    expected.searchParams.set("lhci-device", profile);
    expectedKeys.add(expected.href);
  }
}

const seenKeys = new Set();
let checkedReports = 0;
let waivedFindings = 0;
let accessibilityFailures = 0;

for (const item of manifest ?? []) {
  if (!item.jsonPath || !existsSync(item.jsonPath)) {
    fail(`Missing JSON report for ${item.url ?? "an unknown URL"}.`);
    continue;
  }

  let report;
  try {
    report = JSON.parse(readFileSync(item.jsonPath, "utf8"));
  } catch (error) {
    fail(`Could not parse report for ${item.url ?? "an unknown URL"}: ${error.message}`);
    continue;
  }

  checkedReports += 1;
  let reportUrl;
  try {
    reportUrl = new URL(item.url);
  } catch {
    fail(`Invalid report URL: ${item.url}`);
    continue;
  }
  const key = reportUrl.href;
  if (!expectedKeys.has(key)) fail(`Unexpected report outside the route/device matrix: ${key}`);
  if (seenKeys.has(key)) fail(`Duplicate Lighthouse report: ${key}`);
  seenKeys.add(key);

  const accessibility = report.categories?.accessibility;
  if (!accessibility || !Array.isArray(accessibility.auditRefs)) {
    fail(`Accessibility category/audit references are missing for ${item.url}.`);
    continue;
  }

  for (const reference of accessibility.auditRefs) {
    const auditId = reference.id;
    const audit = report.audits?.[auditId];
    if (!audit) {
      fail(`Audit "${auditId}" is missing from the report for ${item.url}.`);
      accessibilityFailures += 1;
      continue;
    }

    if (auditId === waivedAuditId && waivedPathnames.has(reportUrl.pathname)) {
      if (typeof audit.score === "number" && audit.score < 1) waivedFindings += 1;
      continue;
    }

    // Manual, informative and not-applicable audits are not automated failures.
    if (typeof audit.score === "number" && audit.score < 1) {
      accessibilityFailures += 1;
      fail(`${item.url}: [${auditId}] ${audit.title ?? "Accessibility audit failed"}${audit.displayValue ? ` — ${audit.displayValue}` : ""} (score ${audit.score}).`);
    }
  }
}

for (const key of expectedKeys) {
  if (!seenKeys.has(key)) fail(`Missing Lighthouse report for expected route/device pair: ${key}`);
}

console.log(
  `[Lighthouse accessibility gate] Checked ${checkedReports}/${expectedCount} reports; ${accessibilityFailures} non-waived audit failures; ${waivedFindings} occurrence(s) of the documented link-in-text-block exception.`,
);

if (accessibilityFailures === 0 && process.exitCode !== 1) {
  console.log("[Lighthouse accessibility gate] PASS: all automated accessibility audits passed apart from the explicitly documented exception.");
}
