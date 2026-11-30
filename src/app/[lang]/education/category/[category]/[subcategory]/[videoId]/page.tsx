// import dynamic from "next/dynamic";
// import { Suspense } from "react";
import { cache } from "react"; // اضافه کردن cache از React
import {
  getTranslation,
  getMainFile,
  getLangArray,
  getSubcategoryData,
  getSingleVideoData,
  getAllCategoryVideos,
  getVideoComments,
} from "@/components/utils/actions";

import VideoSection from "@/components/templates/PageTemplate/VideoSection";
import ListVideos from "@/components/features/video/listVideos/ListVideos";
import CustomErrorPage from "@/components/error/CustomErrorPage";
import CleanAutoRetryParam from "@/components/system/CleanAutoRetryParam";
import NotFoundPage from "@/components/error/NotFoundPage"; // فرض کردم صفحه 404 اینجاست
import { findByUniqueId } from "@/components/utils/findByUniqueId";
import JsonLdScript from "@/schemas/json-ld/JsonLdScript";

// Cache کردن getSingleVideoData برای جلوگیری از درخواست‌های تکراری در generateMetadata و صفحه اصلی
const getCachedSingleVideoData = cache(async (videoId: string) => {
  return await getSingleVideoData(videoId);
});
interface EducationVideoProps {
  params: Promise<{
    [x: string]: string; lang: string 
}>;
}
export default async function EducationVideo({ params }: EducationVideoProps) {
  const resolvedParams = await params;
  const { lang } = resolvedParams;
  try {
    const [langData, langArray] = await Promise.all([
      getTranslation(lang),
      getLangArray(),
    ]);

    const mainData = await getMainFile(langData);

    // استفاده از cached function برای DataVideo
    const DataVideo = await getCachedSingleVideoData(resolvedParams.videoId);
    const canonicalUrl = `https://metarang.com/${lang}/education/category/${encodeURIComponent(resolvedParams.category)}/${encodeURIComponent(resolvedParams.subcategory)}/${encodeURIComponent(resolvedParams.videoId)}`;

    // اگر ویدئو پیدا نشد، 404 نمایش بده
    if (!DataVideo) {
      return <NotFoundPage
        lang={lang}
        params={resolvedParams}
        langData={langData}
        langArray={langArray}
        mainData={mainData} />;
    }

    const newEducationsVideos = await getAllCategoryVideos();

    const dataCommentsVideo = await getVideoComments(String(DataVideo.id));

    const DataVideos = await getSubcategoryData(
      resolvedParams.category,
      resolvedParams.subcategory
    );

    function stripHtmlTags(value: unknown): string {
      if (typeof value !== "string") return "";
      return value.replace(/<[^>]*>/g, " ").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&")
        .replace(/\s+/g, " ").trim();
    }

    function toValidIsoDate(value: unknown): string | undefined {
      if (typeof value !== "string" || !value.trim()) return undefined;
      const parsed = new Date(value);
      if (Number.isNaN(parsed.getTime())) return undefined;
      return parsed.toISOString();
    }

    function isHttpUrl(value: unknown): value is string {
      if (typeof value !== "string") return false;
      try {
        const parsed = new URL(value);
        return (parsed.protocol === "https:" || parsed.protocol === "http:") && Boolean(parsed.hostname);
      } catch {
        return false;
      }
    }

    const videoDescription = stripHtmlTags(DataVideo.description).slice(0, 200);
    const videoThumbnail = isHttpUrl(DataVideo.image_url) ? DataVideo.image_url : undefined;
    const videoUploadDate = toValidIsoDate(DataVideo.upload_date);
    const videoTitle = typeof DataVideo.title === "string" ? DataVideo.title.trim() : "";
    const creatorName =
      typeof DataVideo.creator?.name === "string" && DataVideo.creator.name.trim()
        ? DataVideo.creator.name.trim()
        : typeof DataVideo.creator?.code === "string"
          ? DataVideo.creator.code.trim()
          : "";

    const interactionStatistics = [
      { "@type": "InteractionCounter", interactionType: "https://schema.org/LikeAction", userInteractionCount: Number(DataVideo.likes_count) },
      { "@type": "InteractionCounter", interactionType: "https://schema.org/DislikeAction", userInteractionCount: Number(DataVideo.dislikes_count) },
      { "@type": "InteractionCounter", interactionType: "https://schema.org/WatchAction", userInteractionCount: Number(DataVideo.views_count) },
    ].filter((item) => Number.isFinite(item.userInteractionCount) && item.userInteractionCount >= 0);

    const singleVideoSchemaValues = {
      name: videoTitle,
      description: videoDescription,
      thumbnailUrl: videoThumbnail,
      uploadDate: videoUploadDate,
      canonicalUrl,
      publisher: creatorName ? { "@type": "Organization", name: creatorName } : undefined,
      interactionStatistic: interactionStatistics.length > 0 ? interactionStatistics : undefined,
    };

    const relatedVideoItems = (Array.isArray(DataVideos?.videos) ? DataVideos.videos : [])
      .map((video: any, index: number) => {
        const title = typeof video?.title === "string" ? video.title.trim() : "";
        const thumbnailUrl = isHttpUrl(video?.image_url) ? video.image_url : undefined;
        const uploadDate = toValidIsoDate(video?.upload_date);
        const slug = typeof video?.slug === "string" ? video.slug.trim() : "";
        if (!title || !thumbnailUrl || !uploadDate || !slug) return undefined;
        const creator = typeof video?.creator?.name === "string" && video.creator.name.trim()
          ? video.creator.name.trim()
          : typeof video?.creator?.code === "string" ? video.creator.code.trim() : "";
        return {
          "@type": "ListItem",
          position: index + 1,
          item: {
            "@type": "VideoObject",
            name: title,
            thumbnailUrl,
            uploadDate,
            url: `https://metarang.com/${lang}/education/category/${encodeURIComponent(resolvedParams.category)}/${encodeURIComponent(resolvedParams.subcategory)}/${encodeURIComponent(slug)}`,
            ...(creator ? { publisher: { "@type": "Organization", name: creator } } : {}),
          },
        };
      })
      .filter((item: unknown) => item !== undefined);

    const relatedVideosSchemaValues = {
      name: "Related Videos",
      canonicalUrl,
      numberOfItems: relatedVideoItems.length,
      items: relatedVideoItems,
    };

    return (div.textContent || div.innerText || "").trim();
    }


    async function makeLessCharacter(_desc: any) {
      const clean = stripHtmlTags(_desc);
      return clean.slice(0, 200);
    }



    const singleVideoSchema = {
      "@context": "http://schema.org",
      "@type": "WebSite",
      name: `${DataVideo.title} | ${findByUniqueId(mainData, 148)}`,
      url: canonicalUrl,
      description: await makeLessCharacter(DataVideo.description),
      mainEntity: {
        "@type": "VideoObject",
        name: DataVideo.title,
        thumbnailUrl: DataVideo.image_url,
        url: canonicalUrl,
        uploadDate: DataVideo.upload_date || "",
        publisher: {
          "@type": "Organization",
          name: DataVideo.creator.name || DataVideo.creator.code,
        },
        interactionStatistic: [
          {
            "@type": "InteractionCounter",
            interactionType: "http://schema.org/LikeAction",
            userInteractionCount: DataVideo.likes_count,
          },
          {
            "@type": "InteractionCounter",
            interactionType: "http://schema.org/DislikeAction",
            userInteractionCount: DataVideo.dislikes_count,
          },
          {
            "@type": "InteractionCounter",
            interactionType: "http://schema.org/WatchAction",
            userInteractionCount: DataVideo.views_count,
          },
        ],
      },
    };

    const relatedVideosSchema = {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: "Related Videos",
      itemListElement: DataVideos.videos.map((video: any, index: number) => ({
        "@type": "VideoObject",
        position: index + 1,
        name: video.title,
        thumbnailUrl: video.image_url,
        url: `https://metarang.com/${lang}/education/category/${decodeURIComponent(
          resolvedParams.category
        )}/${resolvedParams.subcategory}/${video.slug}`,
        uploadDate: video.upload_date || "",
        publisher: {
          "@type": "Organization",
          name: video.creator.name || video.creator.code,
        },
        interactionStatistic: [
          {
            "@type": "InteractionCounter",
            interactionType: "http://schema.org/LikeAction",
            userInteractionCount: video.likes_count,
          },
          {
            "@type": "InteractionCounter",
            interactionType: "http://schema.org/DislikeAction",
            userInteractionCount: video.dislikes_count,
          },
          {
            "@type": "InteractionCounter",
            interactionType: "http://schema.org/WatchAction",
            userInteractionCount: video.views_count,
          },
        ],
      })),
    };

    return (
      <>
        {videoTitle && videoDescription && videoThumbnail && videoUploadDate ? (
          <JsonLdScript schemaId="video-object" values={singleVideoSchemaValues} />
        ) : null}
        {relatedVideoItems.length > 0 ? (
          <JsonLdScript schemaId="item-list" values={relatedVideosSchemaValues} />
        ) : null}
        <CleanAutoRetryParam />
        <div className="flex w-full" dir={langData.direction}>

          <section
            className={`w-full relative mt-[60px] lg:mt-0 lg:pt-0 bg-bg-primary xl:px-8 lg:px-8 md:px-5 sm:px-5 xs:px-1`}
          >
            <section
              className={`w-full relative overflow-y-auto overflow-x-clip flex flex-col justify-start items-center`}
            >
              <VideoSection
                mainData={mainData}
                params={resolvedParams}
                DataVideo={DataVideo}
                newEducationsVideos={newEducationsVideos}
                dataCommentsVideo={dataCommentsVideo}
              />
              <ListVideos DataVideos={DataVideos} params={resolvedParams} DataVideo={DataVideo} />
            </section>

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

    console.error("❌ Error in EductionCategoryPage:", serializedError);

    return <CustomErrorPage error={serializedError} />;
  }
}

// SEO
export async function generateMetadata({ params }:EducationVideoProps) {
       const resolvedParams = await params;
  const { lang } = resolvedParams;
    const [ langData] = await Promise.all([
    getTranslation(lang),
  ]);
  const mainData = await getMainFile(langData);
  try {
    // استفاده از cached function برای DataVideo
    const DataVideo = await getCachedSingleVideoData(resolvedParams.videoId);
    const canonicalUrl = `https://metarang.com/${lang}/education/category/${encodeURIComponent(resolvedParams.category)}/${encodeURIComponent(resolvedParams.subcategory)}/${encodeURIComponent(resolvedParams.videoId)}`;

    function stripHtmlTags(str: string): string {
      if (!str) return "";

      // SSR / Node
      if (typeof window === "undefined") {
        return str.replace(/<|>/g, "").trim();
      }

      // Browser
      const div = document.createElement("div");
      div.innerHTML = str;

      return (div.textContent || div.innerText || "").trim();
    }

    async function makeLessCharacter(_desc: any) {
      const clean = stripHtmlTags(_desc);
      return clean.slice(0, 155);
    }


    if (!DataVideo) {
      return {
        title: "ویدئو یافت نشد",
        robots: { index: false, follow: false },
        description: "ویدئو مورد نظر یافت نشد",
        openGraph: {
          type: "website",
          title: "ویدئو یافت نشد",
          description: "ویدئو مورد نظر یافت نشد",
          locale: lang.toLowerCase() === "fa" ? "fa_IR" : "en_US",
          url: canonicalUrl,
        },
      };
    }

    return {
      title: `${DataVideo.title} | ${findByUniqueId(mainData, 148)}`,
      description: await makeLessCharacter(DataVideo.description),
      alternates: { canonical: canonicalUrl },
      openGraph: {
        type: "website",
        title: DataVideo.title,
        description: await makeLessCharacter(DataVideo.description),
        locale: lang.toLowerCase() === "fa" ? "fa_IR" : "en_US",
        url: canonicalUrl,
        images: [
          {
            url: DataVideo.image_url,
            width: 400,
            height: 400,
          },
        ],
      },
    };
  } catch (error) {
    console.error("❌ Metadata error (LevelsPage):", error);

    return {
      title: "خطا",
      description: "مشکلی در بارگذاری صفحه رخ داده است",
    };
  }
}