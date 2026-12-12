import { getLangArray } from "@/components/utils/actions";

const SITE_ORIGIN = "https://metarang.com";
const LOCALE_PATTERN = /^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/;

export type LocalizedPathMap = Record<string, string>;

export interface LocalizedAlternatesOptions {
  /** Explicit route equivalence allow-list. Never infer dynamic slug translations. */
  localizedPaths?: LocalizedPathMap;
}

export function normalizeLocaleCode(value: string): string {
  return value.trim().replace(/_/g, "-").toLowerCase();
}

function normalizePathname(pathname: string): string | null {
  const value = pathname.trim();
  if (!value.startsWith("/") || value.startsWith("//") || /[?#]/.test(value)) return null;
  const segments = value.split("/").filter(Boolean);
  if (segments.some((segment) => segment === "." || segment === "..")) return null;
  return segments.length ? `/${segments.map((segment) => encodeURIComponent(decodeURIComponent(segment))).join("/")}` : "/";
}

function absoluteLocaleUrl(locale: string, pathname: string): string {
  const suffix = pathname === "/" ? "" : pathname;
  return new URL(`/${encodeURIComponent(locale)}${suffix}`, SITE_ORIGIN).toString();
}

/** Pure helper. Emits only explicitly mapped locale equivalents that are active. */
export function buildLocalizedAlternates(
  currentLocale: string,
  currentPathname: string,
  activeLocales: readonly string[],
  options: LocalizedAlternatesOptions = {},
): { canonical: string; languages: Record<string, string> } {
  const locale = currentLocale.trim();
  if (!LOCALE_PATTERN.test(locale)) throw new TypeError(`Invalid locale code: ${currentLocale}`);
  const currentPath = normalizePathname(currentPathname);
  if (!currentPath) throw new TypeError(`Invalid localized pathname: ${currentPathname}`);

  const activeByNormalized = new Map<string, string>();
  for (const candidate of activeLocales) {
    if (typeof candidate !== "string" || !LOCALE_PATTERN.test(candidate.trim())) continue;
    const code = candidate.trim();
    const normalized = normalizeLocaleCode(code);
    if (!activeByNormalized.has(normalized)) activeByNormalized.set(normalized, code);
  }

  const languages: Record<string, string> = {};
  const paths = options.localizedPaths ?? {};
  for (const [mappedLocale, mappedPath] of Object.entries(paths)) {
    if (!LOCALE_PATTERN.test(mappedLocale) || !activeByNormalized.has(normalizeLocaleCode(mappedLocale))) continue;
    const normalizedPath = normalizePathname(mappedPath);
    if (!normalizedPath) continue;
    const activeCode = activeByNormalized.get(normalizeLocaleCode(mappedLocale))!;
    languages[activeCode] = absoluteLocaleUrl(activeCode, normalizedPath);
  }

  const activeCurrent = activeByNormalized.get(normalizeLocaleCode(locale));
  if (activeCurrent && !languages[activeCurrent]) {
    languages[activeCurrent] = absoluteLocaleUrl(activeCurrent, currentPath);
  }

  const faCode = activeByNormalized.get("fa");
  if (faCode && languages[faCode]) languages["x-default"] = languages[faCode];

  return { canonical: absoluteLocaleUrl(locale, currentPath), languages };
}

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
