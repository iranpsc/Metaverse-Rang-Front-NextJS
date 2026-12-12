import { getLangArray } from "@/components/utils/actions";

const SITE_ORIGIN = "https://metarang.com";
const LANGUAGE_CODE_PATTERN = /^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/;

export type LocalizedPathMap = Record<string, string>;

export interface LocalizedAlternatesOptions {
  /**
   * Set only for routes whose pathname is identical in every active locale.
   * Dynamic slugs must provide localizedPaths instead.
   */
  samePathForActiveLocales?: boolean;
  /** Explicit, verified route path for each locale. */
  localizedPaths?: LocalizedPathMap;
}

/** Normalize locale tags for comparisons without discarding regional subtags. */
export function normalizeLocaleCode(value: string): string {
  return value.trim().replace(/_/g, "-").toLowerCase();
}

function normalizePathname(pathname: string): string | null {
  const value = pathname.trim();
  if (!value.startsWith("/") || value.startsWith("//") || /[?#]/.test(value)) {
    return null;
  }

  const segments = value.split("/").filter(Boolean);
  if (segments.some((segment) => segment === "." || segment === "..")) {
    return null;
  }

  return segments.length === 0 ? "/" : `/${segments.map(encodeURIComponent).join("/")}`;
}

function toAbsoluteUrl(pathname: string): string {
  return new URL(pathname === "/" ? "/" : pathname, SITE_ORIGIN).toString();
}

/**
 * Pure builder used by tests and metadata generation. Only active locales
 * with an explicitly known equivalent path are emitted; no URL is guessed
 * for dynamic route segments.
 */
export function buildLocalizedAlternates(
  currentLocale: string,
  currentPathname: string,
  activeLocales: readonly string[],
  options: LocalizedAlternatesOptions = {},
): { canonical: string; languages: Record<string, string> } {
  const currentCode = currentLocale.trim();
  if (!LANGUAGE_CODE_PATTERN.test(currentCode)) {
    throw new TypeError(`Invalid locale code: ${currentLocale}`);
  }

  const normalizedCurrentPath = normalizePathname(currentPathname);
  if (!normalizedCurrentPath) {
    throw new TypeError(`Invalid localized pathname: ${currentPathname}`);
  }

  const explicitPaths = options.localizedPaths ?? {};
  const languages: Record<string, string> = {};
  const seen = new Set<string>();

  for (const rawCode of activeLocales) {
    if (typeof rawCode !== "string" || !LANGUAGE_CODE_PATTERN.test(rawCode.trim())) continue;
    const code = rawCode.trim();
    const normalizedCode = normalizeLocaleCode(code);
    if (seen.has(normalizedCode)) continue;

    const candidatePath =
      explicitPaths[code] ??
      (options.samePathForActiveLocales ? normalizedCurrentPath : null);

    if (typeof candidatePath !== "string") continue;
    const normalizedCandidatePath = normalizePathname(candidatePath);
    if (!normalizedCandidatePath) continue;

    seen.add(normalizedCode);
    languages[code] = toAbsoluteUrl(`/${encodeURIComponent(code)}${normalizedCandidatePath === "/" ? "" : normalizedCandidatePath}`);
  }

  // Never publish alternates for a locale not confirmed active.
  if (!Object.keys(languages).some((code) => normalizeLocaleCode(code) === normalizeLocaleCode(currentCode))) {
    languages[currentCode] = toAbsoluteUrl(`/${encodeURIComponent(currentCode)}${normalizedCurrentPath === "/" ? "" : normalizedCurrentPath}`);
  }

  if (Object.keys(languages).some((code) => normalizeLocaleCode(code) === "fa")) {
    languages["x-default"] = languages[
      Object.keys(languages).find((code) => normalizeLocaleCode(code) === "fa")!
    ];
  }

  const canonicalPath = `/${encodeURIComponent(currentCode)}${normalizedCurrentPath === "/" ? "" : normalizedCurrentPath}`;
  return { canonical: toAbsoluteUrl(canonicalPath), languages };
}

/** Resolve active locales at request time and build canonical/alternate URLs. */
export async function getLocalizedAlternates(
  currentLocale: string,
  pathname: string,
  options: LocalizedAlternatesOptions = {},
) {
  const activeLanguages = await getLangArray();
  const activeLocales = activeLanguages
    .map((language) => language?.code)
    .filter((code): code is string => typeof code === "string");

  return buildLocalizedAlternates(currentLocale, pathname, activeLocales, options);
}
