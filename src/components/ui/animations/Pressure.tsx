"use client";

import { useRef, useState } from "react";
import ClipSection from "@/components/shared/ClipContainer";

const VIDEO_SOURCES = [
  "https://s3.metarang.com/metarang/videos/metarang-onepage1.mp4",
  "https://s3.metarang.com/metarang/videos/metarang-onepage2.mp4",
  "https://s3.metarang.com/metarang/videos/metarang-onepage3.mp4",
  "https://s3.metarang.com/metarang/videos/metarang-onepage4.mp4",
  "https://s3.metarang.com/metarang/videos/metarang-onepage5.mp4",
];

export default function PressureCenter() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const indexRef = useRef(0);
  const [loaded, setLoaded] = useState(false);

  const safePlay = () => {
    const el = videoRef.current;
    if (!el) return;

    el.muted = true;

    const p = el.play();
    if (p && typeof p.catch === "function") {
      p.catch((err) => {
        // Autoplay can be rejected by the browser; the media remains available
        // for the next user interaction without emitting a console error.
        if (err?.name !== "NotAllowedError" && err?.name !== "AbortError") {
          console.warn("Video playback could not start:", err);
        }
      });
    }
  };

  const handleEnded = () => {
    const el = videoRef.current;
    if (!el) return;

    indexRef.current = (indexRef.current + 1) % VIDEO_SOURCES.length;
    el.src = VIDEO_SOURCES[indexRef.current];
    el.load();
  };


  return (
    <div className="h-full w-full">
      <ClipSection
        corner="br"
        className="w-full h-full flex items-center justify-center text-white dark:text-gray-1  rounded-xl lg:rounded-[32px] overflow-hidden "
      >
        <div className="flex items-center justify-center w-full">
          <video
            ref={videoRef}
            src={VIDEO_SOURCES[0]}
            muted
            playsInline
            preload="auto"
            onLoadedData={() => setLoaded(true)}
            onCanPlay={safePlay}
            onEnded={handleEnded}
            className={`max-w-[600px] transition-all duration-1500 ease-out ${
              loaded ? "scale-100 opacity-100" : "scale-[0.25] opacity-0"
            }`}
          />
        </div>
      </ClipSection>
    </div>
  );
}