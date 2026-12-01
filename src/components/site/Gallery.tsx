"use client";
import { useEffect, useState } from "react";
import { GALLERY } from "@/data/project";

export function Gallery() {
  const [i, setI] = useState<number | null>(null);

  useEffect(() => {
    if (i === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setI(null);
      if (e.key === "ArrowRight") setI((v) => (v === null ? v : (v + 1) % GALLERY.length));
      if (e.key === "ArrowLeft") setI((v) => (v === null ? v : (v - 1 + GALLERY.length) % GALLERY.length));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [i]);

  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 auto-rows-[160px] md:auto-rows-[200px]">
        {GALLERY.map((g, k) => (
          <button
            key={g.src}
            onClick={() => setI(k)}
            className={`group relative overflow-hidden rounded-xl ${k === 0 ? "col-span-2 row-span-2" : k === 5 || k === 12 ? "md:col-span-2" : ""}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={g.src} alt={g.title} loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-110" />
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-3 pt-10 text-left text-sm text-white opacity-90">{g.title}</span>
          </button>
        ))}
      </div>
      {i !== null && (
        <div className="fixed inset-0 z-[60] bg-black/90 grid place-items-center p-4" onClick={() => setI(null)}>
          <figure className="relative max-w-6xl w-full" onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={GALLERY[i].src} alt={GALLERY[i].title} className="w-full rounded-xl" />
            <figcaption className="mt-3 flex items-center justify-between text-white/80 text-sm">
              <span>
                {GALLERY[i].title} <span className="text-white/40">· {i + 1}/{GALLERY.length}</span>
              </span>
              <span className="flex gap-2">
                <button className="rounded-full border border-white/30 px-4 py-1" onClick={() => setI((i - 1 + GALLERY.length) % GALLERY.length)}>
                  ←
                </button>
                <button className="rounded-full border border-white/30 px-4 py-1" onClick={() => setI((i + 1) % GALLERY.length)}>
                  →
                </button>
                <button className="rounded-full border border-white/30 px-4 py-1" onClick={() => setI(null)}>
                  ✕
                </button>
              </span>
            </figcaption>
          </figure>
        </div>
      )}
    </>
  );
}
