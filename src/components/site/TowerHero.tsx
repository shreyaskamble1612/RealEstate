"use client";
/**
 * Scroll-driven tower hero (reference: "The Solenne" reel the client sent).
 * A sticky full-screen render of the tower. As you scroll, the title lifts away, the light grades
 * from day into blue hour and a highlight climbs the tower floor by floor, with a navy-and-gold
 * residence card beside it. Hovering a floor takes over from the scroll; clicking opens that floor in 3D.
 */
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PROJECT, TOWERS, unitsOnFloor } from "@/data/project";

/* eslint-disable @next/next/no-img-element -- full-bleed hero art driven by scroll transforms */

const IMG = "/media/brochure/tower-hero.jpg";
/** the tower in the brochure render (residential, 16 floors) */
const TOWER = TOWERS.find((t) => t.id === "C")!;
/** floor bands measured on the 1056 × 1056 render: floor 1 sits on y≈901, 48.4 px a floor */
const IMG_W = 1056;
const BAND = { x0: 236, x1: 681, base: 901, pitch: 48.4 };
const FLOORS = 16;
const REFUGE = [7, 12];
const bandTop = (f: number) => BAND.base - f * BAND.pitch;

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t: number) => 1 - Math.pow(1 - t, 3);

export function TowerHero() {
  const root = useRef<HTMLElement>(null);
  const [p, setP] = useState(0);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const el = root.current;
      if (el) {
        const r = el.getBoundingClientRect();
        const span = el.offsetHeight - window.innerHeight;
        setP(clamp(-r.top / Math.max(1, span)));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // phases: 0–0.22 title, 0.22–0.95 floor scan
  const intro = ease(clamp(p / 0.22));
  const scan = clamp((p - 0.22) / 0.73);
  const scrollFloor = p > 0.2 ? Math.min(FLOORS, 1 + Math.floor(scan * FLOORS)) : null;
  const floor = hover ?? scrollFloor;
  const dusk = clamp((p - 0.15) / 0.6);

  const units = floor ? unitsOnFloor(TOWER, floor) : [];
  const free = units.filter((u) => u.status === "available").length;
  const type = units[0]?.type;
  const refuge = floor !== null && REFUGE.includes(floor);
  const cardTop = floor ? ((bandTop(floor) + BAND.pitch / 2) / IMG_W) * 100 : 50;

  return (
    <section ref={root} id="top" className="relative h-[340vh] bg-[var(--ink)] text-white">
      <div className="sticky top-0 h-[100svh] overflow-hidden">
        {/* blurred fill for the sides of the square render */}
        <img src={IMG} alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover scale-125 blur-3xl opacity-60" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_30%,rgba(11,21,32,0.75)_100%)]" />
        <div className="absolute inset-0" style={{ background: `linear-gradient(180deg, rgba(11,21,32,${0.15 + dusk * 0.55}) 0%, rgba(11,21,32,${0.35 + dusk * 0.3}) 100%)` }} />

        {/* the render, sized by height so the whole tower is always in frame */}
        <div
          className="absolute left-1/2 top-1/2 aspect-square h-[100svh] max-w-none will-change-transform"
          style={{
            transform: `translate(-50%, -50%) scale(${1.14 - intro * 0.14}) translateY(${(1 - intro) * 3}%)`,
            maskImage: "linear-gradient(90deg, transparent 0%, #000 16%, #000 84%, transparent 100%)",
            WebkitMaskImage: "linear-gradient(90deg, transparent 0%, #000 16%, #000 84%, transparent 100%)",
          }}
        >
          <img
            src={IMG}
            alt="Highstreet CBD residential tower"
            className="absolute inset-0 h-full w-full select-none"
            draggable={false}
            style={{
              filter: `brightness(${1 - dusk * 0.2}) saturate(${1 - dusk * 0.1}) contrast(${1 + dusk * 0.06})`,
            }}
          />
          {/* blue-hour sky grade (multiply keeps the facade warm) */}
          <div className="absolute inset-0 pointer-events-none mix-blend-multiply" style={{ opacity: dusk, background: "linear-gradient(180deg, #4a6a9a 0%, #8ea5c6 45%, #d8cbb8 80%, #ffffff 100%)" }} />

          {/* floor bands */}
          <svg viewBox={`0 0 ${IMG_W} ${IMG_W}`} className="absolute inset-0 h-full w-full" onMouseLeave={() => setHover(null)} style={{ opacity: p > 0.12 ? 1 : 0, transition: "opacity .6s" }}>
            {Array.from({ length: FLOORS }, (_, i) => i + 1).map((f) => {
              const on = f === floor;
              return (
                <Link key={f} href={`/explore?tower=${TOWER.id}&floor=${f}`}>
                  <rect
                    x={BAND.x0}
                    y={bandTop(f)}
                    width={BAND.x1 - BAND.x0}
                    height={BAND.pitch}
                    className="cursor-pointer"
                    fill={on ? "rgba(226,196,131,0.34)" : "rgba(255,255,255,0)"}
                    stroke={on ? "rgba(240,215,160,0.95)" : "none"}
                    strokeWidth={1.6}
                    style={{ transition: "fill .35s ease, stroke .35s ease" }}
                    onMouseEnter={() => setHover(f)}
                  />
                </Link>
              );
            })}
          </svg>

          {/* residence card, pinned to the highlighted floor */}
          <div
            className="absolute pointer-events-none"
            style={{
              left: `${(BAND.x1 / IMG_W) * 100 + 2.5}%`,
              top: `${cardTop}%`,
              transform: "translateY(-50%)",
              opacity: floor ? 1 : 0,
              transition: "top .55s cubic-bezier(.22,1,.36,1), opacity .4s",
            }}
          >
            <div className="flex items-center">
              <span className="block h-px w-10 bg-[var(--gold-2)]/80" />
              <div className="res-card">
                <div className="flex items-start gap-4">
                  <div>
                    <p className="res-k">Floor</p>
                    <p className="text-5xl font-extralight leading-none tabular-nums tracking-tight">{floor ? String(floor).padStart(2, "0") : ""}</p>
                  </div>
                  <div className="pt-1">
                    <p className="font-display text-xl leading-tight">{TOWER.name}</p>
                    <p className="text-[12px] text-white/70 mt-0.5">
                      {refuge ? "Refuge floor · " : ""}
                      {units.length} residences · {type?.short}
                    </p>
                    <p className="text-[12px] text-white/70">{type ? `${type.carpetSqft.toLocaleString("en-IN")} sq.ft carpet` : ""}</p>
                    <p className={`res-pill ${free ? "" : "res-pill--sold"}`}>{free ? `${free} available` : "Sold out"}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* title */}
        <div
          className="absolute inset-x-0 bottom-0 z-10 mx-auto max-w-7xl px-6 md:px-10 pb-20 md:pb-24 pointer-events-none"
          style={{ opacity: 1 - intro, transform: `translateY(${-intro * 60}px)` }}
        >
          <p className="eyebrow">{PROJECT.sub}</p>
          <h1 className="font-display text-6xl sm:text-8xl md:text-[8.5rem] leading-[0.88] tracking-tight">Highstreet CBD</h1>
          <p className="mt-4 max-w-xl text-white/80">{PROJECT.tagline} · by {PROJECT.by}</p>
        </div>

        {/* hint + progress, like the reference */}
        <div className="absolute bottom-6 left-6 md:left-10 z-10 flex items-center gap-3 text-[10px] tracking-[0.28em] uppercase text-white/75" style={{ opacity: intro }}>
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--gold-2)] animate-pulse" /> Hover a floor to explore · scroll to rise
        </div>
        <div className="absolute right-6 md:right-10 top-1/2 -translate-y-1/2 z-10 hidden md:flex flex-col items-center gap-2 text-[10px] tracking-[0.2em] text-white/60" style={{ opacity: intro }}>
          <span>16</span>
          <span className="relative block h-40 w-px bg-white/20">
            <span className="absolute bottom-0 left-0 w-px bg-[var(--gold-2)]" style={{ height: `${((floor ?? 0) / FLOORS) * 100}%`, transition: "height .5s cubic-bezier(.22,1,.36,1)" }} />
          </span>
          <span>01</span>
        </div>
        <div className="absolute bottom-6 right-6 md:right-10 z-10 flex gap-3 pointer-events-auto" style={{ opacity: intro, pointerEvents: intro > 0.5 ? "auto" : "none" }}>
          <Link href="/explore" className="btn-gold !py-2.5 !px-5 text-xs tracking-[0.18em] uppercase">
            Explore in 3D
          </Link>
        </div>
        <p className="absolute bottom-6 left-1/2 -translate-x-1/2 z-10 text-[10px] tracking-[0.35em] text-white/60" style={{ opacity: 1 - intro }}>
          SCROLL
        </p>
      </div>
    </section>
  );
}
