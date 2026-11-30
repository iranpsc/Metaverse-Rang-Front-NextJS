import { expect, test } from "@playwright/test";
import {
  getJsonLdRouteConfig,
  getJsonLdSchemaDefinition,
  validateJsonLdData,
} from "../../src/schemas/json-ld/registry";
import routeManifest from "../../src/schemas/json-ld/index.manifest.json";

const locale = "fa";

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
  test("renders valid registry schemas for every indexable route pattern", async ({ page }) => {
    test.setTimeout(5 * 60_000);

    expect(indexableRoutes).toHaveLength(30);

    const coveredPatterns = new Set<string>();

    for (const route of indexableRoutes) {
      const routePath = createRoutePath(route.pattern);
      const localizedUrl = `/${locale}${routePath === "/" ? "" : routePath}`;
      const routeConfig = getJsonLdRouteConfig(localizedUrl);

      expect(routeConfig, `${localizedUrl} must resolve to the JSON-LD manifest`).toBeDefined();
      expect(routeConfig?.indexable, `${localizedUrl} must resolve to an indexable route`).toBe(true);
      expect(routeConfig?.pattern).toBe(route.pattern);

      await test.step(localizedUrl, async () => {
        const response = await page.goto(localizedUrl, {
          waitUntil: "domcontentloaded",
          timeout: 20_000,
        });

        expect(response, `${localizedUrl} must return a document response`).not.toBeNull();
        expect(response!.status(), `${localizedUrl} must return HTTP 200`).toBe(200);
        expect(response!.headers()["content-type"] || "").toContain("text/html");

        const html = await response!.text();
        const scripts = Array.from(
          html.matchAll(
            /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
          ),
          (match) => match[1],
        );

        expect(scripts.length, `${localizedUrl} must include JSON-LD in the initial server HTML`).toBeGreaterThan(0);
        await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(scripts.length);

        const emittedSchemaIds: string[] = [];

        for (const [index, script] of scripts.entries()) {
          let payload: Record<string, unknown>;
          try {
            payload = JSON.parse(script) as Record<string, unknown>;
          } catch (error) {
            throw new Error(
              `${localizedUrl}: JSON-LD script #${index + 1} is invalid JSON: ${error instanceof Error ? error.message : String(error)}`,
            );
          }

          const candidateSchemaIds = routeConfig!.schemaIds.filter((schemaId) => {
            const definition = getJsonLdSchemaDefinition(schemaId);
            return definition.expectedType === "@graph"
              ? Array.isArray(payload["@graph"])
              : payload["@type"] === definition.expectedType;
          });

          expect(
            candidateSchemaIds.length,
            `${localizedUrl}: JSON-LD script #${index + 1} must use a schema declared by the route manifest`,
          ).toBeGreaterThan(0);

          const validationErrors: string[] = [];
          let validatedSchemaId: string | undefined;

          for (const schemaId of candidateSchemaIds) {
            try {
              validateJsonLdData(schemaId, payload);
              validatedSchemaId = schemaId;
              break;
            } catch (error) {
              validationErrors.push(error instanceof Error ? error.message : String(error));
            }
          }

          expect(
            validatedSchemaId,
            `${localizedUrl}: JSON-LD script #${index + 1} failed registry validation: ${validationErrors.join(" | ")}`,
          ).toBeDefined();

          emittedSchemaIds.push(validatedSchemaId!);
        }

        expect(
          new Set(emittedSchemaIds).size,
          `${localizedUrl} must not emit duplicate schema types`,
        ).toBe(emittedSchemaIds.length);

        const requiredSchemaIds = routeConfig!.schemaIds.filter((schemaId) => schemaId !== "item-list");
        for (const requiredSchemaId of requiredSchemaIds) {
          expect(
            emittedSchemaIds,
            `${localizedUrl} must emit required schema "${requiredSchemaId}"`,
          ).toContain(requiredSchemaId);
        }

        coveredPatterns.add(route.pattern);
      });
    }

    expect(
      [...coveredPatterns].sort(),
      "Every indexable JSON-LD manifest route pattern must be exercised by the browser test",
    ).toEqual(indexableRoutes.map((route) => route.pattern).sort());
  });
});
