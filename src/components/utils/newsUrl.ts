/**
 * Build news URLs only from canonical route data.
 * Never infer category slugs from display labels or substitute a default slug.
 */

function encodeRouteSegment(value: unknown): string | null {
  if (typeof value !== "string" || value.length === 0 || value !== value.trim()) {
    return null;
  }

  let decoded = value;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return null;
  }

  if (
    !decoded ||
    decoded !== decoded.trim() ||
    decoded === "." ||
    decoded === ".." ||
    /[\/\\?#]/u.test(decoded) || /[\u0000-\u001f\u007f]/u.test(decoded)
  ) {
    return null;
  }

  return encodeURIComponent(decoded);
}

function encodeLanguage(lang: unknown): string | null {
  if (typeof lang !== "string" || !/^[a-z]{2}$/u.test(lang)) {
    return null;
  }
  return lang;
}

export function getNewsCategoryPath(
  lang: string,
  categorySlug: string | null | undefined,
): string | null {
  const safeLang = encodeLanguage(lang);
  const safeCategory = encodeRouteSegment(categorySlug);
  if (!safeLang || !safeCategory) return null;

  return `/${safeLang}/news/categories/${safeCategory}`;
}

export function getNewsArticlePath(
  lang: string,
  categorySlug: string | null | undefined,
  newsSlug: string | null | undefined,
): string | null {
  const categoryPath = getNewsCategoryPath(lang, categorySlug);
  const safeNewsSlug = encodeRouteSegment(newsSlug);
  if (!categoryPath || !safeNewsSlug) return null;

  return `${categoryPath}/${safeNewsSlug}`;
}
