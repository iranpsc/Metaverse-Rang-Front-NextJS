/**
 * Google Search structured-data feature policy for MetaRang's JSON-LD registry.
 *
 * This is a versioned project policy, not Google's validator implementation.
 * Keep it aligned with Google's Search Gallery and re-check it when Google
 * changes supported structured-data features.
 */
export const GOOGLE_STRUCTURED_DATA_GALLERY_URL =
  "https://developers.google.com/search/docs/appearance/structured-data/search-gallery";
export const GOOGLE_RICH_RESULTS_TEST_URL =
  "https://search.google.com/test/rich-results";
export const SCHEMA_ORG_VALIDATOR_URL = "https://validator.schema.org/";
export const GOOGLE_STRUCTURED_DATA_POLICY_REVIEWED_AT = "2026-12-01";

export const GOOGLE_RICH_RESULT_FEATURES = [
  {
    id: "article",
    label: "Article",
    schemaTypes: ["Article", "NewsArticle", "BlogPosting"],
    schemaIds: ["article", "article-news"],
    documentationUrl: "https://developers.google.com/search/docs/appearance/structured-data/article",
  },
  {
    id: "breadcrumb",
    label: "Breadcrumb",
    schemaTypes: ["BreadcrumbList"],
    schemaIds: ["breadcrumb", "citizen-workspace-page", "whitepaper-page"],
    documentationUrl: "https://developers.google.com/search/docs/appearance/structured-data/breadcrumb",
  },
  {
    id: "event",
    label: "Event",
    schemaTypes: ["Event"],
    schemaIds: ["event"],
    documentationUrl: "https://developers.google.com/search/docs/appearance/structured-data/event",
  },
  {
    id: "local-business",
    label: "Local business",
    schemaTypes: ["LocalBusiness"],
    schemaIds: ["local-business"],
    documentationUrl: "https://developers.google.com/search/docs/appearance/structured-data/local-business",
  },
  {
    id: "organization",
    label: "Organization",
    schemaTypes: ["Organization"],
    schemaIds: ["organization", "whitepaper-page"],
    documentationUrl: "https://developers.google.com/search/docs/appearance/structured-data/organization",
  },
  {
    id: "profile-page",
    label: "Profile page",
    schemaTypes: ["ProfilePage"],
    schemaIds: ["profile-page"],
    documentationUrl: "https://developers.google.com/search/docs/appearance/structured-data/profile-page",
  },
  {
    id: "software-app",
    label: "Software app",
    schemaTypes: ["SoftwareApplication"],
    schemaIds: ["software-application"],
    documentationUrl: "https://developers.google.com/search/docs/appearance/structured-data/software-app",
  },
  {
    id: "video",
    label: "Video",
    schemaTypes: ["VideoObject"],
    schemaIds: ["video-object"],
    documentationUrl: "https://developers.google.com/search/docs/appearance/structured-data/video",
  },
] as const;

export type GoogleRichResultFeatureId =
  (typeof GOOGLE_RICH_RESULT_FEATURES)[number]["id"];

export const GOOGLE_RETIRED_RICH_RESULT_TYPES = [
  {
    schemaType: "FAQPage",
    effectiveDate: "2026-05-07",
    reason:
      "Google stopped showing FAQ rich results in Search from May 7, 2026. FAQPage remains a Schema.org type, but it is not a current Google rich-result feature.",
    documentationUrl: "https://developers.google.com/search/updates",
  },
] as const;

/**
 * Return all Schema.org types present in a JSON-LD payload, including nested
 * entities and @graph nodes. Full Schema.org IRIs are normalized to local names.
 */
export function getJsonLdSchemaTypes(payload: unknown): string[] {
  const found = new Set<string>();
  const visited = new WeakSet<object>();

  const visit = (value: unknown): void => {
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }

    if (!value || typeof value !== "object") return;
    if (visited.has(value)) return;
    visited.add(value);

    const record = value as Record<string, unknown>;
    const rawType = record["@type"];
    const types = Array.isArray(rawType) ? rawType : [rawType];

    for (const type of types) {
      if (typeof type !== "string" || !type.trim()) continue;
      const normalized = type
        .trim()
        .replace(/^https?:\/\/schema\.org\//i, "")
        .replace(/^schema:/i, "");
      if (normalized) found.add(normalized);
    }

    Object.entries(record).forEach(([key, nested]) => {
      if (key !== "@context" && key !== "@type") visit(nested);
    });
  };

  visit(payload);
  return [...found].sort();
}

/**
 * Identify Google Search feature types in a parsed JSON-LD payload.
 * This only classifies known Google-supported types; it does not replace
 * the official Rich Results Test or guarantee eligibility/appearance.
 */
export function getGoogleRichResultFeatures(payload: unknown) {
  const detectedTypes = new Set(getJsonLdSchemaTypes(payload));

  return GOOGLE_RICH_RESULT_FEATURES.filter((feature) =>
    feature.schemaTypes.some((schemaType) => detectedTypes.has(schemaType)),
  );
}
