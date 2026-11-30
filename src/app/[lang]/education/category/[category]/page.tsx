import dynamic from "next/dynamic";
// import { Suspense } from "react";
import NotFoundPage from "@/components/error/NotFoundPage";

const BreadCrumb = dynamic(() => import("@/components/shared/BreadCrumb"),);

const CategoryPageSection = dynamic(
  () => import("@/components/templates/PageTemplate/CategoryPageSection"),

);


import {
  getTranslation,
  getMainFile,
  getLangArray,
  getEducationSingleCategory,
} from "@/components/utils/actions";

import { findByUniqueId } from "@/components/utils/findByUniqueId";
import CustomErrorPage from "@/components/error/CustomErrorPage";
import CleanAutoRetryParam from "@/components/system/CleanAutoRetryParam";
import JsonLdScript from "@/schemas/json-ld/JsonLdScript";
// ✅ تابع ساخت متن کوتاه سمت سرور
async function makeLessCharacter(_desc: any, limit: number = 155) {
  return _desc ? _desc.slice(0, limit) : "";
}
interface EducationCategoryProps {
  params: Promise<{
    category: string;
    lang: string;
  }>;
}
export default async function EducationCategory({ params }: EducationCategoryProps) {
  const resolvedParams = await params;
  const { lang } = resolvedParams;
  try {
    const [langData, langArray] = await Promise.all([
      getTranslation(lang),
      getLangArray(),
    ]);

    const mainData = await getMainFile(langData);

    let CategoryData: any;
    try {
      CategoryData = await getEducationSingleCategory(resolvedParams.category);
    } catch (error: any) {
      if (error.message?.startsWith("404")) {
        return (
          <NotFoundPage
            lang={lang}
            params={resolvedParams}
            langData={langData}
            langArray={langArray}
            mainData={mainData}
          />
        );
      }
      throw error;
    }

    if (!CategoryData) {
      return (
        <NotFoundPage
          lang={lang}
          params={resolvedParams}
          langData={langData}
          langArray={langArray}
          mainData={mainData}
        />
      );
    }

    const categoryPageUrl = `https://metarang.com/${lang}/education/category/${encodeURIComponent(resolvedParams.category)}`;
    const categoryDescription = (CategoryData.description || "").trim().slice(0, 200);
    const categoryName = `${findByUniqueId(mainData, 455) || ""} ${CategoryData.name || resolvedParams.category}`.trim();
    const categoryItems = (Array.isArray(CategoryData.subcategories) ? CategoryData.subcategories : [])
      .filter((item: any) => typeof item?.slug === "string" && item.slug.trim())
      .map((item: any, index: number) => ({
        "@type": "ListItem",
        position: index + 1,
        url: `https://metarang.com/${lang}/education/category/${encodeURIComponent(resolvedParams.category)}/${encodeURIComponent(item.slug)}`,
        name: lang.toLowerCase() === "fa" ? item.name : item.slug,
      }));
    const categoryPageSchemaValues = {
      name: categoryName,
      canonicalUrl: categoryPageUrl,
      description: categoryDescription,
      lang: lang === "fa" ? "fa-IR" : "en-US",
    };
    const categoryItemListValues = {
      name: categoryName,
      canonicalUrl: categoryPageUrl,
      numberOfItems: categoryItems.length,
      items: categoryItems,
    };

    return (
      <>
        <JsonLdScript schemaId="collection-page" values={categoryPageSchemaValues} />
        {categoryItems.length > 0 ? (
          <JsonLdScript schemaId="item-list" values={categoryItemListValues} />
        ) : null}
        <CleanAutoRetryParam />
        <div className="flex  w-full bg-bg-primary  bg-opacity20" dir={langData.direction}>
          <section className="w-full overflow-y-auto relative l mt-[60px] lg:mt-0 lg:pt-0  xl:px-8 lg:px-8 md:px-5 sm:px-5 xs:px-1">
            <div className="ps-4 lg:ps-5">
              <BreadCrumb params={resolvedParams} />
            </div>
            <CategoryPageSection params={resolvedParams} CategoryData={CategoryData} mainData={mainData} />
          </section>
        </div>
      </>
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

    console.error("❌ Error in EductionPage:", serializedError);

    return <CustomErrorPage error={serializedError} />;
  }
}

export async function generateMetadata({ params }: EducationCategoryProps) {
  const resolvedParams = await params;
  const { lang } = resolvedParams;
  try {
    const langData = await getTranslation(lang);
    const mainData = await getMainFile(langData);
    const CategoryData = await getEducationSingleCategory(resolvedParams.category);

    const canonicalUrl = `https://metarang.com/${lang}/education/category/${encodeURIComponent(resolvedParams.category)}`;

    return {
      title: findByUniqueId(mainData, 455) + " " + CategoryData.name + " | " + findByUniqueId(mainData, 148) ,
      description: await makeLessCharacter(CategoryData.description),
      alternates: { canonical: canonicalUrl },
      openGraph: {
        type: "website",
        title: findByUniqueId(mainData, 455) + " " + CategoryData.name,
        description: await makeLessCharacter(CategoryData.description),
        locale: lang == "fa" ? "fa_IR" : "en_US",
        url: canonicalUrl,
        images: [
          {
            url: CategoryData.image,
            width: 800,
            height: 400,
          },
        ],
      },
    };
  } catch {
    return {
      title: "خطایی رخ داده است صفحه یافت نشد",
      description: "دسته بندی یافت نشد",
    };
  }
}
