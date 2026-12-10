import { mkdirSync, writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import axe from "axe-core";
import {
  getJsonLdRouteConfig,
  getJsonLdSchemaDefinition,
  validateJsonLdData,
} from "../../src/schemas/json-ld/registry";
import routeManifest from "../../src/schemas/json-ld/index.manifest.json";

const translationAdminApiURL = (process.env.PLAYWRIGHT_TRANSLATION_API_URL || "https://admin.metarang.com").replace(/\/$/, "");

/**
 * Static public routes discovered from page.tsx files under src/app/[lang].
 * Dynamic-segment routes are listed separately with fixture-backed parameters.
 */
const staticPublicRoutes = [
  "/",
  "/about",
  "/articles",
  "/articles/categories",
  "/calendar",
  "/citizens",
  "/contact",
  "/education",
  "/education/category",
  "/enamad",
  "/levels/citizen",
  "/news",
  "/news/categories",
  "/rand-id/hm",
  "/whitepaper",
] as const;

/**
 * Representative valid dynamic URLs. Their IDs/slugs are backed by the local
 * API fixtures in scripts/mock-api-server.mjs; route patterns are discovered
 * from page.tsx files under src/app/[lang].
 */
const dynamicPublicRoutes = [
  "/articles/categories/general",
  "/articles/categories/general/sample-article",
  "/calendar/1",
  "/citizens/hm-2000001",
  "/citizens/hm-2000001/buildings",
  "/citizens/hm-2000001/referral",
  "/citizens/hm-2000001/summary",
  "/citizens/hm-2000001/wallet",
  "/education/category/general",
  "/education/category/general/basics",
  "/education/category/general/basics/1",
  "/levels/citizen/citizen-baguette/general-info",
  "/levels/citizen/reporter-baguette/general-info",
  "/levels/citizen/participation-baguette/general-info",
  "/levels/citizen/developer-baguette/general-info",
  "/levels/citizen/inspector-baguette/general-info",
  "/levels/citizen/businessman-baguette/general-info",
  "/levels/citizen/lawyer-baguette/general-info",
  "/levels/citizen/city-council-baguette/general-info",
  "/levels/citizen/the-mayor-baguette/general-info",
  "/levels/citizen/governor-baguette/general-info",
  "/levels/citizen/minister-baguette/general-info",
  "/levels/citizen/judge-baguette/general-info",
  "/levels/citizen/legislator-baguette/general-info",
  "/levels/citizen/citizen-baguette/licenses",
  "/levels/citizen/citizen-baguette/gem",
  "/levels/citizen/citizen-baguette/gift",
  "/levels/citizen/citizen-baguette/prize",
  "/news/categories/general",
  "/news/categories/general/sample-news",
  "/versions",
  "/versions/1.0",
] as const;

const publicRoutes = [
  ...staticPublicRoutes.map((path) => ({ path, type: "static" as const })),
  ...dynamicPublicRoutes.map((path) => ({ path, type: "dynamic" as const })),
];

type ApiLanguage = {
  code: string;
  direction?: string;
  file_url?: string | null;
  name?: string;
};

/**
 * Compare hreflang tags by exact locale first, then by primary language.
 * This accepts valid regional tags (for example fa-IR for fa) without
 * treating unrelated locales as equivalent.
 */
function normalizeHreflang(value: string): string {
  return value.trim().replace(/_/g, "-").toLowerCase();
}

function hreflangMatches(actual: string, expected: string): boolean {
  const actualTag = normalizeHreflang(actual);
  const expectedTag = normalizeHreflang(expected);
  if (actualTag === expectedTag) return true;
  // A generic active locale (fa) may be represented by its regional tag
  // (fa-IR). The reverse is not safe: a generic "fa" alternate must not
  // silently satisfy a specifically configured locale such as fa-AF.
  return !expectedTag.includes("-") && actualTag.split("-")[0] === expectedTag;
}

type CrawlFailure = {
  locale: string;
  route: string;
  stage: "language-api" | "language-metadata" | "translation-dictionary" | "page-crawl" | "seo-metadata" | "accessibility" | "schema-validation";
  reason: string;
};

type CrawlPageResult = {
  locale: string;
  route: string;
  routeType: "static" | "dynamic";
  status: number | null;
  title: string;
  outcome: "passed" | "failed";
  schemaCount: number;
  schemaIds: string[];
  schemaPattern: string | null;
  reason?: string;
};

async function getApiLanguages(request: {
  get: (url: string, options?: { timeout?: number }) => Promise<{ status: () => number; json: () => Promise<unknown> }>;
}): Promise<{ languages: ApiLanguage[]; failures: CrawlFailure[] }> {
  const failures: CrawlFailure[] = [];
  let response: Awaited<ReturnType<typeof request.get>> | undefined;
  let lastError: unknown;
  const apiUrl = `${translationAdminApiURL}/api/translations?active=true`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try { response = await request.get(apiUrl, { timeout: 10_000 }); break; }
    catch (error) { lastError = error; if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, attempt * 500)); }
  }
  let languages: ApiLanguage[] = [];
  if (!response) {
    failures.push({ locale: "backend", route: apiUrl, stage: "language-api", reason: `Production translations API unavailable after 3 attempts: ${lastError instanceof Error ? lastError.message : String(lastError)}` });
  } else if (response.status() !== 200) {
    failures.push({ locale: "backend", route: apiUrl, stage: "language-api", reason: `Translations API returned HTTP ${response.status()} (expected 200)` });
  } else {
    try {
      const payload = (await response.json()) as { data?: unknown };
      if (!Array.isArray(payload?.data)) failures.push({ locale: "backend", route: apiUrl, stage: "language-api", reason: "Translations API response must contain a data array" });
      else for (const item of payload.data) {
        const language = item as Partial<ApiLanguage>;
        const code = typeof language?.code === "string" ? language.code : "";
        if (!/^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/.test(code)) {
          failures.push({ locale: code || "unknown", route: apiUrl, stage: "language-metadata", reason: "Active language has a missing or invalid language code" });
          continue;
        }
        if (languages.some((existing) => existing.code === code)) {
          failures.push({
            locale: code,
            route: apiUrl,
            stage: "language-metadata",
            reason: `Translations API returned duplicate active language code "${code}".`,
          });
          continue;
        }

        let fileUrl: string | null = null;
        if (typeof language.file_url !== "string" || !language.file_url.trim()) {
          failures.push({ locale: code, route: "file_url", stage: "language-metadata", reason: `Active language "${code}" does not expose file_url` });
        } else {
          try {
            const parsedFileUrl = new URL(language.file_url);
            if (parsedFileUrl.protocol !== "https:" && parsedFileUrl.protocol !== "http:") {
              throw new Error("Translation file URL must use HTTP or HTTPS");
            }
            fileUrl = parsedFileUrl.href;
          } catch (error) {
            failures.push({
              locale: code,
              route: language.file_url,
              stage: "language-metadata",
              reason: `Active language "${code}" has an invalid file_url: ${error instanceof Error ? error.message : String(error)}`,
            });
          }
        }
        // Keep every valid language code even when its dictionary metadata is
        // incomplete, so all of its static routes are still attempted.
        languages.push({ code, direction: language.direction, file_url: fileUrl, name: language.name });
      }
    } catch (error) {
      failures.push({ locale: "backend", route: apiUrl, stage: "language-api", reason: `Could not parse translations API response: ${error instanceof Error ? error.message : String(error)}` });
    }
  }
  // Never substitute fixture languages: active language records must come
  // directly from the production Admin translations endpoint.
  if (languages.length === 0) {
    failures.push({
      locale: "all",
      route: "language-discovery",
      stage: "language-api",
      reason: "No active languages were returned by the production translations API; no locale routes can be inferred.",
    });
  }
  return { languages, failures };
}
test.describe("public static route browser crawl @seo", () => {
  // This suite already retries transient upstream metadata/dictionary requests explicitly.
  // Re-running all 329+ page checks can hide intermittent SEO failures and multiplies load.
  test.describe.configure({ retries: 0 });

  test("crawl every static public route in every active language and report all failures", async ({
    browser,
    request,
  }) => {
    test.setTimeout(30 * 60_000);

    const { languages, failures } = await getApiLanguages(request);
    const uniqueRouteCount = new Set(publicRoutes.map(({ path }) => path)).size;
    expect(uniqueRouteCount, "the crawl inventory must cover all 47 documented route patterns").toBe(47);
    if (uniqueRouteCount !== publicRoutes.length) {
      failures.push({
        locale: "all",
        route: "crawl-route-manifest",
        stage: "language-api",
        reason: "The crawl route manifest contains duplicate URL paths.",
      });
    }

    for (const requiredLocale of ["fa", "en"]) {
      if (!languages.some(({ code }) => code === requiredLocale)) {
        failures.push({
          locale: requiredLocale,
          route: "required-languages",
          stage: "language-api",
          reason: `Issue #125 requires the ${requiredLocale} language to be included in the crawl.`,
        });
      }
    }

    const expectedPageCount = languages.length * uniqueRouteCount;
    if (expectedPageCount <= 60) {
      failures.push({
        locale: "all",
        route: "crawl-coverage",
        stage: "language-api",
        reason: `Issue #125 requires more than 60 distinct URLs; discovered ${expectedPageCount} from ${languages.length} unique active language(s) and ${uniqueRouteCount} unique routes.`,
      });
    }
    const allowedTranslationFiles = new Set(
      languages.flatMap(({ file_url }) => {
        if (!file_url) return [];
        try { return [new URL(file_url).href]; } catch { return []; }
      }),
    );
    const checked: Array<{
      locale: string;
      route: string;
      routeType: "static" | "dynamic";
      title: string;
      schemaCount: number;
      schemaIds: string[];
      schemaPattern: string | null;
    }> = [];
    const pageResults: CrawlPageResult[] = [];
    const dictionaryChecks: Array<{ locale: string; url: string; ok: boolean; reason?: string }> = [];
    const dictionaryContentByLocale = new Map<string, string>();
    const metadataByLocale = new Map<string, {
      titles: Map<string, string[]>;
      descriptions: Map<string, string[]>;
      canonicals: Map<string, string[]>;
    }>();
    let axeScanAttemptCount = 0;
    let axeScannedPageCount = 0;
    let accessibilityViolationCount = 0;

    // Validate dictionaries independently. A broken dictionary must be reported,
    // but must never prevent the remaining languages and routes from being crawled.
    for (const language of languages) {
      if (!language.file_url) {
        dictionaryChecks.push({ locale: language.code, url: "", ok: false, reason: "Active language metadata is missing file_url" });
        continue;
      }
      try {
        let dictionaryResponse:
          | Awaited<ReturnType<typeof request.get>>
          | undefined;
        let lastDictionaryError: unknown;

        // Retry only transient upstream failures. A missing/invalid URL, 4xx
        // response, invalid JSON, or wrong content type remains a real failure.
        for (let attempt = 1; attempt <= 3; attempt++) {
          try {
            const response = await request.get(language.file_url, { timeout: 10_000 });
            dictionaryResponse = response;

            if (response.status() !== 429 && response.status() < 500) break;
            lastDictionaryError = new Error(
              `Translation dictionary for ${language.code} returned HTTP ${response.status()} (attempt ${attempt}/3)`,
            );
          } catch (error) {
            lastDictionaryError = error;
          }

          if (attempt < 3) {
            await new Promise((resolve) => setTimeout(resolve, attempt * 750));
          }
        }

        if (!dictionaryResponse) {
          throw lastDictionaryError instanceof Error
            ? lastDictionaryError
            : new Error(`Translation dictionary for ${language.code} could not be reached`);
        }

        expect(
          dictionaryResponse.status(),
          `Translation dictionary for ${language.code} must return HTTP 200`,
        ).toBe(200);
        expect(
          dictionaryResponse.headers()["content-type"] || "",
          `Translation dictionary for ${language.code} must be JSON`,
        ).toContain("application/json");

        const dictionary = await dictionaryResponse.json();
        expect(
          dictionary && typeof dictionary === "object" && !Array.isArray(dictionary),
          `Translation dictionary for ${language.code} must be a JSON object`,
        ).toBe(true);
        dictionaryContentByLocale.set(language.code, JSON.stringify(dictionary));
        dictionaryChecks.push({ locale: language.code, url: language.file_url, ok: true });
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        dictionaryChecks.push({
          locale: language.code,
          url: language.file_url,
          ok: false,
          reason,
        });
        failures.push({
          locale: language.code,
          route: language.file_url,
          stage: "translation-dictionary",
          reason,
        });
      }
    }

    // Detect a common silent fallback: a non-English locale pointing to the
    // exact same dictionary payload as English. HTTP 200 alone is not enough
    // to prove that the requested locale received its own translations.
    const englishDictionary = dictionaryContentByLocale.get("en");
    if (englishDictionary) {
      for (const language of languages) {
        if (language.code === "en") continue;
        const localeDictionary = dictionaryContentByLocale.get(language.code);
        if (localeDictionary && localeDictionary === englishDictionary) {
          const reason = `Translation dictionary for "${language.code}" is identical to the English dictionary; possible English fallback.`;
          const check = dictionaryChecks.find(({ locale }) => locale === language.code);
          if (check) {
            check.ok = false;
            check.reason = reason;
          }
          failures.push({
            locale: language.code,
            route: language.file_url || "file_url",
            stage: "translation-dictionary",
            reason,
          });
        }
      }
    }

    // Keep browser API traffic on local fixtures. Translation dictionary files
    // are the only permitted external data requests; other external API calls
    // are blocked and recorded as real isolation failures.
    const blockedExternalApiRequests = new Set<string>();
    const context = await browser.newContext({
      baseURL: process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:5175",
      viewport: { width: 1280, height: 720 },
    });
    await context.route("**/*", (route) => {
      const url = new URL(route.request().url());
      const isLocal =
        url.hostname === "127.0.0.1" ||
        url.hostname === "localhost" ||
        url.protocol === "data:" ||
        url.protocol === "blob:";
      const isTranslationFile = allowedTranslationFiles.has(url.href);
      const isMapVectorTile =
        url.hostname === "api-map.metarang.com" &&
        /^\/tiles\/\d+\/\d+\/\d+\.mvt$/.test(url.pathname);
      const isExternalApi =
        /^\/(?:api|rest\/v1|graphql|auth|oauth|sanctum|v\d+\/api)(?:\/|$)/i.test(url.pathname) ||
        /(^|[-.])(?:api|admin)([-.]|$)/i.test(url.hostname) ||
        url.hostname.endsWith(".supabase.co");

      // MapLibre vector tiles are static map assets, not application API data.
      // Return an empty vector tile so the map initializes without external IO.
      if (isMapVectorTile) {
        return route.fulfill({
          status: 200,
          contentType: "application/vnd.mapbox-vector-tile",
          body: Buffer.alloc(0),
          headers: { "cache-control": "no-store" },
        });
      }

      if (!isLocal && !isTranslationFile && isExternalApi) {
        blockedExternalApiRequests.add(url.href);
      }

      return isLocal || isTranslationFile ? route.continue() : route.abort();
    });

    // Each locale/route pair is isolated: record its failure and continue to the next.
    for (const language of languages) {
      for (const routeCase of publicRoutes) {
        const routePath = routeCase.path;
        const routeUrl = `/${language.code}${routePath === "/" ? "" : routePath}`;
        // A fresh page per URL prevents one route's client state, event
        // handlers, or a stalled renderer from contaminating later routes.
        const page = await context.newPage();
        page.setDefaultTimeout(10_000);
        page.setDefaultNavigationTimeout(45_000);

        const jsErrors: string[] = [];
        const pageResult: CrawlPageResult = {
          locale: language.code,
          route: routeUrl,
          routeType: routeCase.type,
          status: null,
          title: "",
          outcome: "failed",
          schemaCount: 0,
          schemaIds: [],
          schemaPattern: null,
        };
        pageResults.push(pageResult);
        let currentStage: CrawlFailure["stage"] = "page-crawl";

        let streamingParentNodeErrors = 0;
        const onPageError = (error: Error) => {
          const message = error.message || String(error);
          const stack = error.stack || message;

          // Retry only React Fizz's known transient streaming-segment signature.
          // Other parentNode errors and all unrelated JS errors remain fatal.
          if (
            /Cannot read properties of null \(reading ['"]parentNode['"]\)/i.test(message) &&
            /\$RS(?:\s|\(|@)/.test(stack)
          ) {
            streamingParentNodeErrors += 1;
            return;
          }

          // React #418 remains separately non-blocking for this crawl.
          if (/Minified React error #418(?:;|$)/.test(message)) return;

          // Preserve the browser stack so locale-specific runtime failures can be traced to the owning chunk/component.
          jsErrors.push(stack);
        };
        page.on("pageerror", onPageError);

        try {
          let response = await page.goto(routeUrl, {
            waitUntil: "domcontentloaded",
            timeout: 45_000,
          });

          // Let React's streamed segments settle. If the exact transient $RS
          // parentNode signature occurred, reload this URL once before checks.
          await page.waitForTimeout(1_500);
          if (streamingParentNodeErrors > 0) {
            console.warn(
              `[crawl-retry] ${routeUrl}: observed ${streamingParentNodeErrors} transient React $RS parentNode error(s); retrying this page once.`,
            );
            streamingParentNodeErrors = 0;
            response = await page.goto(routeUrl, {
              waitUntil: "domcontentloaded",
              timeout: 45_000,
            });
            await page.waitForTimeout(1_500);
          }

          expect(response, `${routeUrl} must return a document response`).not.toBeNull();
          pageResult.status = response!.status();
          expect(response!.status(), `${routeUrl} must return HTTP 200`).toBe(200);
          expect(response!.headers()["content-type"] || "").toContain("text/html");

          const main = page.locator("main").first();
          // Check the shared page shell with bounded waits. textContent avoids
          // forcing a full layout pass for pages containing large maps/charts.
          await main.waitFor({ state: "visible", timeout: 10_000 });
          let mainText = "";
          await expect
            .poll(
              async () => {
                mainText = (await main.evaluate((element) => element.textContent || "")).trim();
                return mainText;
              },
              {
                timeout: 10_000,
                message: `${routeUrl} must finish rendering non-empty main content`,
              },
            )
            .not.toBe("");

          // Dynamic generateMetadata() may finish after DOMContentLoaded and
          // after the page shell becomes visible. Wait for the actual title
          // instead of reporting a false failure from an early read.
          let title = "";
          await expect
            .poll(
              async () => {
                title = (await page.title()).trim();
                return title;
              },
              {
                // Translation dictionaries have a bounded 15s request timeout
                // plus one retry; allow streamed metadata to finish both.
                timeout: 35_000,
                message: `${routeUrl} must finish generating its document title`,
              },
            )
            .not.toBe("");
          pageResult.title = title;
          const descriptionLocator = page.locator('meta[name="description"]');
          let description = "";
          await expect
            .poll(
              async () => {
                // Capture the value that satisfies the poll. Re-querying after
                // the poll can race with streamed metadata/hydration and turn a
                // successful check into a false locator timeout.
                description = (
                  (await descriptionLocator
                    .first()
                    .getAttribute("content", { timeout: 1_000 })
                    .catch(() => "")) || ""
                ).trim();
                return description;
              },
              {
                timeout: 35_000,
                message: `${routeUrl} must finish generating a non-empty meta description`,
              },
            )
            .not.toBe("");
          try {
            currentStage = "seo-metadata";
            const seoErrors: string[] = [];
            const runSeoCheck = async (name: string, check: () => Promise<void> | void) => {
              try {
                await check();
              } catch (error) {
                seoErrors.push(`${name}: ${error instanceof Error ? error.message : String(error)}`);
              }
            };
            const normalizePath = (value: string) => value.replace(/\/+$/, "") || "/";
            let canonicalUrl: URL | null = null;
            let canonical = "";

            // Run each SEO assertion independently. A short title must not hide
            // missing Open Graph tags, hreflang errors, or duplicate metadata.
            const canonicalLocator = page.locator('link[rel="canonical"]');
            const canonicalCount = await canonicalLocator.count();
            await runSeoCheck("canonical-count", () => {
              expect(canonicalCount, `${routeUrl} must render exactly one canonical link`).toBe(1);
            });
            if (canonicalCount === 1) {
              canonical = (await canonicalLocator.first().getAttribute("href"))?.trim() || "";
              await runSeoCheck("canonical-url", () => {
                expect(canonical, `${routeUrl} canonical URL must be present`).toBeTruthy();
                expect(canonical, `${routeUrl} canonical URL must be absolute`).toMatch(/^https?:\/\//);
              });
              try {
                canonicalUrl = new URL(canonical);
                await runSeoCheck("canonical-route", () => {
                  expect(normalizePath(canonicalUrl!.pathname), `${routeUrl} canonical must point to the crawled locale route`)
                    .toBe(normalizePath(routeUrl));
                  expect(canonicalUrl!.search, `${routeUrl} canonical must not contain query parameters`).toBe("");
                  expect(canonicalUrl!.hash, `${routeUrl} canonical must not contain a fragment`).toBe("");
                });
              } catch (error) {
                seoErrors.push(`canonical-url-format: ${error instanceof Error ? error.message : String(error)}`);
              }
            }

            await runSeoCheck("main-content", () => {
              expect(mainText, `${routeUrl} must render non-empty main content`).not.toBe("");
            });
            await runSeoCheck("title-presence", () => {
              expect(title, `${routeUrl} must have a document title`).not.toBe("");
            });
            const titleLength = Array.from(title).length;
            await runSeoCheck("title-length", () => {
              expect(titleLength, `${routeUrl} title must be at least 30 characters (actual: ${titleLength})`).toBeGreaterThanOrEqual(30);
              expect(titleLength, `${routeUrl} title must be at most 70 characters (actual: ${titleLength})`).toBeLessThanOrEqual(70);
            });
            await runSeoCheck("description-presence", () => {
              expect(description.trim(), `${routeUrl} must have a meta description`).toBeTruthy();
            });
            const descriptionLength = Array.from(description.trim()).length;
            await runSeoCheck("description-length", () => {
              expect(descriptionLength, `${routeUrl} meta description must be at least 70 characters (actual: ${descriptionLength})`).toBeGreaterThanOrEqual(70);
              expect(descriptionLength, `${routeUrl} meta description must be at most 160 characters (actual: ${descriptionLength})`).toBeLessThanOrEqual(160);
            });
            await runSeoCheck("html-lang", async () => {
              await expect(page.locator("html")).toHaveAttribute("lang", language.code);
            });
            // The application sets text direction on the language layout's
            // <main>, not on <html>. Validate the actual rendered contract.
            await runSeoCheck("main-direction", async () => {
              expect(["rtl", "ltr"], `${routeUrl} active language metadata must declare rtl/ltr direction`)
                .toContain(language.direction);
              await expect(page.locator("main").first()).toHaveAttribute("dir", language.direction!);
            });

            const headingAudit = await page.locator("h1,h2,h3,h4,h5,h6").evaluateAll((elements) =>
              elements.map((element) => ({ level: Number(element.tagName.slice(1)), text: (element.textContent || "").trim() })),
            );
            await runSeoCheck("h1-count", () => {
              expect(headingAudit.filter((heading) => heading.level === 1).length, `${routeUrl} must contain exactly one H1`).toBe(1);
            });
            for (const [index, heading] of headingAudit.entries()) {
              await runSeoCheck(`heading-h${heading.level}-text-${index + 1}`, () => {
                expect(heading.text, `${routeUrl} H${heading.level} must not be empty`).not.toBe("");
              });
              if (index > 0) {
                await runSeoCheck(`heading-hierarchy-${index + 1}`, () => {
                  expect(heading.level, `${routeUrl} heading hierarchy must not skip levels after H${headingAudit[index - 1].level}`)
                    .toBeLessThanOrEqual(headingAudit[index - 1].level + 1);
                });
              }
            }

            const requiredOpenGraph = ["og:title", "og:description", "og:url", "og:type", "og:image"];
            let ogUrl: URL | null = null;
            for (const property of requiredOpenGraph) {
              const locator = page.locator(`meta[property="${property}"]`);
              const count = await locator.count();
              await runSeoCheck(`open-graph-${property}-count`, () => {
                expect(count, `${routeUrl} must render exactly one ${property}`).toBe(1);
              });
              if (count !== 1) continue;
              const content = (await locator.first().getAttribute("content"))?.trim() || "";
              await runSeoCheck(`open-graph-${property}-content`, () => {
                expect(content, `${routeUrl} ${property} must not be empty`).toBeTruthy();
              });
              if (property === "og:url" || property === "og:image") {
                await runSeoCheck(`open-graph-${property}-absolute`, () => {
                  expect(content, `${routeUrl} ${property} must be an absolute URL`).toMatch(/^https?:\/\//);
                });
              }
              if (property === "og:url" && content) {
                try { ogUrl = new URL(content); }
                catch (error) { seoErrors.push(`open-graph-og:url-format: ${error instanceof Error ? error.message : String(error)}`); }
              }
            }
            if (ogUrl && canonicalUrl) {
              await runSeoCheck("open-graph-canonical-match", () => {
                expect(normalizePath(ogUrl!.pathname), `${routeUrl} og:url must match the canonical route`)
                  .toBe(normalizePath(canonicalUrl!.pathname));
              });
            }

            const alternateLinks = await page.locator('link[rel="alternate"][hreflang]').evaluateAll((elements) =>
              elements.map((element) => ({
                hreflang: (element.getAttribute("hreflang") || "").trim().toLowerCase(),
                href: (element.getAttribute("href") || "").trim(),
              })),
            );
            for (const activeLanguage of languages) {
              await runSeoCheck(`hreflang-${activeLanguage.code}`, () => {
                const matchingAlternates = alternateLinks.filter((item) =>
                  hreflangMatches(item.hreflang, activeLanguage.code),
                );
                const alternate =
                  matchingAlternates.find((item) =>
                    normalizeHreflang(item.hreflang) === normalizeHreflang(activeLanguage.code),
                  ) ?? matchingAlternates[0];
                expect(
                  matchingAlternates.length,
                  `${routeUrl} must expose exactly one hreflang for active locale ${activeLanguage.code}`,
                ).toBe(1);
                expect(alternate, `${routeUrl} must expose hreflang for active locale ${activeLanguage.code}`).toBeTruthy();
                expect(alternate!.href, `${routeUrl} hreflang ${activeLanguage.code} URL must be absolute`).toMatch(/^https?:\/\//);
                const alternateUrl = new URL(alternate!.href);
                const expectedAlternatePath = `/${activeLanguage.code}${routePath === "/" ? "" : routePath}`;
                expect(normalizePath(alternateUrl.pathname), `${routeUrl} hreflang ${activeLanguage.code} must point to the matching localized route`)
                  .toBe(normalizePath(expectedAlternatePath));
              });
            }

            // Record uniqueness even when a separate length or tag assertion
            // fails, so duplicate metadata is never hidden by an earlier error.
            const localeMetadata = metadataByLocale.get(language.code) ?? {
              titles: new Map<string, string[]>(),
              descriptions: new Map<string, string[]>(),
              canonicals: new Map<string, string[]>(),
            };
            const addUniqueValue = (map: Map<string, string[]>, value: string) => {
              const key = value.trim().replace(/\s+/g, " ").toLocaleLowerCase();
              if (!key) return;
              map.set(key, [...(map.get(key) || []), routeUrl]);
            };
            addUniqueValue(localeMetadata.titles, title);
            addUniqueValue(localeMetadata.descriptions, description);
            addUniqueValue(localeMetadata.canonicals, canonical);
            metadataByLocale.set(language.code, localeMetadata);

            for (const reason of seoErrors) {
              failures.push({
                locale: language.code,
                route: routeUrl,
                stage: "seo-metadata",
                reason,
              });
            }
          } catch (error) {
            failures.push({
              locale: language.code,
              route: routeUrl,
              stage: "seo-metadata",
              reason: error instanceof Error ? error.message : String(error),
            });
          }

          try {
            currentStage = "accessibility";
            axeScanAttemptCount += 1;
            await page.addScriptTag({ content: axe.source });
            const axeResults = await page.evaluate(async (tags: string[]) => {
              const axeRuntime = (window as any).axe;
              return axeRuntime.run(document, { runOnly: { type: "tag", values: tags } });
            }, ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]) as {
              violations: Array<{
                id: string;
                impact: string | null;
                help: string;
                nodes: Array<{ target: string[]; failureSummary: string | null }>;
              }>;
            };
            axeScannedPageCount += 1;
            accessibilityViolationCount += axeResults.violations.length;
            if (axeResults.violations.length > 0) {
              const details = axeResults.violations.map((violation) => {
                const affected = violation.nodes.slice(0, 5).map((node) =>
                  `${node.target.join(", ")} (${node.failureSummary || violation.help})`,
                );
                return `${violation.id} [${violation.impact || "unknown"}]: ${violation.help}; affected: ${affected.join(" | ")}`;
              });
              throw new Error(`axe-core found ${axeResults.violations.length} violation(s): ${details.join(" || ")}`);
            }
  
  
          } catch (error) {
            failures.push({
              locale: language.code,
              route: routeUrl,
              stage: "accessibility",
              reason: error instanceof Error ? error.message : String(error),
            });
          }

          currentStage = "schema-validation";
          const routeSchemaConfig = getJsonLdRouteConfig(routeUrl);
          if (!routeSchemaConfig || !routeSchemaConfig.indexable) {
            throw new Error(`No indexable JSON-LD manifest entry found for ${routeUrl}.`);
          }
          pageResult.schemaPattern = routeSchemaConfig.pattern;

          const responseHtml = await response!.text();
          const schemaScripts = Array.from(
            responseHtml.matchAll(
              /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
            ),
            (match) => match[1],
          );
          // Validate the complete server response. Next.js may stream an async
          // Server Component through a Suspense boundary; React can move or
          // consume streamed script nodes during hydration, so the final DOM
          // node count is not a reliable proxy for the JSON-LD sent to crawlers.
          // Every JSON-LD block in the server response is validated below.
          if (schemaScripts.length === 0) {
            throw new Error(`No JSON-LD script was rendered in the initial HTML for ${routeUrl}.`);
          }

          const emittedSchemaIds: string[] = [];
          for (let scriptIndex = 0; scriptIndex < schemaScripts.length; scriptIndex++) {
            let payload: Record<string, unknown>;
            try {
              payload = JSON.parse(schemaScripts[scriptIndex]) as Record<string, unknown>;
            } catch (error) {
              throw new Error(
                `JSON-LD script #${scriptIndex + 1} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`
              );
            }

            const candidateSchemaIds = routeSchemaConfig.schemaIds.filter((schemaId) => {
              const definition = getJsonLdSchemaDefinition(schemaId);
              return definition.expectedType === "@graph"
                ? Array.isArray(payload["@graph"])
                : payload["@type"] === definition.expectedType;
            });

            if (candidateSchemaIds.length === 0) {
              throw new Error(`JSON-LD script #${scriptIndex + 1} has an undeclared schema type on ${routeUrl}.`);
            }

            let validatedSchemaId: string | undefined;
            const validationErrors: string[] = [];
            for (const schemaId of candidateSchemaIds) {
              try {
                validateJsonLdData(schemaId, payload);
                validatedSchemaId = schemaId;
                break;
              } catch (error) {
                validationErrors.push(error instanceof Error ? error.message : String(error));
              }
            }

            if (!validatedSchemaId) {
              throw new Error(`JSON-LD script #${scriptIndex + 1} failed validation: ${validationErrors.join(" | ")}`);
            }

            emittedSchemaIds.push(validatedSchemaId);
          }

          const duplicateSchemaIds = emittedSchemaIds.filter(
            (schemaId, index) => emittedSchemaIds.indexOf(schemaId) !== index,
          );
          if (duplicateSchemaIds.length > 0) {
            throw new Error(`Duplicate JSON-LD schema output: ${[...new Set(duplicateSchemaIds)].join(", ")}.`);
          }

          const requiredSchemaIds = routeSchemaConfig.schemaIds.filter((schemaId) => schemaId !== "item-list");
          const missingSchemaIds = requiredSchemaIds.filter((schemaId) => !emittedSchemaIds.includes(schemaId));
          if (missingSchemaIds.length > 0) {
            throw new Error(`Missing required JSON-LD schema output: ${missingSchemaIds.join(", ")}.`);
          }

          pageResult.schemaCount = schemaScripts.length;
          pageResult.schemaIds = emittedSchemaIds;
          currentStage = "page-crawl";

          expect(jsErrors, `${routeUrl} must not throw uncaught JavaScript errors`).toEqual([]);
          const pageFailures = failures.filter((failure) => failure.locale === language.code && failure.route === routeUrl);
          if (pageFailures.length > 0) {
            pageResult.outcome = "failed";
            pageResult.reason = pageFailures.map((failure) => `${failure.stage}: ${failure.reason}`).join(" | ");
          } else {
            checked.push({
              locale: language.code,
              route: routePath,
              routeType: routeCase.type,
              title,
              schemaCount: pageResult.schemaCount,
              schemaIds: pageResult.schemaIds,
              schemaPattern: pageResult.schemaPattern,
            });
            pageResult.outcome = "passed";
          }
        } catch (error) {
          const reason = error instanceof Error ? error.message : String(error);
          pageResult.outcome = "failed";
          pageResult.reason = reason;
          failures.push({
            locale: language.code,
            route: routeUrl,
            stage: currentStage,
            reason,
          });
        } finally {
          page.off("pageerror", onPageError);
          await page.close().catch(() => undefined);
        }
      }
    }

    for (const [locale, metadata] of metadataByLocale) {
      for (const [value, routes] of metadata.titles) {
        if (routes.length > 1) failures.push({ locale, route: routes.join(", "), stage: "seo-metadata", reason: `Duplicate document title "${value}" appears on ${routes.length} routes.` });
      }
      for (const [value, routes] of metadata.descriptions) {
        if (routes.length > 1) failures.push({ locale, route: routes.join(", "), stage: "seo-metadata", reason: `Duplicate meta description "${value}" appears on ${routes.length} routes.` });
      }
      for (const [value, routes] of metadata.canonicals) {
        if (routes.length > 1) failures.push({ locale, route: routes.join(", "), stage: "seo-metadata", reason: `Duplicate canonical URL "${value}" appears on ${routes.length} routes.` });
      }
    }

    await context.close();

    for (const url of blockedExternalApiRequests) {
      failures.push({
        locale: "browser",
        route: url,
        stage: "page-crawl",
        reason: "External API request was blocked; all non-translation APIs must use local mocks.",
      });
    }

    const expectedSchemaPatterns = routeManifest.routes
      .filter((route) => route.indexable)
      .map((route) => route.pattern);
    const schemaCoverageFailures = languages.flatMap((language) => {
      const coveredPatterns = new Set(
        pageResults
          .filter((result) => result.locale === language.code && result.schemaCount > 0 && result.schemaPattern)
          .map((result) => result.schemaPattern as string),
      );
      return expectedSchemaPatterns
        .filter((pattern) => !coveredPatterns.has(pattern))
        .map((pattern) => `${language.code}:${pattern}`);
    });
    for (const missingRoute of schemaCoverageFailures) {
      const [locale, ...patternParts] = missingRoute.split(":");
      failures.push({
        locale,
        route: patternParts.join(":"),
        stage: "schema-validation",
        reason: "Indexable manifest route was not successfully crawled for this active language.",
      });
    }

    const stageNames = ["seo-metadata", "accessibility", "schema-validation", "page-crawl"] as const;
    const stageSummary = Object.fromEntries(stageNames.map((stage) => {
      const stageFailures = failures.filter((failure) => failure.stage === stage);
      const affectedPages = new Set(
        stageFailures
          .filter((failure) => pageResults.some((page) => page.locale === failure.locale && page.route === failure.route))
          .map((failure) => `${failure.locale}:${failure.route}`),
      );
      return [stage, {
        attemptedPages: pageResults.length,
        passedPages: pageResults.length - affectedPages.size,
        failedPages: affectedPages.size,
        issueCount: stageFailures.length,
      }];
    }));

    const summary = {
      languageCodes: languages.map(({ code }) => code),
      blockedExternalApiRequests: [...blockedExternalApiRequests],
      staticRouteCount: staticPublicRoutes.length,
      dynamicRouteCount: dynamicPublicRoutes.length,
      routeCountPerLanguage: uniqueRouteCount,
      expectedPageCount: languages.length * publicRoutes.length,
      checkedCount: checked.length,
      schemaValidatedPageCount: pageResults.filter((result) => result.schemaCount > 0).length,
      schemaScriptCount: pageResults.reduce((total, result) => total + result.schemaCount, 0),
      schemaRoutePatternCount: new Set(pageResults.map((result) => result.schemaPattern).filter(Boolean)).size,
      stageSummary,
      axeScanAttemptCount,
      axeScannedPageCount,
      accessibilityViolationCount,
      checked,
      pageResults,
      dictionaryChecks,
      failures,
      dynamicRoutesIncluded: true,
      translationProxy: translationAdminApiURL,
      translationSource: `${translationAdminApiURL}/api/translations?active=true`,
      translationFiles: languages.map(({ code, file_url }) => ({ code, file_url })),
    };

    const summaryJson = JSON.stringify(summary, null, 2);
    mkdirSync("phase-1-results", { recursive: true });
    writeFileSync("phase-1-results/static-crawl-summary.json", summaryJson, "utf8");
    await test.info().attach("static-crawl-summary.json", {
      body: summaryJson,
      contentType: "application/json",
    });

    // Print every attempted URL at the end of the run, not only successful pages.
    console.log("\n========== STATIC CRAWL RESULTS ==========");
    const formatStageSummary = (stage: typeof stageNames[number]) => {
      const result = stageSummary[stage];
      return `${stage}: ${result.passedPages} passed / ${result.failedPages} failed (${result.issueCount} issues)`;
    };
    console.log(`Languages: ${languages.map(({ code }) => code).join(", ")} | Routes per language: ${publicRoutes.length} (static: ${staticPublicRoutes.length}, dynamic: ${dynamicPublicRoutes.length})`);
    console.log(`Stage summary | ${stageNames.map(formatStageSummary).join(" | ")}`);
    console.log(`Page summary | Attempted: ${pageResults.length} | Fully passed: ${checked.length} | With one or more issues: ${pageResults.length - checked.length} | JSON-LD validated pages: ${pageResults.filter((result) => result.schemaCount > 0).length} | JSON-LD scripts: ${pageResults.reduce((total, result) => total + result.schemaCount, 0)} | axe scans completed: ${axeScannedPageCount}/${pageResults.length} (attempted: ${axeScanAttemptCount})`);
    for (const result of pageResults) {
      const status = result.status === null ? "NO RESPONSE" : String(result.status);
      const suffix = result.outcome === "passed"
        ? `PASS | ${status} | ${result.title}`
        : `FAIL | ${status} | ${(result.reason || "Unknown failure").split("\n")[0]}`;
      console.log(`[${result.locale}] ${result.route} — ${suffix}`);
    }
    console.log("========== END STATIC CRAWL RESULTS ==========");

    // Fail only after every language and route has been attempted and the full
    // diagnostic report has been attached to the Playwright test result.
    expect(
      failures,
      `Crawl completed with ${failures.length} failure(s). See static-crawl-summary.json for every affected locale and URL.`,
    ).toEqual([]);
  });
});
