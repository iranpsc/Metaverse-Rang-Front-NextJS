// src/app/[lang]/news/categories/page.tsx

import { Suspense } from "react";
import BreadCrumb from "@/components/shared/BreadCrumb";
import NewsCategoriesContent from "@/components/features/NewsCategoriesContent";
import ArticleCategoriesListSkeleton from "@/components/skeleton/ArticleCategoriesListSkeleton";
import { getTranslation, getMainFile } from "@/components/utils/actions";
import { findByUniqueId } from "@/components/utils/findByUniqueId";
import CustomErrorPage from "@/components/error/CustomErrorPage";
import CleanAutoRetryParam from "@/components/system/CleanAutoRetryParam";
import JsonLdScript from "@/schemas/json-ld/JsonLdScript";

interface NewsCategoriesPageProps {
  params: Promise<{ lang: string }>;
}

export async function generateMetadata({
  params,
}: NewsCategoriesPageProps) {
  const resolvedParams = await params;
  const { lang } = resolvedParams;

  try {
    const baseUrl = "https://metarang.com";
    const fullPageUrl = `${baseUrl}/${lang}/news/categories`;

    const langData = await getTranslation(lang);
    const mainData = await getMainFile(langData);

    const title =
      `${findByUniqueId(mainData, 1516)} | ${findByUniqueId(mainData, 148)}`;

    const description = findByUniqueId(mainData, 1592) ||
      (lang === "fa"
        ? "دسته‌بندی اخبار متاورس رنگ درباره فناوری، متاورس، بلاک‌چین و هوش مصنوعی."
        : "Browse MetaRang news categories covering technology, the metaverse, blockchain, and artificial intelligence.");

    return {
      title,
      description,

      alternates: {
        canonical: fullPageUrl,
      },

      openGraph: {
        title,
        description,
        url: fullPageUrl,
        siteName: "MetaRang",
        images:
          "https://metarang.com/_next/image?url=%2Flogo.png&w=128&q=75",
        locale: lang === "fa" ? "fa_IR" : "en_US",
        type: "website",
      },

      twitter: {
        card: "summary_large_image",
        title,
        description,
        images:
          "https://metarang.com/_next/image?url=%2Flogo.png&w=128&q=75",
      },
    };
  } catch (error) {
    console.error("❌ News categories metadata error:", error);
    return {
      title: lang === "fa" ? "دسته‌بندی اخبار | متاورس رنگ" : "News Categories | MetaRang",
      description: lang === "fa" ? "مرور دسته‌بندی‌ها و موضوعات اخبار متاورس رنگ." : "Browse news categories and topics published by MetaRang.",
      alternates: { canonical: `https://metarang.com/${lang}/news/categories` },
      robots: { index: false, follow: false },
    };
  }
}

export const revalidate = 0;

export default async function NewsCategoriesPage({
  params,
}: NewsCategoriesPageProps) {
  const resolvedParams = await params;
  const { lang } = resolvedParams;

  try {
    const langData = await getTranslation(lang);
    const mainData = await getMainFile(langData);

    const baseUrl = "https://metarang.com";
    const pageUrl = `${baseUrl}/${lang}/news/categories`;

    const pageTitle =
      `${findByUniqueId(mainData, 1516)} | ${findByUniqueId(mainData, 148)}`;

    const pageDescription =
      findByUniqueId(mainData, 1592) ||
      "دسته‌بندی اخبار متاورس رنگ، فناوری، متاورس، بلاک‌چین و هوش مصنوعی.";



    return (
      <section className="w-full bg-bg-primary px-5 3xl:px-10">
        <CleanAutoRetryParam />
        <JsonLdScript schemaId="breadcrumb" values={{ items: [
          { "@type": "ListItem", position: 1, name: ({ fa: "صفحه نخست", en: "Home", ar: "الرئيسية", ru: "Главная", zh: "首页" }[lang] || "Home"), item: `https://metarang.com/${lang}` },
          { "@type": "ListItem", position: 2, name: ({ fa: "اخبار", en: "News", ar: "الأخبار", ru: "Новости", zh: "新闻" }[lang] || "News"), item: `https://metarang.com/${lang}/news` },
          { "@type": "ListItem", position: 3, name: ({ fa: "دسته‌بندی اخبار", en: "News categories", ar: "تصنيفات الأخبار", ru: "Категории новостей", zh: "新闻分类" }[lang] || "News categories"), item: pageUrl },
        ] }} />
        <JsonLdScript schemaId="collection-page" values={{
          name: pageTitle,
          canonicalUrl: pageUrl,
          description: pageDescription,
          lang: ({ fa: "fa-IR", en: "en-US", ar: "ar", ru: "ru", zh: "zh-CN" }[lang] || lang),
        }} />


        <div className="mb-6 mt-[60px] lg:mt-0">
          <BreadCrumb params={resolvedParams} />
        </div>

        <div className="text-center mt-5">
          <h1 className="font-rokh font-bold text-[30px] dark:text-white">
            {pageTitle}
          </h1>

          <p className="text-matn-2 dark:text-matn-2 text-lg mt-2">
            {pageDescription}
          </p>
        </div>

        <Suspense fallback={<ArticleCategoriesListSkeleton />}>
          <NewsCategoriesContent
            lang={lang}
            mainData={mainData}
            params={resolvedParams}
          />
        </Suspense>
      </section>
    );
  } catch (error) {
    const serializedError = {
      message:
        error instanceof Error ? error.message : "Unknown error",
      stack:
        error instanceof Error ? error.stack : null,
      name:
        error instanceof Error ? error.name : "Error",
    };

    console.error(
      "❌ Error in NewsCategoriesPage:",
      serializedError
    );

    return <CustomErrorPage error={serializedError} />;
  }
}
