import { Frame1, Frame2 } from "@/components/svgs";
import { getImageProps } from "next/image";
import React, { Suspense } from 'react';
import { Metadata } from 'next';
import CustomErrorPage from "@/components/error/CustomErrorPage";
import dynamic from "next/dynamic";

import TopCitizen from '@/components/templates/firstpage/Topcitizen';
import HeroVideo from "@/components/templates/firstpage/HeroVideo";
import TopTrainersFirstPage from "@/components/templates/firstpage/TopTrainersFirstPage";
import TopTrainersSkeleton from "@/components/skeleton/TopTrainersSkeleton";
import LastContent from '@/components/templates/firstpage/LastContent';
import {
  getTranslation,
  getLangArray,
  getMainFile,
} from "@/components/utils/actions";
import { findByUniqueId } from "@/components/utils/findByUniqueId";
import JsonLdScript from "../../schemas/json-ld/JsonLdScript";
import { getHomeVersions } from "@/components/templates/firstpage/homeData";
import { Skeleton } from "@/components/ui/skeleton";
import CardsSectionSkeleton from "@/components/skeleton/CardsSectionSkeleton";
import { UserCardSkeleton } from "@/components/skeleton/UserCardSkeleton";
import EducationFirstPage from "@/components/templates/firstpage/EducationFirstPage";
import LatestNews, { LatestNewsSkeleton } from "@/components/templates/firstpage/LastNews";
import WorkGroupsSection from "@/components/templates/firstpage/WorkGroupsSection";
const HeaderFirstPage = dynamic(
  () => import('@/components/templates/firstpage/HeaderFirstPage')
);
const SectionTimer = dynamic(
  () => import('@/components/templates/firstpage/SectionTimer')
);
const SectionTeam = dynamic(
  () => import('@/components/templates/firstpage/TeamSection')
);
const FristPageVideo = dynamic(
  () => import('@/components/templates/firstpage/FristPageVideo')
);

const DetailsEducationSection = dynamic(
  () => import('@/components/templates/firstpage/DetailsEducationSection')
);
const VersionSection = dynamic(
  () => import('@/components/templates/firstpage/VersionSection')
);

const DESKTOP_POSTER = "/lighthouse/hero-desktop.svg";
const MOBILE_POSTER = "/lighthouse/hero-mobile.svg";
// const DESKTOP_VIDEO =
//   "https://s3.metarang.com/metarang/firstpage/metaverse-rang.mp4";
// const MOBILE_VIDEO =
//   "https://s3.metarang.com/metarang/firstpage/mob2.mp4";

// SEO
export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;

  try {
    const [langData, activeLanguages] = await Promise.all([
      getTranslation(lang),
      getLangArray(),
    ]);
    const mainData = await getMainFile(langData);
    const languageAlternates: Record<string, string> = {};
    const languageRecords: unknown[] = Array.isArray(activeLanguages) ? activeLanguages : [];
    for (const language of languageRecords) {
      if (
        !language ||
        typeof language !== "object" ||
        !("code" in language) ||
        typeof language.code !== "string"
      ) {
        continue;
      }

      const code = language.code.trim();
      if (!/^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/.test(code)) continue;
      languageAlternates[code] = `https://metarang.com/${encodeURIComponent(code)}`;
    }

    const title = findByUniqueId(mainData, 1457).slice(0, 145) || (lang === 'fa' ? "متاورس رنگ - پلتفرم واقعیت افزوده و متاورس ایرانی" : "Metaverse Rang - Iranian AR/VR & Metaverse Platform");
    const descriptionRaw = findByUniqueId(mainData, 482) || "";
    const description = descriptionRaw.slice(0, 155);

    const canonical = `https://metarang.com/${lang}`;

    return {
      title,
      description,
      metadataBase: new URL('https://metarang.com'),
      alternates: {
        canonical,
        languages: {
          ...languageAlternates,
          'x-default': 'https://metarang.com/fa',
        },
      },
      openGraph: {
        title,
        description,
        url: canonical,
        siteName: lang === 'fa' ? "متاورس رنگ" : "Metaverse Rang",
        images: [
          {
            url: "https://s3.metarang.com/metarang/logo/metarang-logo-512.png",
            width: 1200,
            height: 630,
            alt: title,
          },
        ],
        locale: lang === 'fa' ? 'fa_IR' : 'en_US',
        type: 'website',
      },
      twitter: {
        card: 'summary_large_image',
        title,
        description,
        images: ["https://s3.metarang.com/metarang/logo/metarang-logo-512.png"],
      },
      robots: {
        index: true,
        follow: true,
        googleBot: {
          index: true,
          follow: true,
          'max-video-preview': -1,
          'max-image-preview': 'large',
          'max-snippet': -1,
        },
      },
    };
  } catch (error) {
    console.error("Metadata error:", error);
    return {
      title: lang === 'fa' ? "خطا در بارگذاری" : "Loading Error",
      description: "مشکلی رخ داده است",
    };
  }
}

interface LangPageProps {
  params: Promise<{ lang: any }>;
}
export default async function LangPage({ params }: LangPageProps) {
  const resolvedParams = await params;
  const { lang } = resolvedParams;
  try {
    // translation -> mainData یک زنجیره است، ولی versions مستقل است؛
    // پس موازی می‌گیریم تا TTFB کمتر شود.
    const [mainData, homeVersions] = await Promise.all([
      getTranslation(lang).then((langData) => getMainFile(langData)),
      getHomeVersions(),
    ]);

    // Art direction: به‌جای دو <Image priority> (که هر دو preload می‌شدند و روی هر دستگاه
    // یکی‌شان بی‌مصرف بود) یک <picture> می‌سازیم تا مرورگر فقط تصویر مناسب همان اندازه را بگیرد.
    const heroCommon = {
      alt: "hero img",
      fill: true,
      priority: true,
      fetchPriority: "high" as const,
      sizes: "100vw",
      unoptimized: true,
    };
    const { props: desktopHero } = getImageProps({
      ...heroCommon,
      src: DESKTOP_POSTER,
    });
    const { props: mobileHero } = getImageProps({
      ...heroCommon,
      src: MOBILE_POSTER,

    });

    return (
      <>
        <JsonLdScript
          schemaId="local-business"
          values={{
            name: findByUniqueId(mainData, 1457),
            canonicalUrl: `https://metarang.com/${lang}`,
            description: findByUniqueId(mainData, 482).slice(0, 155),
            address: {
              "@type": "PostalAddress",
              streetAddress: "میرداماد، 824H+JG2",
              addressCountry: "IR",
              addressRegion: "استان قزوین",
              addressLocality: "قزوین",
            },
            telephone: "+989120820120",
            imageUrl: "https://s3.metarang.com/metarang/logo/metarang-logo-512.png",
            logoUrl: "https://s3.metarang.com/metarang/logo/metarang-logo-512.png",
            email: "info@metarang.com",
            alternateName: "MetaRGB",
          }}
        />
        <section className=" relative  mt-[60px] lg:mt-0 lg:pt-0 bg-bg-primary ">
          <section className="flex flex-col h-fit tall0:min-h-[600px] min-h-[calc(100vh-60px)] lg:h-screen relative">
            {/* Desktop hero — CSS-gated so we never call headers() (keeps route cacheable). */}
            {/* preload فقط برای اندازه‌ی مناسب (media)، نه هر دو تصویر */}
            <link
              rel="preload"
              as="image"
              href={desktopHero.src}
              imageSrcSet={desktopHero.srcSet || desktopHero.src}
              imageSizes="100vw"
              media="(min-width: 1024px)"
              fetchPriority="high"
            />
            <link
              rel="preload"
              as="image"
              href={mobileHero.src}
              imageSrcSet={mobileHero.srcSet || mobileHero.src}
              imageSizes="100vw"
              media="(max-width: 1023px)"
              fetchPriority="high"
            />

            {/* LCP image (دسکتاپ ≥1024px / موبایل کمتر) */}
            <picture>
              <source
                media="(min-width: 1024px)"
                srcSet={desktopHero.srcSet || desktopHero.src}
                sizes="100vw"
              />
              <img
                {...mobileHero}
                alt=""
                aria-hidden="true"
                className="object-fill"
              />
            </picture>

            {/* فقط ویدیوی مناسب همین اندازه، بعد از load (نه هر دو در همان لحظه‌ی اول) */}
            <HeroVideo lang={lang} />
            <div className="w-full h-full flex flex-col-reverse lg:flex-row px-5 lg:ps-[32px] lg:pe-0 z-1">
              <Suspense fallback={null}>
                <HeaderFirstPage mainData={mainData} params={resolvedParams} />
              </Suspense>
            </div>
            <div className="w-full  overflow-y-auto light-scrollbar dark:dark-scrollbar  hidden lg:flex flex-col lg:flex-row gap-4 xl:gap-20 absolute bottom-0 xl:pe-8 lg:pe-8 xs:pe-5 xl:ps-8 lg:ps-8 md:ps-5 sm:ps-5 xs:ps-5 bg-[#15151566] [--bg-opacity:40%] pt-4 pb-3 2xl:px-20 3xl:px-25 z-1 mt-4 3xl:py-8">
              <div className="lg:w-1/2 flex flex-col justify-start items-start gap-4">
                <div className="flex items-center gap-1">
                  <Frame1 className="size-[36px]" />
                  <h3 className="text-white font-bold text-[16px] 2xl:text-[24px] 3xl:text-[28px] ps-2 font-azarMehr">
                    {findByUniqueId(mainData, 484)}
                  </h3>
                </div>
                <p className="w-full text-justify text-white font-azarMehr font-medium text-[14px] md:text-[16px] 2xl:text-[18px]">
                  {findByUniqueId(mainData, 485)}
                </p>
              </div>
              <div className="lg:w-1/2 xl:col-span-6 lg:col-span-6 md:col-span-12 sm:col-span-12 xs:col-span-12 flex flex-col justify-start items-start gap-4 mt-10 md:mt-0">
                <div className="flex items-center gap-1">
                  <Frame2 className="size-[36px]" />
                  <h3 className="text-white font-bold text-[16px] 2xl:text-[24px] 3xl:text-[28px] ps-2 font-azarMehr">
                    {findByUniqueId(mainData, 486)}
                  </h3>
                </div>
                <p className="w-full text-justify text-white font-azarMehr font-medium text-[14px] md:text-[16px] 2xl:text-[18px]">
                  {findByUniqueId(mainData, 487)}
                </p>
              </div>
            </div>
          </section>
          <div className="w-full overflow-y-auto light-scrollbar dark:dark-scrollbar flex flex-col md:flex-row lg:hidden gap-4 xl:gap-10 px-5 lg:px-8 bg-[#151515] bg-opacity-40 py-3 z-1 mt-4">
            <div className="lg:w-1/2 flex flex-col justify-start items-start gap-4">
              <div className="flex items-center">
                <Frame1 className="size-[36px]" />
                <h3 className="text-white font-bold text-[16px] 2xl:text-[24px] 3xl:text-[28px] ps-2 font-azarMehr">
                  {findByUniqueId(mainData, 484)}
                </h3>
              </div>
              <p className="w-full text-justify text-white font-azarMehr font-medium text-[14px] md:text-[16px] 2xl:text-[18px]">
                {findByUniqueId(mainData, 485)}
              </p>
            </div>
            <div className="lg:w-1/2 xl:col-span-6 lg:col-span-6 md:col-span-12 sm:col-span-12 xs:col-span-12 flex flex-col justify-start items-start gap-4 mt-10 md:mt-0">
              <div className="flex items-center">
                <Frame2 className="size-[36px]" />
                <h3 className="text-white font-bold text-[16px] 2xl:text-[24px] 3xl:text-[28px] ps-2 font-azarMehr">
                  {findByUniqueId(mainData, 486)}
                </h3>
              </div>
              <p className="w-full text-justify text-white font-azarMehr font-medium text-[14px] md:text-[16px] 2xl:text-[18px]">
                {findByUniqueId(mainData, 487)}
              </p>
            </div>
          </div>
          <section className="w-full relative flex no-scrollbar flex-col justify-start overflow-x-clip overflow-y-auto items-center xl:px-8 lg:px-8 md:px-5 sm:px-5 xs:px-1">
            <div className="w-full relative lg:h-[350px] 2xl:h-[400px] mt-[60px] xl:mt-[100px] 2xl:mt-[180px]">
              <SectionTimer params={resolvedParams} />
            </div>
            <div className="relative w-full h-fit flex mt-[60px] xl:mt-[100px] 2xl:mt-[180px]">
              <SectionTeam mainData={mainData} params={resolvedParams} />
            </div>
            <div className="w-[90%] md:w-full h-fit mt-[60px] xl:mt-[100px] 2xl:mt-[180px]">
              <Suspense
                fallback={
                  <>
                    <div className="flex w-full flex-row items-center justify-between px-3">
                      <Skeleton
                        tone="standalone"
                        className="h-6 md:h-7 lg:h-9 xl:h-10 w-40 md:w-56 rounded-md"
                      />
                    </div>

                    <div className="relative flex w-full flex-row items-start gap-4 overflow-x-auto pb-10">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <UserCardSkeleton
                          key={i}
                          minWidth="290px"
                        />
                      ))}
                    </div>
                  </>
                }
              >
                <TopCitizen
                  params={resolvedParams}
                  mainData={mainData}
                />
              </Suspense>
            </div>
            <div className="w-[90%] h-fit mt-[60px] xl:mt-[100px] 2xl:mt-[180px]">
              <Suspense fallback={<LatestNewsSkeleton />}>
                <LatestNews
                  params={resolvedParams}
                  mainData={mainData}
                  limit={10}
                />
              </Suspense>
            </div>
            <div className="relative w-[90%] h-fit mt-[60px] xl:mt-[100px] 2xl:mt-[180px] flex items-center justify-center">
              <Suspense fallback={<div>Loading Header...</div>}>
                <FristPageVideo params={resolvedParams} />
              </Suspense>
            </div>
            <div className="w-[90%] h-fit mt-[60px] xl:mt-[100px] 2xl:mt-[180px]">
              <Suspense fallback={<TopTrainersSkeleton />}>
                <TopTrainersFirstPage params={resolvedParams} mainData={mainData} />
              </Suspense>
            </div>
            <div className="w-[90%] h-fit mt-[60px] xl:mt-[100px] 2xl:mt-[180px]">
              <Suspense fallback={<CardsSectionSkeleton />}>
                <EducationFirstPage
                  params={resolvedParams}
                  mainData={mainData}
                />
              </Suspense>
            </div>
            <div className="w-[90%] h-fit mt-[60px] xl:mt-[100px] 2xl:mt-[180px]">
              <Suspense fallback={<CardsSectionSkeleton />}>
                <LastContent mainData={mainData} params={resolvedParams} />
              </Suspense>
            </div>
            <div className="w-[90%] relative h-fit mt-[60px] xl:mt-[100px] 2xl:mt-[180px]">
              <Suspense fallback={<div>Loading Header...</div>}>
                <DetailsEducationSection mainData={mainData} />
              </Suspense>
            </div>
            <div className=" relative h-fit mt-[60px] xl:mt-[100px] 2xl:mt-[180px] px-3 lg:px-1">
              <WorkGroupsSection mainData={mainData} params={resolvedParams} />
            </div>
            <div className="w-[90%] relative h-fit mt-[60px] xl:mt-[100px] 2xl:mt-[180px]">
              <p className="font-azarMehr font-medium text-[16px] md:text-[20px] lg:text-[28px] xl:text-[32px] dark:text-white ">
                {findByUniqueId(mainData, 501)}
              </p>
              <VersionSection
                params={resolvedParams}
                initialVersions={homeVersions}
              />
            </div>
          </section>
        </section>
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

    console.error("❌ Error in MainPage:", serializedError);

    return <CustomErrorPage error={serializedError} />;
  }
}
