import { readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const manifestPath = path.join(root, "src/schemas/json-ld/index.manifest.json");
const manifest = JSON.parse(await readFile(manifestPath, "utf8"));

const localeLayoutPath = path.join(root, "src/app/[lang]/layout.tsx");
const localeLayout = await readFile(localeLayoutPath, "utf8");
if (!/<html\\s+className="dark"/.test(localeLayout)) {
  throw new Error("Lighthouse dark-theme preflight failed: the shared locale layout must render <html className=\"dark\">.");
}

const samplePathByPattern = {
  "/": "/",
  "/about": "/about",
  "/articles": "/articles",
  "/articles/categories": "/articles/categories",
  "/articles/categories/[category]": "/articles/categories/general",
  "/articles/categories/[category]/[slug]": "/articles/categories/general/sample-article",
  "/calendar": "/calendar",
  "/calendar/[id]": "/calendar/1",
  "/citizens": "/citizens",
  "/citizens/[id]": "/citizens/hm-2000001",
  "/citizens/[id]/buildings": "/citizens/hm-2000001/buildings",
  "/citizens/[id]/referral": "/citizens/hm-2000001/referral",
  "/citizens/[id]/summary": "/citizens/hm-2000001/summary",
  "/citizens/[id]/wallet": "/citizens/hm-2000001/wallet",
  "/contact": "/contact",
  "/education": "/education",
  "/education/category": "/education/category",
  "/education/category/[category]": "/education/category/general",
  "/education/category/[category]/[subcategory]": "/education/category/general/basics",
  "/education/category/[category]/[subcategory]/[videoId]": "/education/category/general/basics/1",
  "/enamad": "/enamad",
  "/levels/citizen": "/levels/citizen",
  "/levels/citizen/[levelName]/[tabs]": "/levels/citizen/citizen-baguette/general-info",
  "/news": "/news",
  "/news/categories": "/news/categories",
  "/news/categories/[category]": "/news/categories/general",
  "/news/categories/[category]/[slug]": "/news/categories/general/sample-news",
  "/rand-id/hm": "/rand-id/hm",
  "/versions/[[...versions]]": "/versions/1.0",
  "/whitepaper": "/whitepaper",
};

const indexablePatterns = manifest.routes
  .filter((route) => route.indexable)
  .map((route) => route.pattern);
const missing = indexablePatterns.filter((pattern) => !samplePathByPattern[pattern]);
const extra = Object.keys(samplePathByPattern).filter((pattern) => !indexablePatterns.includes(pattern));

if (missing.length || extra.length) {
  throw new Error(
    [
      "Lighthouse route samples must cover every and only indexable JSON-LD manifest pattern.",
      missing.length ? `Missing samples: ${missing.join(", ")}` : "",
      extra.length ? `Unknown/non-indexable samples: ${extra.join(", ")}` : "",
    ].filter(Boolean).join("\n"),
  );
}

if (indexablePatterns.length !== 30) {
  throw new Error(`Expected 30 indexable page archetypes from the current manifest; found ${indexablePatterns.length}.`);
}

const locales = ["fa", "en"];
const origin = process.env.LHCI_BASE_URL || "http://127.0.0.1:5175";
const urls = locales.flatMap((locale) =>
  indexablePatterns.map((pattern) => {
    const samplePath = samplePathByPattern[pattern];
    return {
      locale,
      pattern,
      samplePath,
      url: new URL(`/${locale}${samplePath === "/" ? "" : samplePath}`, origin).href,
    };
  }),
);

const outputDirectory = path.join(root, ".lighthouseci");
await mkdir(outputDirectory, { recursive: true });
const outputPath = path.join(outputDirectory, "route-matrix.json");
await writeFile(outputPath, JSON.stringify({
  generatedAt: new Date().toISOString(),
  sourceManifest: "src/schemas/json-ld/index.manifest.json",
  localeDirections: { fa: "rtl", en: "ltr" },
  theme: "dark",
  deviceProfiles: ["mobile", "desktop"],
  archetypeCount: indexablePatterns.length,
  localeCount: locales.length,
  expectedAudits: urls.length * 2,
  routes: urls,
}, null, 2));

console.log(`Lighthouse matrix: ${indexablePatterns.length} indexable archetypes × ${locales.length} locales × 2 device profiles = ${urls.length * 2} dark-theme audits.`);
console.log(`Route matrix saved to ${outputPath}`);
