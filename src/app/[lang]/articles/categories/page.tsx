// src/app/[lang]/articles/categories/page.tsx
import { Suspense } from "react";
import BreadCrumb from "@/components/shared/BreadCrumb";
import ArticleCategoriesContent from "@/components/features/ArticleCategoriesContent";
import ArticleCategoriesListSkeleton from "@/components/skeleton/ArticleCategoriesListSkeleton";
import { getTranslation, getMainFile } from "@/components/utils/actions";
import { findByUniqueId } from "@/components/utils/findByUniqueId";
import CustomErrorPage from "@/components/error/CustomErrorPage";
import CleanAutoRetryParam from "@/components/system/CleanAutoRetryParam";
import JsonLdScript from "@/schemas/json-ld/JsonLdScript";
import { getBreadcrumbLabel, getOpenGraphLocale, getSchemaLanguage } from "@/schemas/json-ld/breadcrumb-labels";

interface CategoriesPageProps {
  params: Promise<{ lang: string }>;
}

export async function generateMetadata({ params }: CategoriesPageProps) {
  const resolvedParams = await params;
  const { lang } = resolvedParams;
  try {
    const baseUrl = "https://metarang.com";
    const langPrefix = lang ? `/${lang}` : "";
    const fullPageUrl = `${baseUrl}${langPrefix}/articles/categories`;
    const langData = await getTranslation(lang);
    const mainData = await getMainFile(langData);
    const title = `${findByUniqueId(mainData, 1516)} | ${findByUniqueId(mainData, 148)}`.slice(0, 70);
    const description = (findByUniqueId(mainData, 1592) ||
      (lang === "fa"
        ? "دسته‌بندی مقالات متاورس رنگ درباره فناوری متاورس، هوش مصنوعی، بلاک‌چین و دنیای دیجیتال."
        : "Browse MetaRang articles about the metaverse, artificial intelligence, blockchain, and digital technology.")).slice(0, 155);

    return {
      title,
      description,
      alternates: { canonical: fullPageUrl },
      openGraph: {
        title,
        description,
        url: fullPageUrl,
        siteName: "MetaRang",
        images: "https://metarang.com/_next/image?url=%2Flogo.png&w=128&q=75",
        locale: getOpenGraphLocale(lang),
        type: "website",
      },
      twitter: {
        card: "summary_large_image",
        title,
        description,
        images: "https://metarang.com/_next/image?url=%2Flogo.png&w=128&q=75",
      },
    };
  } catch (error) {
    console.error("❌ Articles categories metadata error:", error);
    return {
      title: lang === "fa" ? "دسته‌بندی مقالات | متاورس رنگ" : "Article Categories | MetaRang",
      description: lang === "fa" ? "مرور دسته‌بندی‌ها و موضوعات مقالات متاورس رنگ." : "Browse article categories and topics published by MetaRang.",
      alternates: { canonical: `https://metarang.com/${lang}/articles/categories` },
      robots: { index: false, follow: false },
    };
  }
}

export const revalidate = 0;

export default async function CategoriesPage({ params }: CategoriesPageProps) {
  const resolvedParams = await params;
  const { lang } = resolvedParams;
  try {
    // ❌ قبلاً یه Promise.all روی فقط یک پرامیس بود (بی‌فایده).
    // ❌ فچ Supabase (کندترین بخش صفحه) هم بالا بود و کل صفحه رو بلاک
    // می‌کرد. الان رفته داخل ArticleCategoriesContent زیر <Suspense>.
    const langData = await getTranslation(lang);
    const mainData = await getMainFile(langData);
    const pageDescription = findByUniqueId(mainData, 1592) ||
      (lang === "fa"
        ? "دسته‌بندی مقالات متاورس رنگ درباره فناوری متاورس، هوش مصنوعی، بلاک‌چین و دنیای دیجیتال."
        : "Browse MetaRang articles about the metaverse, artificial intelligence, blockchain, and digital technology.");

    return (
      <section className="w-full  bg-bg-primary  px-5 3xl:px-10 ">
        <CleanAutoRetryParam />
        <JsonLdScript schemaId="breadcrumb" values={{ items: [
          { "@type": "ListItem", position: 1, name: getBreadcrumbLabel(lang, "home"), item: `https://metarang.com/${lang}` },
          { "@type": "ListItem", position: 2, name: getBreadcrumbLabel(lang, "articles"), item: `https://metarang.com/${lang}/articles` },
          { "@type": "ListItem", position: 3, name: getBreadcrumbLabel(lang, "articleCategories"), item: `https://metarang.com/${lang}/articles/categories` },
        ] }} />
        <JsonLdScript schemaId="collection-page" values={{
          name: findByUniqueId(mainData, 1516),
          canonicalUrl: `https://metarang.com/${lang}/articles/categories`,
          description: pageDescription,
          lang: getSchemaLanguage(lang),
        }} />
        <div className="mb-6 mt-[60px] lg:mt-0">
          <BreadCrumb params={resolvedParams} />
        </div>

        <div className="text-center mt-5">
          <h1 className="font-rokh font-bold text-[30px] dark:text-white">{findByUniqueId(mainData, 1516)} </h1>
          <p className="text-matn-2 dark:text-matn-2 text-lg mt-2">
            {pageDescription}
          </p>
        </div>

        <Suspense fallback={<ArticleCategoriesListSkeleton />}>
          <ArticleCategoriesContent lang={lang} mainData={mainData} params={resolvedParams} />
        </Suspense>
      </section>
    );
  }
  catch (error) {
    const serializedError = {
      message:
        error instanceof Error ? error.message : "Unknown error",
      stack:
        error instanceof Error ? error.stack : null,
      name:
        error instanceof Error ? error.name : "Error",
    };

    console.error("❌ Error in ArticlesCategoriesPage:", serializedError);

    return <CustomErrorPage error={serializedError} />;
  }
}
