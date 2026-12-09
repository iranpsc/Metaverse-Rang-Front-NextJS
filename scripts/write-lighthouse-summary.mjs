import { existsSync, readFileSync, appendFileSync } from "node:fs";
import path from "node:path";

const summaryPath = process.env.GITHUB_STEP_SUMMARY;
if (!summaryPath) {
  console.log("GITHUB_STEP_SUMMARY is unavailable; Lighthouse artifact remains the detailed report.");
  process.exit(0);
}

const manifestPath = path.resolve("lighthouse-reports/manifest.json");
if (!existsSync(manifestPath)) {
  appendFileSync(summaryPath, [
    "## Lighthouse CI",
    "",
    "Lighthouse did not produce a filesystem manifest. Check the Lighthouse step logs and the `lighthouse-ci-reports` artifact for partial collection output.",
    "",
  ].join("\n"));
  process.exit(0);
}

const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const matrixPath = path.resolve(".lighthouseci/route-matrix.json");
const matrix = existsSync(matrixPath) ? JSON.parse(readFileSync(matrixPath, "utf8")) : { routes: [] };
const routeByPath = new Map((matrix.routes || []).map((route) => {
  const url = new URL(route.url);
  return [url.pathname, route.pattern];
}));

const safe = (value) => String(value ?? "—")
  .replace(/[\\|]/g, (character) => character === "\\" ? "\\\\" : "\\|")
  .replace(/[\r\n]+/g, " ");

const percent = (value) => Number.isFinite(value) ? `${Math.round(value * 100)}` : "—";
const metric = (report, id) => {
  const audit = report?.audits?.[id];
  if (!audit) return "—";
  if (audit.displayValue) return audit.displayValue;
  if (Number.isFinite(audit.numericValue)) {
    if (id === "cumulative-layout-shift") return audit.numericValue.toFixed(3);
    return `${Math.round(audit.numericValue)} ms`;
  }
  return "—";
};

const rows = [];
let categoryFailures = 0;
let waivedAccessibilityFindings = 0;
const waivedAccessibilityPaths = new Set([
  "/fa/education/category/general/basics/1",
  "/en/education/category/general/basics/1",
]);
for (const item of manifest) {
  const url = new URL(item.url);
  const locale = url.pathname.split("/").filter(Boolean)[0] || "—";
  const profile = url.searchParams.get("lhci-device") || "unknown";
  const scores = item.summary || {};
  const performance = scores.performance;
  const accessibility = scores.accessibility;
  const bestPractices = scores["best-practices"];
  const seo = scores.seo;

  const failed = [
    Number.isFinite(performance) && performance < 0.95,
    Number.isFinite(bestPractices) && bestPractices < 1,
    Number.isFinite(seo) && seo < 1,
  ].filter(Boolean).length;
  categoryFailures += failed;

  let report = null;
  if (item.jsonPath && existsSync(item.jsonPath)) {
    try { report = JSON.parse(readFileSync(item.jsonPath, "utf8")); } catch {}
  }
  const accessibilityRefs = report?.categories?.accessibility?.auditRefs || [];
  const nonWaivedAccessibilityFailures = accessibilityRefs.filter(({ id }) => {
    const audit = report?.audits?.[id];
    if (id === "link-in-text-block" && waivedAccessibilityPaths.has(url.pathname)) {
      if (typeof audit?.score === "number" && audit.score < 1) waivedAccessibilityFindings += 1;
      return false;
    }
    return typeof audit?.score === "number" && audit.score < 1;
  });
  if (nonWaivedAccessibilityFailures.length) categoryFailures += 1;

  rows.push({
    locale,
    profile,
    pattern: routeByPath.get(url.pathname) || url.pathname,
    url: item.url,
    performance: percent(performance),
    accessibility: percent(accessibility),
    bestPractices: percent(bestPractices),
    seo: percent(seo),
    fcp: metric(report, "first-contentful-paint"),
    lcp: metric(report, "largest-contentful-paint"),
    tbt: metric(report, "total-blocking-time"),
    cls: metric(report, "cumulative-layout-shift"),
  });
}

const lines = [
  "## Lighthouse CI — Issue #126",
  "",
  `**Reports:** ${rows.length} · **Expected matrix:** ${matrix.expectedAudits ?? "—"} · **Blocking gate violations:** ${categoryFailures} · **Waived link-in-text-block findings:** ${waivedAccessibilityFindings}`,
  "",
  "Quality gates: Performance ≥ 95; all automated Accessibility audits must pass except the four documented link-in-text-block reports on the two education sample routes; Best Practices = 100; SEO = 100. FCP/LCP/TBT/CLS budgets are warnings in this baseline run.",
  "",
  "| Locale | Profile | Page archetype | Performance | Accessibility | Best Practices | SEO | FCP | LCP | TBT | CLS |",
  "|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|",
  ...rows.map((row) => `|${safe(row.locale)}|${safe(row.profile)}|${safe(row.pattern)}|${row.performance}|${row.accessibility}|${row.bestPractices}|${row.seo}|${safe(row.fcp)}|${safe(row.lcp)}|${safe(row.tbt)}|${safe(row.cls)}|`),
  "",
  "Detailed per-page HTML/JSON reports are available in the `lighthouse-ci-reports` artifact.",
  "",
];

appendFileSync(summaryPath, `${lines.join("\n")}\n`, "utf8");
console.log(`Wrote ${rows.length} Lighthouse rows to the GitHub Actions summary.`);
