"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Like, Dislike, View } from "@/components/svgs/SvgEducation";
import { Tooltip as ReactTooltip } from "react-tooltip";
import { formatNumber } from "@/components/utils/formatNumber";
import { getNewsArticlePath, getNewsCategoryPath } from "@/components/utils/newsUrl";

interface ArticleCardProps {
  item: any;
  params: { lang: string };
  theme?: "light" | "dark";
  activeLoadingId?: any;
  setActiveLoadingId?: any;
}

export default function ArticleCard({ item, params, theme, activeLoadingId, setActiveLoadingId }: ArticleCardProps) {
  const titleRef = useRef<HTMLParagraphElement>(null);
  const [isTruncated, setIsTruncated] = useState(false);
  const [imgLoading, setImgLoading] = useState(true);

  const checkTruncation = () => {
    const el = titleRef.current;
    if (el) setIsTruncated(el.scrollWidth > el.clientWidth);
  };

  useEffect(() => {
    checkTruncation();
    const observer = new ResizeObserver(() => checkTruncation());
    if (titleRef.current) observer.observe(titleRef.current);
    return () => observer.disconnect();
  }, [item.title]);

  // Client components are also pre-rendered on the server. Keep HTML
  // stripping environment-independent so SSR never accesses `document`.
  const stripHTML = (html: string) => {
    const entities: Record<string, string> = {
      "&nbsp;": " ",
      "&#160;": " ",
      "&amp;": "&",
      "&lt;": "<",
      "&gt;": ">",
      "&quot;": '"',
      "&#39;": "'",
      "&apos;": "'",
    };

    return String(html ?? "")
      .replace(/<script\b[^>]*>[\s\S]*?<\/script(?:\s+[^>]*)?>/gi, " ")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, " ")
      .replace(/<[^>]*>/g, " ")
      // Decode entities in one pass so nested entities are never decoded twice.
      .replace(/&(?:nbsp|#160|amp|lt|gt|quot|#39|apos);/gi, (entity) => entities[entity.toLowerCase()] ?? entity)
      .replace(/\s+/g, " ")
      .trim();
  };
  const isLoading = activeLoadingId === item.id;
  const articleHref = getNewsArticlePath(params.lang, item.categorySlug, item.slug);
  const categoryHref = getNewsCategoryPath(params.lang, item.categorySlug);

  // Do not render a card with a URL guessed from incomplete API data.
  if (!articleHref || !categoryHref) return null;

  return (
    <div className={`w-full min-h-[240px] shadow-md hover:shadow-xl dark:hover:shadow-dark rounded-[10px] overflow-hidden bg-white dark:bg-gray-1 flex flex-col justify-start gap-6 items-center ${isLoading ? "rotating-border-card" : ""}`}>
      {isLoading && (
        <div className="absolute inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/20 " />
        </div>
      )}
      {/* تصویر مقاله */}
      <Link href={articleHref} onClickCapture={() => setActiveLoadingId?.(item.id)} className="group w-full h-[260px] overflow-hidden px-4 pt-4 z-1">
        <div className="relative h-full w-full">
          {imgLoading && (
            <div className="absolute inset-0 h-full w-full bg-dark-gray dark:bg-matn-2 animate-pulse rounded-[10px] z-20" />
          )}
          <Image
            src={item.image || "/rafiki-dark.png"}
            alt={item.title}
            width={400}
            height={260}
            unoptimized={true}
            priority
            quality={70}
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 473px"
            className="w-full h-full object-cover rounded-[10px]"
            onLoadingComplete={() => setImgLoading(false)}
          />

        </div>
      </Link>

      {/* دسته‌بندی */}
      <div className="w-[95%] flex flex-row justify-start items-center gap-1 mt-[-10px] pe-16 z-1">
        <Link
          href={categoryHref}
          className="text-start text-matn-2  font-medium font-azarMehr text-[13px] 3xl:text-[16px] text-nowrap"
        >
          {item.category}
        </Link>
        {item.subCategory && (
          <>
            <span className="font-azarMehr text-matn-2 ">/</span>
            <span
              className="text-start text-matn-2 whitespace-nowrap font-medium font-azarMehr text-[13px] 3xl:text-[16px] truncate"
              data-tooltip-id={item.subCategory}
            >
              {item.subCategory.length > 30
                ? item.subCategory.slice(0, 25) + "..."
                : item.subCategory}
            </span>
            <ReactTooltip
              id={item.subCategory}
              content={item.subCategory}
              place="bottom"
              style={{
                backgroundColor: theme === "dark" ? "#000" : "#e9eef8",
                color: theme === "dark" ? "#fff" : "#000",
                fontSize: "16px",
                fontWeight: "bold",
                opacity: 1,
                zIndex: 99999,
              }}
            />
          </>
        )}
      </div>

      {/* عنوان مقاله */}
      <Link
        href={articleHref}
        className="w-[95%] mt-[-24px] z-1"
      >
        <p
          ref={titleRef}
          className={`dark:text-white text-black text-start w-full font-azarMehr truncate cursor-pointer font-bold mt-[8px] text-[18px] 3xl:text-[22px] ${isTruncated
            ? "hover:overflow-visible hover:animate-rtlMarquee"
            : ""
            }`}
        >
          {item.title}
        </p>
      </Link>

      {/* توضیح کوتاه */}
      <Link
        href={articleHref}
        className="w-[95%] mt-[-20px] text-matn-2 dark:text-matn-2 z-1"
      >
        <p className="text-[12px] 3xl:text-[16px] line-clamp-2 wrap-break-word overflow-hidden">
          {stripHTML(item.excerpt || item.description)}
        </p>
      </Link>

      {/* نویسنده و آمار */}
      <div className="w-[95%] pb-2 flex flex-row justify-between items-center z-1">
        {item.author?.citizenId ? (
          <Link href={`/${params.lang}/citizens/${encodeURIComponent(item.author.citizenId)}`} aria-label="Author profile">
          <div className="flex flex-row justify-start items-center gap-2">
            <Image
              src={item.author.avatar || "https://s3.metarang.com/metarang/logo/metarang-logo-512.png"}
              alt={item.author.name}
              width={45}
              height={45}
              loading="lazy"
              className="w-[45px] h-[45px] rounded-full object-cover"
            />
            <span className="text-blueLink text-[14px] 3xl:text-[18px] font-medium uppercase">
              {item.author.citizenId}
            </span>
          </div>
          </Link>
        ) : item.author ? (
          <div className="flex flex-row justify-start items-center gap-2">
            <Image
              src={item.author.avatar || "https://s3.metarang.com/metarang/logo/metarang-logo-512.png"}
              alt={item.author.name}
              width={45}
              height={45}
              loading="lazy"
              className="w-[45px] h-[45px] rounded-full object-cover"
            />
            <span className="text-blueLink text-[14px] 3xl:text-[18px] font-medium uppercase">
              {item.author.citizenId}
            </span>
          </div>
        ) : null}

        <div className="flex flex-row justify-start items-center gap-3 md:gap-5">
          <div className="flex items-center gap-[5px]">
            <span className="font-azarMehr text-matn-2  text-[13px] 3xl:text-[18px]">
              {formatNumber(item.stats.likes)}
            </span>
            <Like className="stroke-matn-2  stroke-2 w-[18px] h-[18px]" />
          </div>

          <hr className="h-[28px] border-l-0 border-y-0 border-solid border-[#D9D9D9] dark:border-[#434343]" />

          <div className="flex items-center gap-[5px]">
            <span className="font-azarMehr text-matn-2  text-[13px] 3xl:text-[18px]">
              {formatNumber(item.stats.dislikes)}
            </span>
            <Dislike className="stroke-matn-2  stroke-2" />
          </div>

          <hr className="h-[28px] border-l-0 border-y-0 border-solid border-[#D9D9D9] dark:border-[#434343]" />

          <div className="flex items-center gap-[5px]">
            <span className="font-azarMehr text-matn-2  text-[13px] 3xl:text-[18px]">
              {formatNumber(item.stats.views)}
            </span>
            <View className="stroke-matn-2  stroke-2" />
          </div>
        </div>
      </div>
    </div>
  );
}
