import { describe, expect, it } from "vitest";
import { buildLocalizedAlternates, normalizeLocaleCode } from "./localized-metadata";

describe("localized metadata", () => {
  it("uses explicit active locale paths and creates a self alternate", () => {
    const result = buildLocalizedAlternates("fa", "/about", ["fa", "en", "ar"], {
      localizedPaths: { fa: "/about", en: "/about" },
    });
    expect(result.canonical).toBe("https://metarang.com/fa/about");
    expect(result.languages).toEqual({
      fa: "https://metarang.com/fa/about",
      en: "https://metarang.com/en/about",
      "x-default": "https://metarang.com/fa/about",
    });
  });

  it("maps a generic configured locale to one active regional locale", () => {
    const result = buildLocalizedAlternates("fa-IR", "/about", ["fa-IR", "en-US"], {
      localizedPaths: { fa: "/about", en: "/about" },
    });
    expect(result.languages).toEqual({
      "fa-IR": "https://metarang.com/fa-IR/about",
      "en-US": "https://metarang.com/en-US/about",
      "x-default": "https://metarang.com/fa-IR/about",
    });
  });

  it("does not invent alternate paths for unmapped locales or dynamic slugs", () => {
    const result = buildLocalizedAlternates("fa", "/news/categories/خبر-۱", ["fa", "en", "ar"]);
    expect(result.languages).toEqual({
      fa: "https://metarang.com/fa/news/categories/%D8%AE%D8%A8%D8%B1-%DB%B1",
      "x-default": "https://metarang.com/fa/news/categories/%D8%AE%D8%A8%D8%B1-%DB%B1",
    });
  });

  it("filters inactive locales and normalizes duplicate locale codes", () => {
    const result = buildLocalizedAlternates("fa", "/contact", ["fa", "FA", "en", "ar"], {
      localizedPaths: { fa: "/contact", en: "/contact", de: "/contact" },
    });
    expect(result.languages).toEqual({
      fa: "https://metarang.com/fa/contact",
      en: "https://metarang.com/en/contact",
      "x-default": "https://metarang.com/fa/contact",
    });
    expect(normalizeLocaleCode("fa_IR")).toBe("fa-ir");
  });

  it("rejects unsafe pathnames and invalid locales", () => {
    expect(() => buildLocalizedAlternates("fa", "//evil.example/x", ["fa"])).toThrow();
    expect(() => buildLocalizedAlternates("fa", "/../admin", ["fa"])).toThrow();
    expect(() => buildLocalizedAlternates("fa", "/bad%ZZ", ["fa"])).toThrow();
    expect(() => buildLocalizedAlternates("bad locale", "/", ["fa"])).toThrow();
  });

  it("does not emit x-default without an active Persian mapping", () => {
    const result = buildLocalizedAlternates("en", "/", ["en", "de"], {
      localizedPaths: { en: "/", de: "/" },
    });
    expect(result.languages).toEqual({
      en: "https://metarang.com/en",
      de: "https://metarang.com/de",
    });
  });
});
