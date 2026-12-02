"use client";

import Image from "next/image";
import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { CLoseIcon, MenuIcon } from "@/components/svgs";
import ThemeMenuModule from "@/components/shared/sidebar/ThemeMenuModule";
import DropdownLanguageModule from "./list/dropdowns/DropdownLanguageModule";
import { useCookies } from "react-cookie";

interface ProfileHeaderMobileProps {
  isClosed: boolean;
  toggleSide: () => void;
  params: { lang: string };
  langData: any;
  langArray?: { code: string; icon: string; native_name: string }[];
}

const getFlagSrc = (icon?: string | null, lang = "fa") => {
  if (!icon) return `/${lang}/api/flag/fa.svg`;

  try {
    const url = new URL(icon);
    const isAdminHost =
      url.hostname === "admin.metarang.com" ||
      url.hostname === "dev-admin.metarang.com";

    if (
      isAdminHost &&
      url.pathname.startsWith("/assets/images/flags/")
    ) {
      const filename = url.pathname.split("/").pop()?.toLowerCase();

      if (filename?.endsWith(".svg")) {
        return `/${lang}/api/flag/${encodeURIComponent(filename)}`;
      }
    }
  } catch {
    // Keep existing non-URL icon paths unchanged.
  }

  return icon;
};

export default function ProfileHeaderMobile({
  isClosed,
  toggleSide,
  params,
  langData,
  langArray = [],
}: ProfileHeaderMobileProps) {
  const lang = params.lang;

  const [cookies] = useCookies(["theme"]);
  const theme = cookies.theme || "dark";

  const [isLangOpen, setIsLangOpen] = useState(false);
  const langRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        langRef.current &&
        !langRef.current.contains(event.target as Node)
      ) {
        setIsLangOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);

    return () =>
      document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const currentLang =
    langArray.find((l) => l.code === lang) ||
    langArray[0] || {
      icon: "/default-flag.png",
      native_name: lang,
    };

  const translations: Record<
    string,
    { title: string; subtitle: string }
  > = {
    fa: {
      title: "متارنگ",
      subtitle: "متاورس رنگ",
    },
    en: {
      title: "Meta RANG",
      subtitle: "Metaverse RANG",
    },
  };

  const t = translations[lang] || translations.fa;

  return (
    <div className="xs:fixed px-5 sm:fixed top-0 dark:bg-dark-background shadow-md xl:hidden lg:hidden md:flex sm:flex xs:flex z-51 w-full sm:h-[60px] xs:h-[60px] bg-white flex-rows justify-between items-center">
      <div className="flex items-center gap-5">
        <div className="mt-2">
          {!isClosed ? (
            <CLoseIcon
              className="fill-[#2B2B2B] dark:fmatn-2 cursor-pointer sm:w-[25px] xs:w-[25px] md:w-[40px]"
              onClick={toggleSide}
              alt="closeIcon"
            />
          ) : (
            <MenuIcon
              className="stroke-[#2B2B2B] dark:stroke-white cursor-pointer sm:w-[35px] sm:h-[20px] xs:w-[35px] xs:h-[20px] md:w-[50px] md:h-[30px]"
              onClick={toggleSide}
              alt="menuIcon"
            />
          )}
        </div>

        <div className="flex items-center gap-5">
          {/* منوی زبان */}
          <div ref={langRef} className="relative">
            <div
              onClick={() => setIsLangOpen(!isLangOpen)}
              className="w-[27px] h-[26px] md:w-[23px] md:h-[23px] xl:w-[27px] xl:h-[27px] rounded-full overflow-hidden border matn-2-300 flex items-center justify-center cursor-pointer transition-all hover:scale-110"
            >
              <Image
                src={getFlagSrc(currentLang.icon, lang)}
                alt={currentLang.native_name}
                width={28}
                height={28}
                className="object-cover w-full h-full rounded-full"
              />
            </div>

            {isLangOpen && (
              <div className="absolute flex flex-col top-full mt-2 w-max bg-gray-3 rounded-lg shadow-xl border matn-2-200 dark:border-dark-border p-3 z-101 pe-8 rtl:-right-14 ltr:-left-14">
                {langArray.map((langItem) => (
                  <DropdownLanguageModule
                    key={langItem.code}
                    languagesData={langData}
                    langArray={[langItem]}
                    params={params}
                  />
                ))}
              </div>
            )}
          </div>

          {/* منوی مود */}
          <ThemeMenuModule
            defaultTheme={theme}
            params={params}
          />
        </div>
      </div>

      <Link
        href={`/${params.lang}`}
        className="flex flex-rows justify-center items-center"
      >
        <div className="ml-1 flex flex-col justify-center items-center py-2">
          <p className="dark:text-white block font-azarMehr font-bold mb-[-3px] text-black sm:text-center">
            {t.title}
          </p>

          <p className="text-[12px] font-normal text-[#5A5858] dark:text-[#B8B8B8]">
            {t.subtitle}
          </p>
        </div>

        <Image
          src="https://s3.metarang.com/metarang/logo/metarang-logo-512.png"
          width={71}
          height={70}
          className="xs:w-[40px] xs:h-[40px] sm:w-[40px] sm:h-[40px] md:w-[50px] md:h-[50px] mx-1"
          alt="rgb metaverse"
        />
      </Link>
    </div>
  );
}