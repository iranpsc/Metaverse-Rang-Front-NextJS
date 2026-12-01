import { describe, expect, it } from "vitest";
import {
  getJsonLdSchemaDefinition,
  type JsonLdSchemaId,
} from "./registry";
import {
  GOOGLE_RICH_RESULT_FEATURES,
  GOOGLE_RETIRED_RICH_RESULT_TYPES,
  GOOGLE_STRUCTURED_DATA_GALLERY_URL,
  GOOGLE_STRUCTURED_DATA_POLICY_REVIEWED_AT,
  getGoogleRichResultFeatures,
  getJsonLdSchemaTypes,
} from "./google-rich-results";

const registeredSchemaIds: JsonLdSchemaId[] = [
  "about-page",
  "article",
  "article-news",
  "breadcrumb",
  "collection-page",
  "citizen-person",
  "citizen-workspace-page",
  "contact-page",
  "event",
  "faq-page",
  "financial-product",
  "item-list",
  "organization",
  "local-business",
  "profile-page",
  "real-estate-listing",
  "software-application",
  "video-object",
  "webpage",
  "website",
  "whitepaper-page",
];

describe("Google Search structured-data eligibility policy", () => {
  it("records the official source and a review date", () => {
    expect(GOOGLE_STRUCTURED_DATA_GALLERY_URL).toBe(
      "https://developers.google.com/search/docs/appearance/structured-data/search-gallery",
    );
    expect(GOOGLE_STRUCTURED_DATA_POLICY_REVIEWED_AT).toMatch(/^2026-\d{2}-\d{2}$/);
  });

  it("maps only registered schema templates to documented Google Search features", () => {
    const featureIds = new Set<string>();

    for (const feature of GOOGLE_RICH_RESULT_FEATURES) {
      expect(featureIds.has(feature.id)).toBe(false);
      featureIds.add(feature.id);
      expect(feature.documentationUrl).toMatch(/^https:\/\/developers\.google\.com\/search\//);
      expect(feature.schemaTypes.length).toBeGreaterThan(0);
      expect(feature.schemaIds.length).toBeGreaterThan(0);

      for (const schemaId of feature.schemaIds) {
        expect(registeredSchemaIds).toContain(schemaId);
        const definition = getJsonLdSchemaDefinition(schemaId as JsonLdSchemaId);

        if (definition.expectedType !== "@graph") {
          expect(feature.schemaTypes).toContain(definition.expectedType);
        }
      }
    }
  });

  it("detects supported feature types in root objects and nested @graph nodes", () => {
    expect(
      getGoogleRichResultFeatures({
        "@context": "https://schema.org",
        "@type": "NewsArticle",
      }).map((feature) => feature.id),
    ).toContain("article");

    const graph = {
      "@context": "https://schema.org",
      "@graph": [
        { "@type": "Organization", name: "MetaRang" },
        {
          "@type": "BreadcrumbList",
          itemListElement: [{ "@type": "ListItem", position: 1, name: "Home" }],
        },
        { "@type": "WebPage", name: "Whitepaper" },
      ],
    };

    expect(getJsonLdSchemaTypes(graph)).toEqual([
      "BreadcrumbList",
      "ListItem",
      "Organization",
      "WebPage",
    ]);
    expect(getGoogleRichResultFeatures(graph).map((feature) => feature.id)).toEqual([
      "breadcrumb",
      "organization",
    ]);
  });

  it("does not classify generic Schema.org vocabulary as a Google rich-result feature", () => {
    for (const schemaType of [
      "AboutPage",
      "CollectionPage",
      "ContactPage",
      "FinancialProduct",
      "ItemList",
      "Person",
      "RealEstateListing",
      "Thing",
      "WebPage",
      "WebSite",
    ]) {
      expect(getGoogleRichResultFeatures({ "@type": schemaType })).toEqual([]);
    }
  });

  it("marks FAQPage as retired for Google rich results, not as invalid Schema.org", () => {
    expect(GOOGLE_RETIRED_RICH_RESULT_TYPES).toEqual([
      expect.objectContaining({
        schemaType: "FAQPage",
        effectiveDate: "2026-05-07",
      }),
    ]);
    expect(getGoogleRichResultFeatures({ "@type": "FAQPage" })).toEqual([]);
    expect(getJsonLdSchemaTypes({ "@type": "FAQPage" })).toContain("FAQPage");
  });

  it("does not mistake a standalone ItemList for Google's restricted carousel feature", () => {
    expect(
      getGoogleRichResultFeatures({
        "@type": "ItemList",
        itemListElement: [{ "@type": "ListItem", position: 1, name: "An article" }],
      }),
    ).toEqual([]);
  });

  it("normalizes Schema.org type IRIs and handles @type arrays", () => {
    expect(
      getGoogleRichResultFeatures({
        "@type": ["https://schema.org/Article", "schema:BreadcrumbList"],
      }).map((feature) => feature.id),
    ).toEqual(["article", "breadcrumb"]);
  });
});
