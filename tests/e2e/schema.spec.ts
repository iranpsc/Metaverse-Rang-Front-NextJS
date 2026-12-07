import { expect, test } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  GOOGLE_RICH_RESULT_FEATURES,
  GOOGLE_RETIRED_RICH_RESULT_TYPES,
  GOOGLE_RICH_RESULTS_TEST_URL,
  GOOGLE_STRUCTURED_DATA_GALLERY_URL,
  GOOGLE_STRUCTURED_DATA_POLICY_REVIEWED_AT,
  SCHEMA_ORG_VALIDATOR_URL,
  getGoogleRichResultFeatures,
  getJsonLdSchemaTypes,
} from "../../src/schemas/json-ld/google-rich-results";
import {
  getJsonLdRouteConfig,
  getJsonLdSchemaDefinition,
  validateJsonLdData,
} from "../../src/schemas/json-ld/registry";
import routeManifest from "../../src/schemas/json-ld/index.manifest.json";

function createRoutePath(pattern: string): string {
  const fixtures: Record<string, string> = {
    category: "general",
    subcategory: "basics",
    slug: pattern.startsWith("/news/") ? "sample-news" : "sample-article",
    id: pattern.startsWith("/citizens/") ? "hm-2000001" : "1",
    videoId: "1",
    levelName: "citizen-baguette",
    tabs: "general-info",
    versions: "1.0",
  };

  return pattern.replace(
    /\[\[?\.\.\.([^\]]+)\]\]?|\[([^\]]+)\]/g,
    (_match, catchAll: string | undefined, single: string | undefined) => {
      const key = catchAll || single;
      if (!key) {
        throw new Error(`Could not resolve a dynamic segment in route pattern "${pattern}".`);
      }
      const value = fixtures[key];
      if (!value) {
        throw new Error(`No E2E route fixture is defined for "${key}" in "${pattern}".`);
      }
      return value;
    },
  );
}

const indexableRoutes = routeManifest.routes.filter((route) => route.indexable);

test.describe("server-rendered JSON-LD browser validation", () => {
  test("renders valid registry schemas for every active locale and indexable route pattern", async ({ page, request }) => {
    test.setTimeout(20 * 60_000);

    const failures: string[] = [];
    const coveredPatterns = new Set<string>();
    const googleFeatureUrls = new Map<string, Set<string>>();
    const googleFeatureTypes = new Map<string, Set<string>>();
    const schemaOrgPayloads = new Map<string, { jsonld: Record<string, unknown>; locations: string[] }>();
    const mockApiURL = process.env.PLAYWRIGHT_MOCK_API_URL || "http://127.0.0.1:9999";
    const translationsResponse = await request.get(`${mockApiURL}/api/translations?active=true`);
    expect(
      translationsResponse.ok(),
      `Could not load active E2E locales from the mock translation API (HTTP ${translationsResponse.status()}).`,
    ).toBe(true);

    const translationsPayload = await translationsResponse.json() as {
      data?: Array<{ code?: string }>;
    };
    const activeLocales = [...new Set(
      (translationsPayload.data || [])
        .map((language) => language.code?.trim())
        .filter((code): code is string => Boolean(code && /^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/.test(code))),
    )];

    expect(activeLocales.length, "The mock translation API must expose at least one active locale.").toBeGreaterThan(0);

    const expectedLocales = (process.env.SCHEMA_EXPECTED_ACTIVE_LOCALES || "")
      .split(",")
      .map((locale) => locale.trim())
      .filter(Boolean);
    if (expectedLocales.length > 0) {
      expect(
        [...activeLocales].sort(),
        "The schema E2E locale matrix must match SCHEMA_EXPECTED_ACTIVE_LOCALES; otherwise active production locales may be silently skipped.",
      ).toEqual([...expectedLocales].sort());
    }

    const record = (condition: boolean, message: string) => {
      if (!condition) failures.push(message);
    };

    record(
      indexableRoutes.length === 30,
      `Manifest should contain 30 indexable routes; found ${indexableRoutes.length}.`,
    );

    for (const locale of activeLocales) {
      for (const route of indexableRoutes) {
        let localizedUrl = route.pattern;

        await test.step(`${locale}:${route.pattern}`, async () => {
        try {
          const routePath = createRoutePath(route.pattern);
          localizedUrl = `/${locale}${routePath === "/" ? "" : routePath}`;
          const routeConfig = getJsonLdRouteConfig(localizedUrl);

          record(
            Boolean(routeConfig),
            `${localizedUrl}: route must resolve to the JSON-LD manifest.`,
          );
          record(
            routeConfig?.indexable === true,
            `${localizedUrl}: route must resolve as indexable.`,
          );
          record(
            routeConfig?.pattern === route.pattern,
            `${localizedUrl}: resolved pattern "${routeConfig?.pattern ?? "undefined"}" does not match "${route.pattern}".`,
          );

          if (!routeConfig) return;

          const response = await page.goto(localizedUrl, {
            waitUntil: "domcontentloaded",
            timeout: 20_000,
          });

          if (!response) {
            failures.push(`${localizedUrl}: navigation returned no document response.`);
            return;
          }

          record(response.status() === 200, `${localizedUrl}: expected HTTP 200, received ${response.status()}.`);
          record(
            (response.headers()["content-type"] || "").includes("text/html"),
            `${localizedUrl}: response content type is not text/html.`,
          );

          const html = await response.text();
          const scripts = Array.from(
            html.matchAll(
              /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
            ),
            (match) => match[1],
          );

          record(
            scripts.length > 0,
            `${localizedUrl}: no JSON-LD script was found in the initial server HTML.`,
          );

          const domScripts = page.locator('script[type="application/ld+json"]');
          try {
            // Suspense can stream JSON-LD after domcontentloaded. Wait for the
            // browser parser to attach all scripts found in the completed HTML.
            await expect(domScripts).toHaveCount(scripts.length, { timeout: 15_000 });
          } catch {
            const domScriptCount = await domScripts.count();
            failures.push(
              `${localizedUrl}: completed HTML contains ${scripts.length} JSON-LD scripts, but the browser DOM contains ${domScriptCount} after waiting for streamed content.`,
            );
          }

          const emittedSchemaIds: string[] = [];
          const scriptMappings: string[] = [];

          for (const [index, script] of scripts.entries()) {
            let payload: Record<string, unknown>;

            try {
              payload = JSON.parse(script) as Record<string, unknown>;
            } catch (error) {
              failures.push(
                `${localizedUrl}: JSON-LD script #${index + 1} is invalid JSON: ${error instanceof Error ? error.message : String(error)}`,
              );
              continue;
            }

            const candidateSchemaIds = routeConfig.schemaIds.filter((schemaId) => {
              const definition = getJsonLdSchemaDefinition(schemaId);
              return definition.expectedType === "@graph"
                ? Array.isArray(payload["@graph"])
                : payload["@type"] === definition.expectedType;
            });

            if (candidateSchemaIds.length === 0) {
              failures.push(
                `${localizedUrl}: JSON-LD script #${index + 1} has undeclared @type "${String(payload["@type"] ?? (Array.isArray(payload["@graph"]) ? "@graph" : "missing"))}".`,
              );
              continue;
            }

            const validationErrors: string[] = [];
            const validSchemaIds: string[] = [];

            for (const schemaId of candidateSchemaIds) {
              try {
                validateJsonLdData(schemaId, payload);
                validSchemaIds.push(schemaId);
              } catch (error) {
                validationErrors.push(
                  `${schemaId}: ${error instanceof Error ? error.message : String(error)}`,
                );
              }
            }

            if (validSchemaIds.length === 0) {
              failures.push(
                `${localizedUrl}: JSON-LD script #${index + 1} failed registry validation. ${validationErrors.join(" | ")}`,
              );
              continue;
            }

            // Keep each distinct rendered JSON-LD payload for offline Schema.org vocabulary validation.
            // Locations are retained for actionable CI diagnostics without spending one API credit per page.
            const schemaOrgKey = JSON.stringify(payload);
            const schemaOrgEntry = schemaOrgPayloads.get(schemaOrgKey) ?? { jsonld: payload, locations: [] };
            schemaOrgEntry.locations.push(localizedUrl);
            schemaOrgPayloads.set(schemaOrgKey, schemaOrgEntry);

            // Count a Google feature candidate only after the emitted JSON-LD
            // has passed the route's registry contract.
            const detectedSchemaTypes = getJsonLdSchemaTypes(payload);
            for (const feature of getGoogleRichResultFeatures(payload)) {
              const candidateUrls = googleFeatureUrls.get(feature.id) ?? new Set<string>();
              candidateUrls.add(localizedUrl);
              googleFeatureUrls.set(feature.id, candidateUrls);

              const candidateTypes = googleFeatureTypes.get(feature.id) ?? new Set<string>();
              feature.schemaTypes
                .filter((schemaType) => detectedSchemaTypes.includes(schemaType))
                .forEach((schemaType) => candidateTypes.add(schemaType));
              googleFeatureTypes.set(feature.id, candidateTypes);
            }

            // Prefer a schema ID not already assigned to an earlier script when multiple
            // registry definitions share the same Schema.org @type.
            const unusedValidIds = validSchemaIds.filter((schemaId) => !emittedSchemaIds.includes(schemaId));
            const validatedSchemaId = unusedValidIds[0] ?? validSchemaIds[0];

            emittedSchemaIds.push(validatedSchemaId);
            scriptMappings.push(`#${index + 1} → ${validatedSchemaId}`);
          }

          const schemaIdCounts = new Map<string, number>();
          for (const schemaId of emittedSchemaIds) {
            schemaIdCounts.set(schemaId, (schemaIdCounts.get(schemaId) ?? 0) + 1);
          }

          for (const [schemaId, count] of schemaIdCounts) {
            if (count > 1) {
              failures.push(
                `${localizedUrl}: schema "${schemaId}" was assigned to ${count} scripts (duplicate mapping). Scripts: ${scriptMappings.join(", ")}.`,
              );
            }
          }

          const requiredSchemaIds = routeConfig.schemaIds.filter((schemaId) => schemaId !== "item-list");
          for (const requiredSchemaId of requiredSchemaIds) {
            record(
              emittedSchemaIds.includes(requiredSchemaId),
              `${localizedUrl}: required schema "${requiredSchemaId}" was not emitted. Detected: ${emittedSchemaIds.join(", ") || "none"}.`,
            );
          }

          if (scripts.length > 0 && emittedSchemaIds.length === 0) {
            failures.push(`${localizedUrl}: none of the emitted JSON-LD scripts passed registry validation.`);
          }

          coveredPatterns.add(`${locale}:${route.pattern}`);
        } catch (error) {
          failures.push(
            `${localizedUrl}: unexpected route-test error: ${error instanceof Error ? error.stack ?? error.message : String(error)}`,
          );
        }
      });
      }
    }

    const expectedCoverageKeys = activeLocales.flatMap((locale) =>
      indexableRoutes.map((route) => `${locale}:${route.pattern}`),
    );
    const missingPatterns = expectedCoverageKeys.filter((key) => !coveredPatterns.has(key));

    record(
      missingPatterns.length === 0,
      `Not all active-locale/indexable-route combinations were exercised. Missing: ${missingPatterns.join(", ") || "none"}.`,
    );

    const googleFeatureInventory = GOOGLE_RICH_RESULT_FEATURES.map((feature) => ({
      id: feature.id,
      label: feature.label,
      schemaTypes: [...feature.schemaTypes],
      detectedSchemaTypes: [...(googleFeatureTypes.get(feature.id) ?? [])].sort(),
      documentationUrl: feature.documentationUrl,
      candidateCount: googleFeatureUrls.get(feature.id)?.size ?? 0,
      candidatePaths: [...(googleFeatureUrls.get(feature.id) ?? [])].sort(),
    }));

    const googleRichResultsReport = {
      generatedAt: new Date().toISOString(),
      policyReviewedAt: GOOGLE_STRUCTURED_DATA_POLICY_REVIEWED_AT,
      policySource: GOOGLE_STRUCTURED_DATA_GALLERY_URL,
      officialRichResultsTest: GOOGLE_RICH_RESULTS_TEST_URL,
      schemaOrgValidator: SCHEMA_ORG_VALIDATOR_URL,
      executionMode: process.env.CI ? "ci-mock-backed" : "local-mock-backed",
      activeLocales,
      indexableRoutePatterns: indexableRoutes.length,
      routeLocaleCombinationsChecked: coveredPatterns.size,
      googleFeatureCandidates: googleFeatureInventory,
      retiredGoogleRichResultTypes: GOOGLE_RETIRED_RICH_RESULT_TYPES,
      officialExternalValidationStatus: "pending-manual-validation-on-deployed-public-urls",
      automatedFailures: failures,
      limitations: [
        "This report classifies Google-supported structured-data feature types; it is not Google's Rich Results Test output.",
        "The automated E2E run uses local mock-backed routes and cannot establish eligibility of live production content.",
        "Google's published Rich Results Test help documents the web interface, not a supported public API for deterministic CI execution.",
      ],
    };

    const reportDirectory = join(process.cwd(), "schema-validation");
    mkdirSync(reportDirectory, { recursive: true });
    const jsonReportPath = join(reportDirectory, "google-rich-results-candidates.json");
    const markdownReportPath = join(reportDirectory, "google-rich-results-candidates.md");
    const schemaOrgInputPath = join(reportDirectory, "schemaorg-input.json");
    writeFileSync(
      schemaOrgInputPath,
      JSON.stringify({ generatedAt: new Date().toISOString(), payloads: [...schemaOrgPayloads.values()] }, null, 2) + "\n",
      "utf8",
    );
    writeFileSync(jsonReportPath, JSON.stringify(googleRichResultsReport, null, 2) + "\n", "utf8");

    const markdownReport = [
      "# Google Search structured-data candidate inventory",
      "",
      `Generated: ${googleRichResultsReport.generatedAt}`,
      `Policy reviewed: ${GOOGLE_STRUCTURED_DATA_POLICY_REVIEWED_AT}`,
      `Execution mode: ${googleRichResultsReport.executionMode}`,
      `Locales: ${activeLocales.join(", ")}`,
      `Route patterns: ${indexableRoutes.length} · Locale/route checks: ${coveredPatterns.size}`,
      "",
      "> This is an automated project preflight, not an official Google Rich Results Test result. External validation remains pending for deployed public URLs.",
      "",
      "| Google feature | Detected type(s) | Candidate route count |",
      "|---|---|---:|",
      ...googleFeatureInventory.map((feature) =>
        `| ${feature.label} | ${feature.detectedSchemaTypes.join(", ") || "—"} | ${feature.candidateCount} |`,
      ),
      "",
      "## Candidate paths",
      "",
      ...googleFeatureInventory.flatMap((feature) => [
        `### ${feature.label}`,
        ...(feature.candidatePaths.length
          ? feature.candidatePaths.map((path) => `- ${path}`)
          : ["- No rendered candidate found in the current route/locale fixtures."]),
        `- Google documentation: ${feature.documentationUrl}`,
        "",
      ]),
      "## Retired feature types",
      "",
      ...GOOGLE_RETIRED_RICH_RESULT_TYPES.map((item) =>
        `- ${item.schemaType}: ${item.reason} (effective ${item.effectiveDate}).`,
      ),
      "",
      "## External validation",
      "",
      `- [Google Rich Results Test](${GOOGLE_RICH_RESULTS_TEST_URL})`,
      `- [Schema.org Validator](${SCHEMA_ORG_VALIDATOR_URL})`,
      "- Status: PENDING — run against publicly accessible deployed URLs and record the exact commit, URL, date, errors, warnings, and evidence.",
      "",
    ].join("\n");

    writeFileSync(markdownReportPath, markdownReport, "utf8");
    test.info().annotations.push({
      type: "Google structured-data candidate report",
      description: "schema-validation/google-rich-results-candidates.md",
    });

    console.info(
      [
        "",
        "[Google structured-data candidate coverage]",
        ...googleFeatureInventory.map((feature) =>
          `- ${feature.label}: ${feature.candidateCount} rendered route(s)`,
        ),
        `- External Google Rich Results Test: pending manual validation (${GOOGLE_RICH_RESULTS_TEST_URL})`,
        `- Candidate report: ${jsonReportPath}`,
      ].join("\n"),
    );

    const report = failures.length
      ? [
          `JSON-LD E2E validation found ${failures.length} failure(s) across ${activeLocales.length} active locale(s) and ${indexableRoutes.length} indexable route patterns:`,
          ...failures.map((failure, index) => `${index + 1}. ${failure}`),
        ].join("\n")
      : `All ${activeLocales.length} active locale(s) × ${indexableRoutes.length} indexable route patterns passed JSON-LD E2E validation.`;

    expect(failures, report).toEqual([]);
  });
});
