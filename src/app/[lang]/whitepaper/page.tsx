import BreadCrumb from "@/components/shared/BreadCrumb";
import CustomErrorPage from "@/components/error/CustomErrorPage";
import CleanAutoRetryParam from "@/components/system/CleanAutoRetryParam";

import {
  getTranslation,
  getMainFile,

} from "@/components/utils/actions";

import { findByUniqueId } from "@/components/utils/findByUniqueId";
import PoweredBy from "@/components/features/onepager/PoweredBy";
import EcosystemIntro from "@/components/features/onepager/EcosystemIntro";
import WhyMetarang from "@/components/shared/slider/WhyMetarang"
import EcosystemFeatures from "@/components/features/onepager/EcosystemFeatures"
import TrustedBy from "@/components/features/onepager/TrustedBy"
import TrustedBySimple from "@/components/shared/slider/TrustedBySimple"
import Codebase from "@/components/features/onepager/Codebase"
import FoundationGrants from "@/components/features/onepager/FoundationGrants"
import AvalancheNetwork from "@/components/features/onepager/MetarangNetwork"
import NewsStories from "@/components/shared/slider/NewsStories"
import AvalancheSolutions from "@/components/features/onepager/MetarangSolutions"
import AvalancheStories from "@/components/features/onepager/MetarangStories"
import AvalancheEventsCard from "@/components/templates/envent/MetarangEventsCard";
import MetaFeatures from "@/components/features/onepager/MetaFeatures";
import AvalancheCTA from "@/components/shared/MetarangCTA";
import ContactSection from "@/components/shared/ContactSection";
import AvalancheBanner from "@/components/banner/MetarangBanner"
import SectionTeam from "@/components/templates/firstpage/TeamSection";
import PressureLayout from "@/components/ui/animations/PressureLayout";
import Logo from "@/components/ui/animations/Pressure";
import ClipButton from "@/components/shared/ClipButton";
import Image from "next/image";
const baseUrl = "https://metarang.com"; // ← دامنه اصلی سایتت
const imageUrl = "https://metarang.com/_next/image?url=%2Flogo.png&w=128&q=75";
// interface WhitePaperPageProps {
//   params: Promise<{
//     lang: string;
//   }>;
// }

// ✅ متادیتای داینامیک
export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  try {
    const resolvedParams = await params;
    const { lang } = resolvedParams;
    const url = `${baseUrl}/${lang}/whitepaper`;
    const langData = await getTranslation(lang);
    const mainData = await getMainFile(langData);
    const pageTitle = `${findByUniqueId(mainData, 1756).trim()} | ${findByUniqueId(mainData, 148).trim()}`;
    const title = pageTitle.length > 70
      ? `${pageTitle.slice(0, 67).trimEnd()}...`
      : pageTitle;
    const description = findByUniqueId(mainData, 1757).trim().slice(0, 155);

    return {
      // Use an absolute title so the parent metadata template cannot push the
      // final document title beyond the SEO crawl limit.
      title: { absolute: title },
      description,
        alternates: {
    canonical: url,
  },
      openGraph: {
        title,
        description,
        url,
        siteName: "Metaverse Rang",
        locale: lang === "fa" ? "fa_IR" : "en_US",
        type: "website",
        images: [
          {
            url: imageUrl,
            width: 800,
            height: 600,
            alt: " PSC token ",
          },
        ],
      },
      twitter: {
        card: "summary_large_image",
        title: "PSC token",
        description,
        images: [imageUrl],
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


export default async function ArticlesPage({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const resolvedParams = await params;
  const { lang } = resolvedParams;
  try {
    const [langData] = await Promise.all([
      getTranslation(lang),
    ]);

    const mainData = await getMainFile(langData);
    // Keep the JSON-LD description in the page scope; generateMetadata has
    // its own independently resolved description above.
    const description = findByUniqueId(mainData, 1757).trim().slice(0, 155);

    const langPrefix = lang ? `/${lang}` : "";
    const fullPageUrl = `${baseUrl}${langPrefix}/whitepaper`;


    const schemaData = {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "Organization",
          "@id": `${baseUrl}#organization`,
          name: "MetaRang",
          url: baseUrl,
          logo: imageUrl
        },

        {
          "@type": "WebSite",
          "@id": `${baseUrl}#website`,
          url: baseUrl,
          name: "MetaRang",
          publisher: {
            "@id": `${baseUrl}#organization`
          }
        },

        {
          "@type": "WebPage",
          "@id": `${fullPageUrl}#webpage`,
          url: fullPageUrl,
          name: "PSC Token by MetaRang",
          description,
          isPartOf: {
            "@id": `${baseUrl}#website`
          },
          about: {
            "@id": `${fullPageUrl}#psc-token`
          }
        },

        {
          "@type": "Cryptocurrency",
          "@id": `${fullPageUrl}#psc-token`,
          name: "PSC Token | Metarang",
          alternateName: "PSC",
          description,
          issuer: {
            "@id": `${baseUrl}#organization`
          }
        },

        {
          "@type": "BreadcrumbList",
          itemListElement: [
            {
              "@type": "ListItem",
              position: 1,
              name: "Home",
              item: baseUrl
            },
            {
              "@type": "ListItem",
              position: 2,
              name: "PSC Token",
              item: fullPageUrl
            }
          ]
        }
      ]
    };
    

    // ✅ محتوای اصلی (دقیقاً مثل نسخه‌ی خودت)
    return (
      
      <section
        className="w-full  lg:pt-0 bg-bg-primary  px-5"
        dir={langData.direction}
      >
        <CleanAutoRetryParam />
        <div className="px-5  mt-[60px] lg:mt-0">
          <BreadCrumb params={resolvedParams} />
        </div>


<PressureLayout
  center={
    <Logo />
  }
  left={
    <EcosystemIntro
      params={resolvedParams}
      mainData={mainData}
    />
  }
  right={
    <PoweredBy
      params={resolvedParams}
      mainData={mainData}
    />
  }
/>
      <div
        
        className="
            border border-solid border-[#f5f5f5] dark:border-black
           lg:hidden bg-white dark:bg-gray-1  rounded-xl lg:rounded-[32px] dark:text-white w-full
          
        "

      >
        <div className="w-full h-[280px] overflow-hidden rounded-xl lg:rounded-[32px] relative">
          <Image
            src="https://s3.metarang.com/metarang/onepage/testimg.jpg"
            alt="whitepaper"
            fill
            sizes="70vw"
            quality={75}
            decoding="async"
            className="w-full object-cover"
          />
        </div>

        <div className="w-full p-5 pt-3 text-start ">
          <p className="font-black pb-3 text-lg">{findByUniqueId(mainData, 1654)}</p>
          <p className="">{findByUniqueId(mainData, 1656)}</p>
          <ClipButton clip={lang == "fa" ? "bl" : "br"}
            className="w-[230px]  h-[60px] group mt-3 cursor-pointer duration-300 hover:text-[#9100D9]">
            <span className="text-white dark:text-black group-hover:text-white pe-3">{findByUniqueId(mainData, 1670)}</span>
            <svg
              className="w-4 h-4 rtl:rotate-180 transition-transform duration-300 group-hover/btn:translate-x-1"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path className="text-[#9100D9] group-hover:text-white" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </ClipButton>
        </div>
      </div>
        <div className="mt-5 space-y-[2px] ">
          <WhyMetarang params={resolvedParams} mainData={mainData} />
          <div className="mt-[11px]! lg:mt-[84px]! xl:mt-[90px]! 2xl:mt-0!">
            <EcosystemFeatures params={resolvedParams} mainData={mainData} />
          </div>
          <TrustedBySimple params={resolvedParams} mainData={mainData} />
          <TrustedBy params={resolvedParams} mainData={mainData} />
          <div className="my-5 hidden lg:block">
            <AvalancheBanner params={resolvedParams} mainData={mainData} />
            <Codebase params={resolvedParams} mainData={mainData} />
            <FoundationGrants params={resolvedParams} mainData={mainData} />
          </div>
          <AvalancheNetwork params={resolvedParams} mainData={mainData} />
          <NewsStories params={resolvedParams} mainData={mainData} />
          <div className="my-5!">
            <SectionTeam mainData={mainData} params={resolvedParams} />
          </div>
          <AvalancheSolutions params={resolvedParams} mainData={mainData} />
          <AvalancheStories params={resolvedParams} mainData={mainData} />
          <AvalancheEventsCard params={resolvedParams} mainData={mainData} />
          <MetaFeatures params={resolvedParams} mainData={mainData} />
          <AvalancheCTA params={resolvedParams} mainData={mainData} />
          <ContactSection params={resolvedParams} mainData={mainData} />

        </div>

        {/* ✅ اسکیمای SSR معتبر و داینامیک */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schemaData) }}
        />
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

    console.error("❌ Error in whitePaperPage:", serializedError);

    return <CustomErrorPage error={serializedError} />;
  }
}
