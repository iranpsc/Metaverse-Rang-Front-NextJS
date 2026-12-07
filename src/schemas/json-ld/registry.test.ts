import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import JsonLdScript from "./JsonLdScript";
import routeManifest from "./index.manifest.json";
import {
  generateJsonLd,
  getJsonLdRouteConfig,
  getJsonLdSchemaDefinition,
  serializeJsonLd,
  validateJsonLdData,
  validateJsonLdRegistry,
  type JsonLdSchemaId,
  type JsonLdValues,
} from "./registry";

const schemaIds: JsonLdSchemaId[] = [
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

const fixtureUrl = "https://example.com/resource";
const fixtureDate = "2026-01-15T10:30:00+00:00";

function fixtureForPlaceholder(name: string, schemaId: JsonLdSchemaId): unknown {
  if (name === "telephone" && schemaId === "local-business") return "+12025550123";

  if (["startDate", "endDate", "uploadDate", "datePublished", "dateModified", "datePosted"].includes(name)) {
    return fixtureDate;
  }

  if (name === "location") {
    return {
      "@type": "Place",
      name: "Test location",
      address: {
        "@type": "PostalAddress",
        streetAddress: "1 Test Street",
        addressCountry: "DE",
      },
    };
  }

  if (name === "availability" && schemaId === "real-estate-listing") {
    return "https://schema.org/InStock";
  }

  if (name === "priceCurrency") return "USD";

  if (name === "offers" && schemaId === "software-application") {
    return { "@type": "Offer", price: 0, priceCurrency: "USD" };
  }

  if (name === "aggregateRating" && schemaId === "software-application") {
    return { "@type": "AggregateRating", ratingValue: 4.5, ratingCount: 100 };
  }

  if (name === "review" && schemaId === "software-application") {
    return {
      "@type": "Review",
      author: { "@type": "Person", name: "Test reviewer" },
      reviewRating: { "@type": "Rating", ratingValue: 5, bestRating: 5 },
    };
  }

  if (name === "address") {
    return {
      "@type": "PostalAddress",
      streetAddress: "1 Test Street",
      addressLocality: "Test City",
      addressRegion: "Test Region",
      addressCountry: "DE",
    };
  }

  if (name === "contentLocation") {
    return { "@type": "Place", name: "Test place" };
  }

  if (name === "questions") {
    return [{
      "@type": "Question",
      name: "Test question",
      acceptedAnswer: { "@type": "Answer", text: "Test answer" },
    }];
  }

  if (name === "interactionStatistic") {
    return [{
      "@type": "InteractionCounter",
      userInteractionCount: 1,
      interactionType: "https://schema.org/LikeAction",
    }];
  }

  if (name === "items" || name === "breadcrumbs") {
    const item = {
      "@type": "ListItem",
      position: 1,
      name: "Test item",
      item: fixtureUrl,
    };
    if (
      (name === "items" && schemaId === "breadcrumb") ||
      name === "breadcrumbs"
    ) {
      return [item, { ...item, position: 2, name: "Second item" }];
    }
    return [item];
  }

  if (name === "sameAs") return [fixtureUrl];
  if (name === "images") return [fixtureUrl];
  if (name === "imageUrl" && ["article", "article-news"].includes(schemaId)) {
    return [fixtureUrl];
  }

  if (name === "mainEntityOfPage") {
    return { "@type": "WebPage", "@id": fixtureUrl };
  }

  if (name === "mainEntity" && schemaId === "profile-page") {
    return { "@type": "Person", name: "Test person" };
  }

  if (name === "property") {
    return { "@type": "Residence", name: "Test property" };
  }

  if ([
    "author",
    "publisher",
    "organization",
    "provider",
    "organizer",
    "creator",
    "mainEntity",
  ].includes(name)) {
    return {
      "@type": name === "author" ? "Person" : "Organization",
      name: "Test entity",
    };
  }

  if (["price", "numberOfItems"].includes(name)) return 1;

  if (
    name === "image" ||
    name.toLowerCase().includes("url") ||
    name.endsWith("Id") ||
    ["baseUrl", "canonicalUrl", "profileUrl"].includes(name)
  ) {
    return fixtureUrl;
  }

  return "Test value";
}

function createSchemaFixture(schemaId: JsonLdSchemaId): JsonLdValues {
  const definition = getJsonLdSchemaDefinition(schemaId);
  return Object.fromEntries(
    definition.placeholders.map((placeholder) => [
      placeholder,
      fixtureForPlaceholder(placeholder, schemaId),
    ]),
  ) as JsonLdValues;
}

describe("JSON-LD registry", () => {
  it("has no duplicate routes, unknown schema references, or placeholder declaration errors", () => {
    expect(validateJsonLdRegistry()).toEqual([]);
  });

  it.each(schemaIds)("generates valid JSON objects for the %s schema template", (schemaId) => {
    const generated = generateJsonLd(schemaId, createSchemaFixture(schemaId));
    expect(generated["@context"]).toBe("https://schema.org");

    const definition = getJsonLdSchemaDefinition(schemaId);
    if (definition.expectedType === "@graph") {
      expect(Array.isArray(generated["@graph"])).toBe(true);
      expect((generated["@graph"] as Array<Record<string, unknown>>).length).toBeGreaterThan(0);
      expect(
        (generated["@graph"] as Array<Record<string, unknown>>).every(
          (node) => typeof node["@type"] === "string",
        ),
      ).toBe(true);
    } else {
      expect(generated["@type"]).toBe(definition.expectedType);
    }

    expect(() => JSON.parse(JSON.stringify(generated))).not.toThrow();
  });

  it("resolves localized static and dynamic route patterns from the manifest", () => {
    expect(getJsonLdRouteConfig("/fa")?.pattern).toBe("/");
    expect(getJsonLdRouteConfig("/en/news/categories/general/example-article")?.pattern).toBe(
      "/news/categories/[category]/[slug]",
    );
    expect(getJsonLdRouteConfig("/fa/versions/1.2.3")?.pattern).toBe(
      "/versions/[[...versions]]",
    );
    expect(getJsonLdRouteConfig("/about")).toBeUndefined();
    expect(getJsonLdRouteConfig("/not-a-locale/news")).toBeUndefined();
  });

  it.each(routeManifest.routes.filter((route) => route.indexable))(
    "renders the central JSON-LD component on the $pattern route without inline schema scripts",
    (route) => {
      const pagePath = join(process.cwd(), "src/app/[lang]", route.page);
      const pageSource = readFileSync(pagePath, "utf8");

      expect(pageSource).toContain("<JsonLdScript");
      expect(pageSource).not.toContain('type="application/ld+json"');
    },
  );

  it("keeps the admin routes non-indexable and without schema output", () => {
    for (const pathname of ["/fa/admin", "/fa/news/admin"]) {
      expect(getJsonLdRouteConfig(pathname)).toMatchObject({
        indexable: false,
        schemaIds: [],
      });
    }
  });

  it.each([
    "src/components/features/ArticleCategoriesContent.tsx",
    "src/components/features/NewsCategoriesContent.tsx",
    "src/components/list/EducationCategoryAllContent.tsx",
    "src/components/list/EducationListContent.tsx",
    "src/components/features/levels/LevelsContent.tsx",
    "src/app/[lang]/levels/citizen/[levelName]/layout.tsx",
  ])("keeps shared schema component %s on the central registry", (relativePath) => {
    const source = readFileSync(join(process.cwd(), relativePath), "utf8");
    expect(source).toContain("<JsonLdScript");
    expect(source).not.toContain('type="application/ld+json"');
  });

  it.each(routeManifest.routes.filter((route) => !route.indexable))(
    "keeps the $pattern route free of JSON-LD output",
    (route) => {
      expect(route.schemaIds).toEqual([]);
      const pagePath = join(process.cwd(), "src/app/[lang]", route.page);
      const pageSource = readFileSync(pagePath, "utf8");

      expect(pageSource).not.toContain("<JsonLdScript");
      expect(pageSource).not.toContain('type="application/ld+json"');
    },
  );

  it("requires ISO 8601 date values for Article and NewsArticle date fields", () => {
    for (const schemaId of ["article", "article-news"] as const) {
      const definition = getJsonLdSchemaDefinition(schemaId);
      expect(definition.fieldTypes.datePublished).toBe("iso-datetime");
      expect(definition.fieldTypes.dateModified).toBe("iso-datetime");
    }

    expect(() =>
      generateJsonLd("article", {
        headline: "Invalid date fixture",
        canonicalUrl: fixtureUrl,
        datePublished: "2026-01-15",
      }),
    ).toThrow(/datePublished/);
  });


  it("requires Google SoftwareApplication offer price and a rating or review", () => {
    expect(() =>
      generateJsonLd("software-application", {
        name: "Test app",
        canonicalUrl: fixtureUrl,
        offers: { "@type": "Offer", price: 0 },
      }),
    ).toThrow(/aggregateRating or review/);

    expect(() =>
      generateJsonLd("software-application", {
        name: "Test app",
        canonicalUrl: fixtureUrl,
        offers: { "@type": "Offer" },
        aggregateRating: {
          "@type": "AggregateRating",
          ratingValue: 4.5,
          ratingCount: 100,
        },
      }),
    ).toThrow(/offers.price/);
  });

  it("uses Google ProfilePage markup with a Person mainEntity for citizen profiles", () => {
    const route = getJsonLdRouteConfig("/fa/citizens/hm-2000001");
    expect(route?.schemaIds).toContain("profile-page");
    expect(route?.schemaIds).not.toContain("citizen-person");

    const profile = generateJsonLd("profile-page", createSchemaFixture("profile-page"));
    expect(profile.mainEntity).toMatchObject({ "@type": "Person", name: "Test person" });

    expect(() =>
      generateJsonLd("profile-page", {
        name: "Invalid profile",
        canonicalUrl: fixtureUrl,
        mainEntity: { "@type": "Thing", name: "Not a person or organization" },
      }),
    ).toThrow(/mainEntity/);
  });

  it("uses CollectionPage rather than LocalBusiness for the citizen directory", () => {
    const route = getJsonLdRouteConfig("/fa/citizens");
    expect(route?.schemaIds).toContain("collection-page");
    expect(route?.schemaIds).not.toContain("local-business");
  });

  it("does not emit incomplete SoftwareApplication rich-result markup for version pages", () => {
    const route = getJsonLdRouteConfig("/fa/versions");
    expect(route?.schemaIds).not.toContain("software-application");
    expect(route?.schemaIds).toContain("webpage");
  });

  it("uses LocalBusiness instead of the deprecated ProfessionalService type", () => {
    expect(getJsonLdSchemaDefinition("local-business").expectedType).toBe(
      "LocalBusiness",
    );
  });

  it("validates the nested ListItem structure required by Google breadcrumbs", () => {
    expect(() =>
      generateJsonLd("breadcrumb", {
        items: [
          { "@type": "ListItem", position: 1, name: "Home", item: fixtureUrl },
          { "@type": "ListItem", name: "Missing position", item: fixtureUrl },
        ],
      }),
    ).toThrow(/itemListElement|position/);
  });

  it("requires at least two Google breadcrumb items and a destination for non-final items", () => {
    expect(() =>
      generateJsonLd("breadcrumb", {
        items: [{ "@type": "ListItem", position: 1, name: "Only item" }],
      }),
    ).toThrow(/at least two/);

    expect(() =>
      generateJsonLd("breadcrumb", {
        items: [
          { "@type": "ListItem", position: 1, name: "Home" },
          { "@type": "ListItem", position: 2, name: "Current page" },
        ],
      }),
    ).toThrow(/itemListElement/);
  });

  it("keeps the Google-required VideoObject fields mandatory and uses creator semantics", () => {
    expect(getJsonLdSchemaDefinition("video-object").requiredFields).toEqual(
      expect.arrayContaining(["name", "thumbnailUrl", "uploadDate"]),
    );
    const video = generateJsonLd("video-object", createSchemaFixture("video-object"));
    expect(video.creator).toBeDefined();
    expect(video.publisher).toBeUndefined();
  });

  it("uses the RealEstateListing type for the real-estate listing template", () => {
    expect(getJsonLdSchemaDefinition("real-estate-listing").expectedType).toBe(
      "RealEstateListing",
    );
  });

  it("validates the optional VideoObject creator when present", () => {
    const validVideo = generateJsonLd("video-object", createSchemaFixture("video-object"));
    expect(validVideo.creator).toMatchObject({ "@type": "Organization", name: "Test entity" });

    expect(() =>
      generateJsonLd("video-object", {
        name: "Test video",
        description: "Video description",
        thumbnailUrl: fixtureUrl,
        uploadDate: fixtureDate,
        creator: { "@type": "Thing", name: "Invalid creator type" },
      }),
    ).toThrow(/creator/);
  });

  it("keeps ItemList numberOfItems consistent with its entries", () => {
    expect(() =>
      generateJsonLd("item-list", {
        name: "Test list",
        canonicalUrl: fixtureUrl,
        numberOfItems: 2,
        items: [{
          "@type": "ListItem",
          position: 1,
          name: "One",
          item: fixtureUrl,
        }],
      }),
    ).toThrow(/numberOfItems/);
  });

  it("requires accepted answers for Schema.org FAQPage questions", () => {
    expect(() =>
      generateJsonLd("faq-page", {
        name: "Test FAQ",
        canonicalUrl: fixtureUrl,
        questions: [{ "@type": "Question", name: "Unanswered question" }],
      }),
    ).toThrow(/acceptedAnswer/);
  });

  it("validates BreadcrumbList nodes nested inside @graph schemas", () => {
    const valid = generateJsonLd(
      "citizen-workspace-page",
      createSchemaFixture("citizen-workspace-page"),
    );
    const invalid = {
      ...valid,
      "@graph": (valid["@graph"] as Array<Record<string, unknown>>).map((node) =>
        node["@type"] === "BreadcrumbList"
          ? {
              ...node,
              itemListElement: [{
                "@type": "ListItem",
                position: 1,
                name: "Only one breadcrumb",
                item: fixtureUrl,
              }],
            }
          : node,
      ),
    };

    expect(() => validateJsonLdData("citizen-workspace-page", invalid)).toThrow(/at least two/);
  });

  it("uses a supported Schema.org type in the whitepaper graph", () => {
    const whitepaper = generateJsonLd("whitepaper-page", createSchemaFixture("whitepaper-page"));
    const graph = whitepaper["@graph"] as Array<Record<string, unknown>>;
    expect(graph.some((node) => node["@type"] === "Cryptocurrency")).toBe(false);
    expect(graph.some((node) => node["@type"] === "Thing")).toBe(true);
    expect(graph.find((node) => node["@type"] === "Thing")).not.toHaveProperty("issuer");
  });

  it("requires an international phone number and ISO country code for LocalBusiness", () => {
    const validBusiness = generateJsonLd("local-business", createSchemaFixture("local-business"));
    expect(validBusiness.telephone).toMatch(/^\+[1-9]\d{6,14}$/);
    expect(
      (validBusiness.address as Record<string, unknown>).addressCountry,
    ).toMatch(/^[A-Z]{2}$/);
  });

  it("requires a complete PostalAddress for LocalBusiness", () => {
    expect(() =>
      generateJsonLd("local-business", {
        name: "Test business",
        canonicalUrl: fixtureUrl,
        address: { "@type": "PostalAddress", addressCountry: "DE" },
      }),
    ).toThrow(/PostalAddress|address\.streetAddress/);
  });

  it("validates already-rendered JSON-LD payloads with the same registry rules", () => {
    const validArticle = generateJsonLd("article", createSchemaFixture("article"));
    expect(validateJsonLdData("article", validArticle)).toEqual(validArticle);

    expect(() =>
      validateJsonLdData("article", {
        ...validArticle,
        datePublished: "2026-01-15",
      }),
    ).toThrow(/datePublished/);
  });

  it("uses valid ContactPage and Place properties", () => {
    const contact = generateJsonLd("contact-page", {
      name: "Contact MetaRang",
      canonicalUrl: "https://metarang.com/fa/contact",
      description: "Contact page",
      contentLocation: {
        "@type": "Place",
        name: "Metaverse Rang",
        hasMap: "https://maps.app.goo.gl/63ayLgtcRGZEBhmf7",
        telephone: "+982833647125",
      },
      organization: {
        "@type": "Organization",
        name: "Metaverse Rang",
      },
    });

    expect(contact).not.toHaveProperty("telephone");
    expect(contact.contentLocation).toMatchObject({
      "@type": "Place",
      hasMap: "https://maps.app.goo.gl/63ayLgtcRGZEBhmf7",
    });
    expect(contact.contentLocation).not.toHaveProperty("map");
    expect(contact.contentLocation).not.toHaveProperty("maps");
  });

  it("renders JSON-LD in server HTML and preserves parseable JSON", () => {
    const html = renderToStaticMarkup(
      createElement(JsonLdScript, {
        schemaId: "website",
        values: {
          name: "MetaRang",
          canonicalUrl: "https://metarang.com/fa",
          lang: "fa-IR",
          entityId: "https://metarang.com/#website",
          publisherId: "https://metarang.com/#organization",
        },
      }),
    );

    const match = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    expect(match?.[1]).toBeTruthy();
    expect(JSON.parse(match![1])).toMatchObject({
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "MetaRang",
      url: "https://metarang.com/fa",
    });
  });

  it("escapes script-breaking characters without changing JSON semantics", () => {
    const serialized = serializeJsonLd({
      "@context": "https://schema.org",
      "@type": "Thing",
      name: "</script><script>alert(1)</script> & test",
    });

    expect(serialized).not.toContain("</script>");
    expect(JSON.parse(serialized).name).toBe("</script><script>alert(1)</script> & test");
  });

  it("rejects malformed required URLs and missing required properties", () => {
    expect(() =>
      generateJsonLd("webpage", {
        name: "Test page",
        canonicalUrl: "javascript:alert(1)",
        lang: "en",
        websiteUrl: fixtureUrl,
      }),
    ).toThrow(/url/);

    expect(() =>
      generateJsonLd("webpage", {
        canonicalUrl: fixtureUrl,
        lang: "en",
        websiteUrl: fixtureUrl,
      }),
    ).toThrow(/name/);
  });
});
