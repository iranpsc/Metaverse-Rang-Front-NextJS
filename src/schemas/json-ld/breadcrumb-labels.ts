export type BreadcrumbLabelKey =
  | "home"
  | "articles"
  | "news"
  | "education"
  | "newsCategories"
  | "articleCategories";

const labels: Record<string, Record<BreadcrumbLabelKey, string>> = {
  fa: {
    home: "صفحه نخست",
    articles: "مقالات",
    news: "اخبار",
    education: "آموزش‌ها",
    newsCategories: "دسته‌بندی اخبار",
    articleCategories: "دسته‌بندی مقالات",
  },
  en: {
    home: "Home",
    articles: "Articles",
    news: "News",
    education: "Education",
    newsCategories: "News categories",
    articleCategories: "Article categories",
  },
  ar: {
    home: "الرئيسية",
    articles: "المقالات",
    news: "الأخبار",
    education: "التعليم",
    newsCategories: "تصنيفات الأخبار",
    articleCategories: "تصنيفات المقالات",
  },
  ru: {
    home: "Главная",
    articles: "Статьи",
    news: "Новости",
    education: "Обучение",
    newsCategories: "Категории новостей",
    articleCategories: "Категории статей",
  },
  zh: {
    home: "首页",
    articles: "文章",
    news: "新闻",
    education: "教育",
    newsCategories: "新闻分类",
    articleCategories: "文章分类",
  },
};

const fallbackLabels = labels.en;

export function getBreadcrumbLabel(lang: string, key: BreadcrumbLabelKey): string {
  const language = lang.toLowerCase().split("-")[0];
  return labels[lang]?.[key] ?? labels[language]?.[key] ?? fallbackLabels[key];
}

const schemaLanguages: Record<string, string> = {
  fa: "fa-IR",
  en: "en-US",
  ar: "ar",
  ru: "ru",
  zh: "zh-CN",
};

export function getSchemaLanguage(lang: string): string {
  const language = lang.toLowerCase().split("-")[0];
  return schemaLanguages[lang] ?? schemaLanguages[language] ?? lang;
}

const openGraphLocales: Record<string, string> = {
  fa: "fa_IR",
  en: "en_US",
  ar: "ar_AR",
  ru: "ru_RU",
  zh: "zh_CN",
};

export function getOpenGraphLocale(lang: string): string {
  const language = lang.toLowerCase().split("-")[0];
  return openGraphLocales[lang] ?? openGraphLocales[language] ?? "en_US";
}
