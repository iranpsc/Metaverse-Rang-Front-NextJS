import dynamic from "next/dynamic";
import { findByUniqueId } from "@/components/utils/findByUniqueId";
import NotFoundPage from "@/components/error/NotFoundPage";
import {
  getTranslation,
  getMainFile,
  getLangArray,
  getSubcategoryData,
} from "@/components/utils/actions";
import CustomErrorPage from "@/components/error/CustomErrorPage";
import CleanAutoRetryParam  from "@/components/system/CleanAutoRetryParam";
import JsonLdScript from "@/schemas/json-ld/JsonLdScript";
import { getBreadcrumbLabel, getOpenGraphLocale } from "@/schemas/json-ld/breadcrumb-labels";
function getAbsolutePublicUrl(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    const url = new URL(value.trim(), "https://metarang.com");
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : "";
  } catch { return ""; }
}

async function makeLessCharacter(_desc: unknown) {
  if (typeof _desc !== "string") return "";
  const text = _desc.replace(/<[^>]*>/g, " ").replace(/&nbsp;/gi, " ").replace(/\s+/g, " ").trim();
  return text.length > 155 ? text.slice(0, 152).trim() + "..." : text;
}


const BreadCrumb = dynamic(
  () => import("@/components/shared/BreadCrumb"),

);
const SubcategoryPageSection = dynamic(
  () => import("@/components/templates/PageTemplate/SubcategoryPageSection"),

);
interface EducationSubcategoryProps {
  params: Promise<{
    [x: string]: any; lang: string 
}>;
}
export default async function EducationSubcategory({ params }:EducationSubcategoryProps) {
       const resolvedParams = await params;
  const { lang } = resolvedParams;
  try {
    const [langData, langArray] = await Promise.all([
      getTranslation(lang),
      getLangArray(),
    ]);

    const mainData = await getMainFile(langData);

    let subCategoryData: any;
    try {
      subCategoryData = await getSubcategoryData(resolvedParams.category, resolvedParams.subcategory);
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

    if (!subCategoryData) {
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

    const subcategoryCanonicalUrl = `https://metarang.com/${lang}/education/category/${encodeURIComponent(resolvedParams.category)}/${encodeURIComponent(resolvedParams.subcategory)}`;
    const subcategoryDescription = typeof subCategoryData.description === "string"
      ? subCategoryData.description.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 155)
      : "";
    const subcategoryName = `${subCategoryData.name || ""} | ${findByUniqueId(mainData, 148) || "MetaRang"}`;
    const subcategoryVideos = (Array.isArray(subCategoryData.videos) ? subCategoryData.videos : [])
      .map((video: any, index: number) => {
        const title = typeof video?.title === "string" ? video.title.trim() : "";
        const thumbnailUrl = getAbsolutePublicUrl(video?.image_url);
        const uploadDate = typeof video?.upload_date === "string" && !Number.isNaN(Date.parse(video.upload_date))
          ? new Date(video.upload_date).toISOString()
          : "";
        const slug = typeof video?.slug === "string" ? video.slug.trim() : "";
        if (!title || !thumbnailUrl || !uploadDate || !slug) return null;
        return {
          "@type": "ListItem",
          position: index + 1,
          item: {
            "@type": "VideoObject",
            name: title,
            thumbnailUrl,
            uploadDate,
            url: `https://metarang.com/${lang}/education/category/${encodeURIComponent(resolvedParams.category)}/${encodeURIComponent(resolvedParams.subcategory)}/${encodeURIComponent(slug)}`,
            ...(typeof video?.creator?.name === "string" && video.creator.name.trim()
              ? {
                  creator: {
                    "@type": "Organization",
                    name: video.creator.name.trim(),
                    ...(typeof video?.creator?.code === "string" && video.creator.code.trim()
                      ? { alternateName: video.creator.code.trim() }
                      : {}),
                  },
                }
              : typeof video?.creator?.code === "string" && video.creator.code.trim()
                ? { creator: { "@type": "Organization", alternateName: video.creator.code.trim() } }
                : {}),
          },
        };
      })
      .filter((item: any) => item !== null);
    const subcategoryPageSchemaValues = {
      name: subcategoryName,
      canonicalUrl: subcategoryCanonicalUrl,
      description: subcategoryDescription,
      lang: lang === "fa" ? "fa-IR" : "en-US",
    };
    const subcategoryItemListValues = {
      name: subcategoryName,
      canonicalUrl: subcategoryCanonicalUrl,
      numberOfItems: subcategoryVideos.length,
      items: subcategoryVideos,
    };

    return (
      <>
        <JsonLdScript schemaId="breadcrumb" values={{ items: [
          { "@type": "ListItem", position: 1, name: getBreadcrumbLabel(lang, "home"), item: "https://metarang.com/" + lang },
          { "@type": "ListItem", position: 2, name: getBreadcrumbLabel(lang, "education"), item: "https://metarang.com/" + lang + "/education" },
          { "@type": "ListItem", position: 3, name: decodeURIComponent(resolvedParams.category), item: "https://metarang.com/" + lang + "/education/category/" + encodeURIComponent(resolvedParams.category) },
          { "@type": "ListItem", position: 4, name: subCategoryData.name, item: subcategoryCanonicalUrl },
        ] }} />
        <JsonLdScript schemaId="collection-page" values={subcategoryPageSchemaValues} />
        {subcategoryVideos.length > 0 ? (
          <JsonLdScript schemaId="item-list" values={subcategoryItemListValues} />
        ) : null}
        <main className="flex  w-full" dir={langData.direction}>
          <CleanAutoRetryParam />
          <section className="w-full  mt-[60px] lg:mt-0 lg:pt-0 bg-bg-primary  bg-opacity20 xl:px-8 lg:px-8 md:px-5 sm:px-5 xs:px-1">
            <div className="ps-4 lg:ps-5">
              <BreadCrumb params={resolvedParams} />
            </div>

            <SubcategoryPageSection
              subCategoryData={subCategoryData}
              params={resolvedParams}
              mainData={mainData}
            />

          </section>
        </main>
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

export async function generateMetadata({ params }:EducationSubcategoryProps) {
       const resolvedParams = await params;
  const { lang } = resolvedParams;
  try {
    const langData = await getTranslation(lang);
    const mainData = await getMainFile(langData);
    const subCategoryData = await getSubcategoryData(resolvedParams.category, resolvedParams.subcategory);

    const canonicalUrl = `https://metarang.com/${lang}/education/category/${encodeURIComponent(resolvedParams.category)}/${encodeURIComponent(resolvedParams.subcategory)}`;
    const metaDescription = (await makeLessCharacter(subCategoryData.description)) ||
      (lang === "fa"
        ? `آموزش‌ها و اطلاعات مربوط به ${subCategoryData.name} در متاورس رنگ.`
        : `Guides and information about ${subCategoryData.name} on MetaRang.`);

    return {
      title: (findByUniqueId(mainData, 455) + " " + subCategoryData.name + " | " + findByUniqueId(mainData, 148)).slice(0, 70),
      description: metaDescription,
      alternates: { canonical: canonicalUrl },
      openGraph: {
        type: "website",
        title: findByUniqueId(mainData, 455) + " " + subCategoryData.name,
        description: metaDescription,
        locale: getOpenGraphLocale(lang),
        url: canonicalUrl,
        images: subCategoryData.image ? [{ url: subCategoryData.image, width: 800, height: 400, alt: subCategoryData.name }] : [],
      },
      twitter: {
        card: "summary_large_image",
        title: findByUniqueId(mainData, 455) + " " + subCategoryData.name,
        description: metaDescription,
        images: subCategoryData.image ? [subCategoryData.image] : [],
      },
    };
  } catch (error) {
    console.error("[Education subcategory metadata] Failed:", error);
    return {
      title: lang === "fa" ? decodeURIComponent(resolvedParams.subcategory) + " | آموزش متاورس رنگ" : decodeURIComponent(resolvedParams.subcategory) + " | MetaRang Education",
      description: lang === "fa" ? "اطلاعات و آموزش‌های این زیر‌دسته در متاورس رنگ." : "Educational content and resources in this MetaRang subcategory.",
      alternates: { canonical: "https://metarang.com/" + lang + "/education/category/" + encodeURIComponent(resolvedParams.category) + "/" + encodeURIComponent(resolvedParams.subcategory) },
      robots: { index: false, follow: false },
    };
  }
}
