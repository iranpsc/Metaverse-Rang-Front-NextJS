// src/components/PopularNews.tsx
"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "@/components/svgs";
import { Calender, Timer, View } from "@/components/svgs/SvgEducation";
import { findByUniqueId } from "@/components/utils/findByUniqueId";
import { formatNumber } from "@/components/utils/formatNumber";
import { getNewsArticlePath } from "@/components/utils/newsUrl";
import { supabase } from "@/utils/lib/supabaseClient";
import { loadNewsFallback } from "@/components/utils/loadNewsFallback";

interface News {
  id: string | number;
  title: string;
  slug: string;
  image?: string;
  date?: string;
  readingTime?: string;
  category?: string;
  categorySlug?: string;
  excerpt?: string;
  stats?: {
    views?: number | string | null;
  };
  [key: string]: any;
}

interface PopularNewsProps {
  params: { lang: string };
  mainData: any;
  theme?: "light" | "dark";
  initialNews?: News[] | null;
}

const PopularNews: React.FC<PopularNewsProps> = ({ params, mainData, theme = "light" , initialNews }) => {

const [mounted, setMounted] = useState(false);
const [newsData, setNewsData] = useState<News[]>([]);
const [loading, setLoading] = useState(true);

useEffect(() => {
  setMounted(true);

  let cancelled = false;

  const fetchPopularNews = async () => {
    try {
      const { data, error } = await supabase
        .from("news")
        .select("*");

      if (error) {
        throw error;
      }

      if (data && data.length > 0) {
        if (!cancelled) {
          setNewsData(
            data.map((item: any) => ({
              ...item,
              stats:
                typeof item.stats === "string"
                  ? JSON.parse(item.stats)
                  : item.stats,
            }))
          );
        }

        return;
      }

      // Supabase خالی بود
      console.warn(
        "⚠️ PopularNews: Supabase returned no news, using fallback"
      );

      if (!cancelled) {
        setNewsData(
          (await loadNewsFallback()).map((item: any) => ({
            ...item,
            stats:
              typeof item.stats === "string"
                ? JSON.parse(item.stats)
                : item.stats,
          }))
        );
      }
    } catch (error) {
      console.error(
        "❌ PopularNews: Supabase error, using fallback:",
        error
      );

      if (!cancelled) {
        setNewsData(
          (await loadNewsFallback()).map((item: any) => ({
            ...item,
            stats:
              typeof item.stats === "string"
                ? JSON.parse(item.stats)
                : item.stats,
          }))
        );
      }
    } finally {
      if (!cancelled) {
        setLoading(false);
      }
    }
  };

  fetchPopularNews();

  return () => {
    cancelled = true;
  };
}, []);
const [activeLoadingId, setActiveLoadingId] =
  useState<string | number | null>(null);

// استفاده از fallback اگر initialNews خالی بود
const effectiveNews = newsData;

const sortedPopular = useMemo(() => {
  if (!effectiveNews?.length) return [];

  return [...effectiveNews]
    .map((item) => ({
      ...item,
      stats: {
        ...item.stats,
        views: Number(item.stats?.views ?? 0),
      },
    }))
    .sort((a, b) => Number(b.stats.views) - Number(a.stats.views))
    .slice(0, 4);
}, [effectiveNews]);



  // ── Skeleton ها ────────────────────────────────────────────────
  const FeaturedSkeleton = () => (
    <div className="w-full lg:w-1/2 rounded-md overflow-hidden shadow-md bg-neutral-300 dark:bg-gray-1  animate-pulse">
      <div className="aspect-square bg-neutral-300 dark:bg-neutral-800 flex flex-col justify-end" >
        <div className="p-6 flex flex-col gap-4 items-center">
          <div className="h-8 w-32 bg-neutral-400 dark:bg-neutral-700 rounded-full" />
          <div className="h-7 w-4/5 bg-neutral-400 dark:bg-neutral-700 rounded-sm" />
          <div className="h-5 w-3/4 bg-neutral-400 dark:bg-neutral-700 rounded-sm" />
          <div className="h-4 w-1/2 bg-neutral-400 dark:bg-neutral-700 rounded-sm" />
        </div>
      </div>

    </div>
  );

  const SideNewsSkeleton = () => (
    <div className="flex flex-col gap-[28px] w-full lg:w-1/2">
      {[1, 2, 3].map((i) => (
        <div
          key={i}
          className="flex flex-col lg:flex-row gap-4 animate-pulse bg-neutral-300 dark:bg-gray-1  rounded-lg p-4"
        >
          <div className="w-full lg:w-[40%] h-[150px] bg-neutral-400 dark:bg-neutral-700 rounded-lg" />
          <div className="flex flex-col gap-4 w-full lg:w-[60%]">
            <div className="h-6 w-32 bg-neutral-400 dark:bg-neutral-700 rounded-full" />
            <div className="h-6 w-full bg-neutral-400 dark:bg-neutral-700 rounded-sm" />
            <div className="h-4 w-3/5 bg-neutral-400 dark:bg-neutral-700 rounded-sm" />
          </div>
        </div>
      ))}
    </div>
  );

const showSkeleton = !mounted || loading;

if (showSkeleton) {
  return (
    <section className="w-full max-w-7xl mx-auto px-4">
      <div className="flex flex-col lg:flex-row items-center gap-10">
        <FeaturedSkeleton />
        <SideNewsSkeleton />
      </div>
    </section>
  );
}


  if (sortedPopular.length === 0) {
    return (
      <div className="py-10 text-center text-matn-2-500 dark:text-matn-2-400">
        خبری با بازدید بالا برای نمایش وجود ندارد.
      </div>
    );
  }

  const validPopular = sortedPopular.filter((item) =>
    getNewsArticlePath(params.lang, item.categorySlug, item.slug),
  );
  if (validPopular.length === 0) {
    return <div className="py-10 text-center text-matn-2-500 dark:text-matn-2-400">خبر محبوبی با مسیر معتبر برای نمایش وجود ندارد.</div>;
  }
  const featured = validPopular[0];
  const featuredHref = getNewsArticlePath(params.lang, featured.categorySlug, featured.slug)!;
  const sideNews = validPopular.slice(1);

  return (
    <section className="w-full max-w-7xl mx-auto">
      {/* هدر */}
      <div className="flex items-center justify-between mb-4 px-4 md:px-0">
        <div className="flex flex-col gap-2">
          <h2 className="text-2xl md:text-3xl font-bold w-max dark:text-white border border-x-0 border-b-4 pe-7 border-t-0 pb-3 border-primary  border-solid">
            {findByUniqueId(mainData, 1624) || "محبوب‌ترین اخبار"}
          </h2>
        </div>

        <Link href={`/${params.lang}/news`} className="flex items-center gap-4">
          <p className="font-azarMehr text-[12px] md:text-[16px] lg:text-[18px] xl:text-[20px] dark:text-white">
            {findByUniqueId(mainData, 171) || "مشاهده همه"}
          </p>
          <ArrowRight
            className={`dark:stroke-white stroke-black rotate-180 w-[24px] h-full ${params.lang === "en" ? "ltr:rotate-0" : ""}`}
          />
        </Link>
      </div>

      <p className="text-[#A0A0AB] lg:text-lg mb-7 px-4 md:px-0">
        {findByUniqueId(mainData, 1625)}
      </p>

      {/* محتوای اصلی */}
      <div className="flex flex-col lg:flex-row w-full items-center gap-10 px-4 md:px-0">
        {/* خبر بزرگ */}
        {featured && (
          <div
            className={
              activeLoadingId === featured.id
                ? "rotating-border-card cursor-not-allowed p-1 w-full lg:w-1/2 dark:bg-matn-2-800 rounded-md overflow-hidden duration-300"
                : "p-1 w-full lg:w-1/2 dark:bg-matn-2-800 rounded-md overflow-hidden duration-300"
            }
          >
            <Link
              onClickCapture={() => setActiveLoadingId(featured.id)}
              href={featuredHref}
            >
              <div className="relative aspect-square overflow-hidden rounded-md">
                {featured.image ? (
                  <Image
                    src={featured.image}
                    alt={"popFeatured " + featured.title}
                    fill
                    className="object-cover rounded-md"
                    sizes="(max-width: 1024px) 100vw, 40vw"
                    quality={40}
                    loading="lazy"
                  />
                ) : (
                  <div className="w-full h-full bg-matn-2-200 flex items-center justify-center">
                    <span className="text-matn-2-400">بدون تصویر</span>
                  </div>
                )}

                <div className="absolute inset-0 bg-linear-to-t from-black/70 via-black/30 to-transparent" />

                <div className="absolute bottom-0 left-0 right-0 p-5 xl:p-[32px] text-white w-full flex flex-col gap-4 items-center">
                  {featured.category && (
                    <div className="border-2 border-solid border-dark-gray py-2 px-5 rounded-full w-max">
                      <span className="text-xs lg:text-base font-medium dark:text-[#F2F2F2]">
                        {featured.category}
                      </span>
                    </div>
                  )}
                  <p className="text-xl md:text-2xl font-rokh text-center font-bold line-clamp-2 leading-9">
                    {featured.title}
                  </p>
                  {featured.excerpt && (
                    <p className="text-sm md:text-base text-matn-2-200 line-clamp-2 text-center">
                      {featured.excerpt}
                    </p>
                  )}
                  <div className="flex w-full items-center justify-center gap-4 2xl:gap-10 text-sm pb-2">
                    <div className="flex gap-2 items-center">
                      <span>{formatNumber(Number(featured.stats?.views ?? 0))}</span>
                      <View className="stroke-dark-gray size-5" />
                    </div>
                    {featured.date && (
                      <>
                        <span>|</span>
                        <div className="flex gap-2 items-center">
                          <time dateTime={featured.date}>
                            {featured.date?.split("T")[0]}
                          </time>
                          <Calender className="stroke-dark-gray size-5" />
                        </div>
                      </>
                    )}
                    {featured.readingTime && (
                      <>
                        <span>|</span>
                        <div className="flex items-center gap-2">
                          <span>{featured.readingTime} دقیقه</span>
                          <Timer className="stroke-dark-gray size-5" />
                        </div>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </Link>
          </div>
        )}

        {/* سه خبر کوچک */}
        <div className="flex flex-col gap-[28px] w-full lg:w-1/2">
          {sideNews.map((item) => {
            const isLoading = activeLoadingId === item.id;
            const itemHref = getNewsArticlePath(params.lang, item.categorySlug, item.slug);
            if (!itemHref) return null;

            return (
              <Link
                key={String(item.id)}
                href={itemHref}
                onClickCapture={() => setActiveLoadingId(item.id)}
                className={`relative bg-white dark:bg-gray-1  lg:bg-bg-primary!  rounded-lg h-auto p-4 lg:p-1 ${isLoading ? "rotating-border-card cursor-not-allowed" : ""
                  }`}
              >
                <div className="flex lg:flex-row flex-col w-full  z-10">
                  <div className="relative w-full lg:w-[40%] h-[250px] lg:h-[176px] overflow-hidden z-10">
                    {item.image ? (
                      <Image
                        src={item.image}
                        alt={"popList" + item.title}
                        fill
                        loading="lazy"
                        unoptimized={true}
                        sizes="(max-width: 768px) 90vw, 15vw"
                        quality={50}
                        className="object-cover rounded-lg"
                      />
                    ) : (
                      <div className="w-full h-full bg-neutral-200 dark:bg-neutral-700 flex items-center justify-center text-xs text-matn-2-500">
                        بدون عکس
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col items-center lg:items-start gap-4 w-full lg:w-[60%] p-3 lg:ps-5 h-full bg-white lg:bg-gray-1 dark:bg-gray-1  lg:bg-bg-primary! z-10">
                    {item.category && (
                      <span className="border-2 border-solid border-dark-gray py-2 px-5 rounded-full w-max">
                        <span className="text-xs lg:text-base font-medium dark:text-[#F2F2F2]">
                          {item.category}
                        </span>
                      </span>
                    )}

                    <p className="font-bold text-sm text-center lg:text-start lg:text-lg line-clamp-2 dark:text-white">
                      {item.title}
                    </p>

                    <div className="text-sm text-matn-2-500 dark:text-[#969696] flex flex-wrap items-center gap-3 justify-center lg:justify-start">
                      {item.date && (
                        <div className="flex items-center gap-2">
                          <time dateTime={item.date}>
                            {item.date?.split("T")[0]}
                          </time>
                          <Calender className="stroke-dark-gray size-5" />
                        </div>
                      )}

                      {item.readingTime && (
                        <div className="flex items-center gap-2">
                          <span>{item.readingTime} دقیقه</span>
                          <Timer className="stroke-dark-gray size-5" />
                        </div>
                      )}

                      <div className="flex items-center gap-2">
                        <span>{formatNumber(Number(item.stats?.views ?? 0))}</span>
                        <View className="stroke-dark-gray size-5" />
                      </div>
                    </div>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>

  );
};

export default PopularNews;