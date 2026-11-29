"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import { motion } from "motion/react";
// import { useRouter } from "next/navigation";
import Link from "next/link";
import { Like } from "../svgs/SvgEducation";
import { getNewsArticlePath } from "@/components/utils/newsUrl";

export const ItemsSearch = ({ searchLevel, searchData, params }: any) => {
  const [isDataReady, setIsDataReady] = useState(false);
  // const router = useRouter();
const [linkLoading, setLinkLoading] = useState(false);
  useEffect(() => {
    if (searchData && searchData.length >= 1) {
      setIsDataReady(true);
    } else {
      setIsDataReady(false);
    }
  }, [searchData]);

  // const pusherRgb = (code: any) => {
  //   router.push(`/${params.lang}/citizen/${code}`);
  // };

  const container = {
    hidden: { opacity: 1, scale: 0 },
    visible: {
      opacity: 1,
      scale: 1,
      transition: { delayChildren: 0.3, staggerChildren: 0.2 },
    },
  };

  const items = {
    hidden: { y: 20, opacity: 0 },
    visible: { y: 0, opacity: 1 },
  };

  // ✅ وقتی داده‌ای وجود ندارد، پیام مناسب را برگردان
  if (!isDataReady) {
    return (
      <div className="w-full py-5 flex justify-center items-center">
        <p className="text-matn-2-400  text-[15px] font-medium">
          هیچ نتیجه‌ای یافت نشد.
        </p>
      </div>
    );
  }

  const LoadingOverlay = () => (
    <div className="fixed top-0 left-0 bottom-0  w-full  h-screen z-70 flex items-center justify-center bg-black/60 backdrop-blur-xs">
      <div className="container flex w-full h-screen items-center justify-center md:ms-[25vw] lg:ms-[17vw] xl:ms-[15vw] 3xl:ms-[16vw]">
        <div className="holder">
          <div className="box"></div>
        </div>
        <div className="holder">
          <div className="box"></div>
        </div>
        <div className="holder">
          <div className="box"></div>
        </div>
      </div>
    </div>
  );

  // ✅ در غیر این صورت نتایج را نمایش بده
  return (
    
    <motion.div
      variants={container}
      initial="hidden"
      animate="visible"
      className="w-full"
    >
      {linkLoading && <LoadingOverlay />}
      {searchData.map((item: any) => {
        // ---------------------------------
        // 1️⃣ Citizen Level
        // ---------------------------------
        if (searchLevel === "citizen") {
          return (
            <motion.div key={item?.id} variants={items}>
              <Link onClickCapture={() => setLinkLoading(true)}
                href={`/${params.lang}/citizens/${item.code?.toLowerCase()}`}
                className="w-[99%] h-[65px] mt-2 transition-all duration-300 border-b border-stone-300 dark:border-mediumGray cursor-pointer flex justify-between items-center dark:text-white"
              >
                <p className="dark:text-white text-black font-medium truncate text-[16px]">
                  {item?.name}
                </p>
                <div className="flex items-center gap-3">
                  <div className="flex flex-col items-end">
                    <p className="uppercase font-bold text-primary text-[14px]">
                      {item?.code}
                    </p>
                    <span className="text-[13px] text-matn-2-400">
                      {item.level || "--"}
                    </span>
                  </div>
                  <Image
                    src={item.photo || "/firstpage/temp-1.webp"}
                    alt={item?.name}
                    width={50}
                    height={50}
                    className="rounded-full shadow-xs aspect-square"
                  />
                </div>
              </Link>
            </motion.div>
            
          );
        }

        // ---------------------------------
        // 2️⃣ Education Level
        // ---------------------------------
        else if (searchLevel === "education") {
          return (
            <Link onClickCapture={() => setLinkLoading(true)}
            
              href={`/${params.lang}/education/category/${item.category.slug}/${item.sub_category.slug}/${item.slug}`}
              key={item.id}
              className="w-full h-[65px] mt-2 transition-all duration-300 bg-white dark:bg-dark-background border-b border-mediumGray flex justify-between items-center  rounded-lg"
            >
               {linkLoading && (
              <div className="fixed top-0 left-0 bottom-0  w-full  h-screen z-70 flex items-center justify-center bg-black/60 backdrop-blur-xs" >
                <div className="container flex w-full h-screen items-center justify-center md:ms-[25vw] lg:ms-[17vw] xl:ms-[15vw] 3xl:ms-[16vw]">
                  <div className="holder">
                    <div className="box"></div>
                  </div>
                  <div className="holder">
                    <div className="box"></div>
                  </div>
                  <div className="holder">
                    <div className="box"></div>
                  </div>
                </div>
              </div>
            )}
              <p className="dark:text-white text-black font-medium truncate text-[16px] max-w-[50%] lg:max-w-[67%]">
                {item.title}
              </p>
              <div className="flex items-center gap-3 lg:p-3">
                <div className="flex flex-col items-end">
                  <p className="uppercase font-bold text-primary text-[14px]">
                    {item.creator.code}
                  </p>
                  <div className="flex items-center gap-1">
                    <span className="text-[12px] text-matn-2">
                      {item.likes_count}
                    </span>
                    <Like className="w-[15px] h-[15px] stroke-matn-2 " />
                  </div>
                </div>
               <div className="lg:w-[50px] lg:h-[50px] w-[35px] h-[35px]">
                 <Image
                  src={item.creator.image}
                  alt={item.creator.title}
                  width={50}
                  height={50}
                  className="rounded-full shadow-xs aspect-square"
                />
               </div>
              </div>
            </Link>
            
          );
        }

        // ---------------------------------
        // 3️⃣ Articles Level
        // ---------------------------------
        else if (searchLevel === "articles") {
          return (
            <motion.div key={item.id} variants={items}>
              <Link onClickCapture={() => setLinkLoading(true)}
                href={`/${params.lang}/articles/categories/${item.categorySlug}/${item.slug}`}
                className="w-[99%] mt-2 transition-all duration-300 
                bg-white dark:bg-dark-background border-b border-solid border-x-0 border-t-0 border-mediumGray 
                flex justify-between items-center py-2 gap-3"
              >
                 {linkLoading && (
              <div className="fixed top-0 left-0 bottom-0  w-full  h-screen z-70 flex items-center justify-center bg-black/60 backdrop-blur-xs" >
                <div className="container flex w-full h-screen items-center justify-center md:ms-[25vw] lg:ms-[17vw] xl:ms-[15vw] 3xl:ms-[16vw]">
                  <div className="holder">
                    <div className="box"></div>
                  </div>
                  <div className="holder">
                    <div className="box"></div>
                  </div>
                  <div className="holder">
                    <div className="box"></div>
                  </div>
                </div>
              </div>
            )}
                <div className="flex flex-col w-[70%] lg:w-[80%] ">
                  <h3 className="text-black dark:text-white text-[16px] font-semibold line-clamp-1">
                    {item.title}
                  </h3>
                  <p className="dark:text-matn-2 text-matn-2 text-[13px] truncate">
                    {item.excerpt || item.category}
                  </p>
                </div>
                <div className="w-[30%] lg:w-[20%] ">
                  <Image
                    src={item.image || "/placeholder.png"}
                    alt={item.title}
                    width={70}
                    height={70}
                    className="rounded-md object-cover w-full h-[70px] bg-cover"
                  />
                </div>
              </Link>
            </motion.div>
          );
        }
        else if (searchLevel === "news") {
  const newsHref = getNewsArticlePath(params.lang, item.categorySlug, item.slug);
  if (!newsHref) return null;

  return (
    <motion.div key={item.id} variants={items}>
      <Link
        onClickCapture={() => setLinkLoading(true)}
        href={newsHref}
        className="w-[99%] mt-2 transition-all duration-300 bg-white dark:bg-dark-background border-b border-solid border-x-0 border-t-0 border-mediumGray flex justify-between items-center py-2 gap-3"
      >
        {linkLoading && <LoadingOverlay />}
        <div className="flex flex-col w-[70%] lg:w-[80%]">
          <h3 className="text-black dark:text-white text-[16px] font-semibold line-clamp-1">
            {item.title}
          </h3>
          <p className="text-matn-2 text-[13px] truncate">
            {item.excerpt || item.category}
          </p>
        </div>
        <div className="w-[30%] lg:w-[20%]">
          <Image
            src={item.image || "/placeholder.png"}
            alt={item.title}
            width={70}
            height={70}
            className="rounded-md object-cover w-full h-[70px] bg-cover"
          />
        </div>
      </Link>
    </motion.div>
  );
}

        return null;
      })}
    </motion.div>
    
  );
};
