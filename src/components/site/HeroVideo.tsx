"use client";
import { useEffect, useRef, useState } from "react";

/**
 * Landing-page background video.
 * Large screens stream the original walkthrough (720×480 @ ~2 Mbps) and loop a section of it,
 * skipping the black title cards at the start and cropping its letterbox bars.
 * Phones keep the light 8 MB clip — at phone size it looks sharp enough and saves data.
 */
const FULL = "/media/virtual-tour.mp4";
const LIGHT = "/media/hero.mp4";
const START = 13; // seconds: after the opening title cards
const END = 110;

export function HeroVideo({ poster }: { poster: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [big, setBig] = useState<boolean | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 900px)");
    setBig(mq.matches);
  }, []);

  // loop only the chosen section of the full video
  const onTime = () => {
    const v = ref.current;
    if (!v || !big) return;
    if (v.currentTime < START - 0.5 || v.currentTime > END) v.currentTime = START;
  };

  if (big === null) return null; // decide on the client, poster image shows meanwhile

  return (
    <video
      ref={ref}
      key={big ? "full" : "light"}
      className={`hero-video absolute inset-0 h-full w-full object-cover ${big ? "hero-video--full" : ""}`}
      src={big ? `${FULL}#t=${START}` : LIGHT}
      poster={poster}
      autoPlay
      muted
      loop={!big}
      playsInline
      preload="auto"
      onTimeUpdate={onTime}
      onEnded={() => {
        const v = ref.current;
        if (v && big) {
          v.currentTime = START;
          void v.play();
        }
      }}
    />
  );
}
