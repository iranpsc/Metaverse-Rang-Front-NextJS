import { getLangArray } from "@/components/utils/actions";

const SITE_ORIGIN = "https://metarang.com";
const LOCALE_PATTERN = /^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/;

export type LocalizedPathMap = Record<string, string>;

export interface LocalizedAlternatesOptions {
  /** Explicit route equivalence allow-list. Dynamic slugs are never inferred. */
  localizedPaths?: LocalizedPathMap;
}

export function normalizeLocaleCode(value: string): string {
  return value.trim().replace(/_/g, "-").toLowerCase();
}

function normalizePathname(pathname: string): string | null {
  const value = pathname.trim();
  if (!value.startsWith("/") || value.startsWith("//") || /[?#]/.test(value)) return null;
  try {
    const segments = value.split("/").filter(Boolean);
    if (segments.some((segment) => segment === "." || segment === "..")) return null;
    return segments.length
      ? `/${segments.map((segment) => encodeURIComponent(decodeURIComponent(segment))).join("/")}`
      : "/";
  } catch {
    return null;
  }
}

function absoluteLocaleUrl(locale: string, pathname: string): string {
  const suffix = pathname === "/" ? "" : pathname;
  return new URL(`/${encodeURIComponent(locale)}${suffix}`, SITE_ORIGIN).toString();
}

/** Resolve exact locale first; allow generic "fa" to match a sole "fa-IR". */
function resolveActiveLocale(configured: string, active: Map<string, string>): string | undefined {
  const normalized = normalizeLocaleCode(configured);
  const exact = active.get(normalized);
  if (exact) return exact;
  if (configured.includes("-")) return undefined;
  const regional = [...active.entries()].filter(([code]) => code.startsWith(`${normalized}-`));
  return regional.length === 1 ? regional[0][1] : undefined;
}

/** Pure builder: emits only explicitly mapped locale equivalents that are active. */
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
  for (const [configuredLocale, mappedPath] of Object.entries(paths)) {
    if (!LOCALE_PATTERN.test(configuredLocale)) continue;
    const activeCode = resolveActiveLocale(configuredLocale, activeByNormalized);
    if (!activeCode) continue;
    const normalizedPath = normalizePathname(mappedPath);
    if (!normalizedPath) continue;
    languages[activeCode] = absoluteLocaleUrl(activeCode, normalizedPath);
  }

  const activeCurrent = resolveActiveLocale(locale, activeByNormalized);
  if (activeCurrent && !languages[activeCurrent]) {
    languages[activeCurrent] = absoluteLocaleUrl(activeCurrent, currentPath);
  }

  const faCode = resolveActiveLocale("fa", activeByNormalized);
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
    .map((language: { code?: string | null } | null | undefined) => language?.code)
    .filter((code: string | null | undefined): code is string => typeof code === "string");
  return buildLocalizedAlternates(currentLocale, pathname, activeLocales, options);
}
