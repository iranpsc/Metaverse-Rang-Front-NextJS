import { describe, expect, it } from "vitest";
import { getNewsArticlePath, getNewsCategoryPath } from "./newsUrl";

describe("news URL builders", () => {
  it("builds article paths from the actual category and article slugs", () => {
    expect(getNewsArticlePath("fa", "technology", "news_10018")).toBe(
      "/fa/news/categories/technology/news_10018",
    );
  });

  it("supports encoded and Unicode route segments without changing the route shape", () => {
    expect(getNewsArticlePath("zh", "دسته-خبر", "خبر-۱۰۰۱۸")).toBe(
      "/zh/news/categories/%D8%AF%D8%B3%D8%AA%D9%87-%D8%AE%D8%A8%D8%B1/%D8%AE%D8%A8%D8%B1-%DB%B1%DB%B0%DB%B0%DB%B1%DB%B8",
    );
  });

  it("rejects missing category or article slugs instead of guessing a route", () => {
    expect(getNewsArticlePath("fa", null, "news_10018")).toBeNull();
    expect(getNewsArticlePath("fa", "technology", "")).toBeNull();
    expect(getNewsCategoryPath("fa", undefined)).toBeNull();
  });

  it("rejects path traversal and separators", () => {
    expect(getNewsArticlePath("fa", "../news", "news_10018")).toBeNull();
    expect(getNewsArticlePath("fa", "technology", "news/10018")).toBeNull();
    expect(getNewsArticlePath("fa", "%2F", "news_10018")).toBeNull();
  });

  it("rejects malformed language prefixes", () => {
    expect(getNewsArticlePath("undefined", "technology", "news_10018")).toBeNull();
    expect(getNewsCategoryPath("en-US", "technology")).toBeNull();
  });
});
