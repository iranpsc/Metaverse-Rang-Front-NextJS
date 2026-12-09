// app/[lang]/calendar/page.tsx
import { Metadata } from "next";
import {
  getTranslation,
  getMainFile,
} from "@/components/utils/actions";
import BreadCrumb from "@/components/shared/BreadCrumb";
import EventsCalendarClient from "@/components/templates/envent/EventCalendarClient";
import { mapEvents, MappedEventItem, EventItem } from "@/utils/mapEvents";
import { findByUniqueId } from "@/components/utils/findByUniqueId";
import CustomErrorPage from "@/components/error/CustomErrorPage";
import CleanAutoRetryParam from "@/components/system/CleanAutoRetryParam";
import FixLinks from "../../../components/templates/envent/FixLinks";
import JsonLdScript from "@/schemas/json-ld/JsonLdScript";
import { getBreadcrumbLabel, getOpenGraphLocale, getSchemaLanguage } from "@/schemas/json-ld/breadcrumb-labels";

interface CalendarPageProps {
  params: Promise<{ lang: string }>;
}

const calendarSeoFallbacks: Record<string, { title: string; description: string; brand: string }> = {
  fa: {
    title: "رویداد متاورس",
    description: "در این بخش می‌توانید از رویدادها، نشست‌ها و برنامه‌های مرتبط با متاورس رنگ آگاه شوید. تقویم به شما کمک می‌کند هیچ فرصتی را برای مشارکت در فعالیت‌های علمی، فرهنگی و هنری این بستر از دست ندهید.",
    brand: "متارنگ",
  },
  en: {
    title: "Events Calendar",
    description: "Explore upcoming events and schedules in the MetaRang events calendar.",
    brand: "MetaRang",
  },
  ar: {
    title: "تقويم الفعاليات",
    description: "اكتشف الفعاليات والمواعيد القادمة في تقويم فعاليات MetaRang.",
    brand: "MetaRang",
  },
  ru: {
    title: "Календарь событий",
    description: "Следите за предстоящими событиями и расписанием в календаре MetaRang.",
    brand: "MetaRang",
  },
  zh: {
    title: "活动日历",
    description: "查看 MetaRang 活动日历中的即将举行的活动和日程安排。",
    brand: "MetaRang",
  },
  ja: {
    title: "イベントカレンダー",
    description: "MetaRang のイベントカレンダーで今後のイベントや予定を確認できます。",
    brand: "MetaRang",
  },
  tr: {
    title: "Etkinlik Takvimi",
    description: "MetaRang etkinlik takvimindeki yaklaşan etkinlikleri ve programları keşfedin.",
    brand: "MetaRang",
  },
};

function getCalendarSeoMetadata(mainData: unknown, lang: string) {
  const fallback = calendarSeoFallbacks[lang] || calendarSeoFallbacks.en;
  const translatedTitle = findByUniqueId(mainData as object, 1463).trim();
  const translatedBrand = findByUniqueId(mainData as object, 148).trim();
  const translatedDescription = findByUniqueId(mainData as object, 1464).trim();

  const pageTitle = translatedTitle && translatedTitle !== "1463"
    ? translatedTitle
    : fallback.title;
  const brand = translatedBrand && translatedBrand !== "148"
    ? translatedBrand
    : fallback.brand;
  const description = translatedDescription && translatedDescription !== "1464"
    ? translatedDescription
    : fallback.description;

  return {
    title: `${pageTitle} | ${brand}`.slice(0, 70),
    description: description.slice(0, 150),
    pageTitle,
  };
}

function cleanDescription(html: string, limit = 200) {
  if (!html) return "";
  const text = String(html).replace(/<[^>]*>/g, " ").replace(/&nbsp;/gi, " ").replace(/\s+/g, " ").trim();
  return text.length > limit ? text.slice(0, limit).trim() + "…" : text;
}


async function fetchPublicEvents(): Promise<MappedEventItem[]> {
  try {
    const res = await fetch(
      `${process.env.NEXT_PUBLIC_API_BASE_URL}/api/calendar?type=event`,
      {
        method: "GET",
        headers: { "Content-Type": "application/json" },
        next: { revalidate: 60 },
      }
    );
    if (!res.ok) {
      throw new Error(`Calendar API request failed with HTTP ${res.status}`);
    }

    const data: unknown = await res.json();
    if (!data || typeof data !== "object" || !Array.isArray((data as { data?: unknown }).data)) {
      throw new TypeError("Invalid calendar API response: expected data to be an events array");
    }

    return mapEvents((data as { data: EventItem[] }).data);
  } catch (e) {
    console.error("❌ Error fetching public events for SEO:", e);
    return [];
  }
}

export async function generateMetadata({
  params,
}: CalendarPageProps): Promise<Metadata> {
  const { lang } = await params;
  const canonicalUrl = `https://metarang.com/${lang}/calendar`;

  // Keep Persian SEO metadata independent from translation API latency.
  if (lang === "fa") {
    const { title, description } = getCalendarSeoMetadata(null, lang);
    return {
      title, description,
      keywords: ["تقویم رویدادها", "رویدادهای متاورس", "رویدادهای مهم"],
      alternates: { canonical: canonicalUrl, languages: {
        "fa-IR": "https://metarang.com/fa/calendar",
        "en-US": "https://metarang.com/en/calendar",
      } },
      robots: { index: true, follow: true },
      openGraph: { title, description, url: canonicalUrl, siteName: "متارنگ", type: "website", locale: getOpenGraphLocale(lang) },
      twitter: { card: "summary_large_image", title, description },
    };
  }

  try {
    const langData = await getTranslation(lang);
    const mainData = await getMainFile(langData);

    const { title, description } = getCalendarSeoMetadata(mainData, lang);

    const canonicalUrl = `https://metarang.com/${lang}/calendar`;

    return {
      title,
      description,

      keywords: [
        "تقویم رویدادها",
        "رویدادهای متاورس",
        "رویدادهای مهم",
      ],

      alternates: {
        canonical: canonicalUrl,
        languages: {
          "fa-IR": "https://metarang.com/fa/calendar",
          "en-US": "https://metarang.com/en/calendar",
        },
      },

      openGraph: {
        title,
        description,
        url: canonicalUrl,
        siteName: "متاورس رنگ",
        type: "website",
        locale: getOpenGraphLocale(lang),
      },

      twitter: {
        card: "summary_large_image",
        title,
        description,
      },
      robots: { index: true, follow: true },
    };
  } catch (error) {
    console.error("❌ Calendar generateMetadata error:", error);

    return {
      title: `${calendarSeoFallbacks[lang]?.title || calendarSeoFallbacks.en.title} | ${calendarSeoFallbacks[lang]?.brand || calendarSeoFallbacks.en.brand}`,
      description: calendarSeoFallbacks[lang]?.description || calendarSeoFallbacks.en.description,
      alternates: { canonical: canonicalUrl },
      robots: { index: true, follow: true },
    };
  }
}

export default async function CalendarPage({ params }: CalendarPageProps) {
  const resolvedParams = await params;
  const { lang } = resolvedParams;
  try {
    const [langData] = await Promise.all([getTranslation(lang)]);
    const mainData = await getMainFile(langData);

    // فچ سبک و عمومی فقط برای schema (بدون هدر auth) — این fetch سریع و
    // کش‌شونده‌ست (revalidate: 60) پس بلاک‌کننده‌ی جدی برای LCP نیست
    const publicEvents = await fetchPublicEvents();
    const calendarUrl = `https://metarang.com/${lang}/calendar`;
    const calendarSeo = getCalendarSeoMetadata(mainData, lang);
    const calendarItems = publicEvents
      .filter((event) => Boolean(event?.id && event?.title))
      .map((event, index) => ({
        "@type": "ListItem",
        position: index + 1,
        item: {
          "@type": "WebPage",
          name: cleanDescription(event.title, 120),
          url: `${calendarUrl}/${encodeURIComponent(String(event.id))}`,
        },
      }));

    return (
      <main className="flex flex-col  w-full" dir={langData.direction}>
        <FixLinks />
        <JsonLdScript schemaId="breadcrumb" values={{ items: [
          { "@type": "ListItem", position: 1, name: getBreadcrumbLabel(lang, "home"), item: "https://metarang.com/" + lang },
          { "@type": "ListItem", position: 2, name: findByUniqueId(mainData, 1463), item: calendarUrl },
        ] }} />
        <JsonLdScript schemaId="collection-page" values={{
          name: calendarSeo.pageTitle,
          canonicalUrl: calendarUrl,
          description: calendarSeo.description,
          lang: getSchemaLanguage(lang),
        }} />
        {calendarItems.length > 0 ? <JsonLdScript schemaId="item-list" values={{
          name: findByUniqueId(mainData, 1463),
          canonicalUrl: calendarUrl,
          numberOfItems: calendarItems.length,
          items: calendarItems,
        }} /> : null}
        <CleanAutoRetryParam />
        <section className="w-full relative mt-[60px] lg:mt-0 lg:pt-0 bg-bg-primary bg-opacity20">
          <div className="px-12">
            <BreadCrumb params={resolvedParams} />
          </div>

          <div className="space-y-3 mb-5">
            <h1 className="font-rokh font-bold text-[24px] sm:text-[26px] md:text-[28px] lg:text-[30px] xl:text-[32px] text-center dark:text-white mt-[64px] mb-[16px]">
              {findByUniqueId(mainData, 1463)}
            </h1>
            <p className="text-matn-2 dark:text-matn-2 font-azarMehr font-normal text-[16px] sm:text-[18px] md:text-[20px] lg:text-[22px] xl:text-[24px] text-center px-5 lg:px-10">
              {findByUniqueId(mainData, 1464)}
            </p>
          </div>

          <div className="mainContainer w-full h-auto flex flex-col items-center lg:gap-0 font-azarMehr lg:flex-row lg:items-start lg:px-10">
            <EventsCalendarClient lang={lang} mainData={mainData} params={resolvedParams} />
          </div>
        </section>
      </main>
    );
  } catch (error) {
    const serializedError = {
      message: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : null,
      name: error instanceof Error ? error.name : "Error",
    };
    console.error("❌ Error in EventsPage:", serializedError);
    return <CustomErrorPage error={serializedError} />;
  }
}
