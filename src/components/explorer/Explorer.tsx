"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  TOWERS,
  floorLabel,
  floorList,
  formatPrice,
  getUnit,
  unitsOnFloor,
  unitCount,
  RENDERS,
  HOTSPOTS,
  type Status,
} from "@/data/project";
import { useShallow } from "zustand/react/shallow";
import { useExplorer, type ViewMode } from "./store";
import { FloorPlan2D } from "../FloorPlan2D";
import { CompassHud, landmarksToward, fmtDist } from "./CompassHud";
import { WalkHud } from "./walk/WalkHud";
import { realBearingOfModelDir, toReal, compass8Name } from "./world/geo";
import { unitToWorld } from "@/data/project";

const PRESET_LIST: [string, string][] = [
  ["aerial", "Aerial"],
  ["front", "Front view"],
  ["entrance", "Entrance gate"],
  ["driveway", "Driveway"],
  ["commercialEntry", "Commercial entry"],
  ["courtyard", "Courtyard"],
  ["clubhouse", "Clubhouse"],
];

const Scene = dynamic(() => import("./Scene"), {
  ssr: false,
  loading: () => (
    <div className="absolute inset-0 grid place-items-center bg-[var(--ink)] text-[var(--gold)] tracking-[0.3em] text-xs">LOADING TOWNSHIP…</div>
  ),
});

const STATUS: Record<Status, { label: string; cls: string }> = {
  available: { label: "Available", cls: "bg-emerald-600" },
  booked: { label: "Booked", cls: "bg-rose-700" },
  hold: { label: "On hold", cls: "bg-amber-500" },
};

const VIEWS: { id: ViewMode; label: string; hint: string }[] = [
  { id: "dollhouse", label: "Dollhouse", hint: "Drag to orbit · scroll to zoom" },
  { id: "walk", label: "Walkthrough", hint: "W A S D to walk · drag to look · click the floor to move · E open / unlock doors & wardrobes · C curtains · Shift run · Esc exit" },
  { id: "balcony", label: "Balcony view", hint: "Drag to look around the real view from this floor" },
  { id: "outside", label: "Outside view", hint: "See where this home sits on the tower" },
];

function Breadcrumb() {
  const { level, towerId, floor, unitPos, goSite, goTower, goFloor } = useExplorer(useShallow((s) => ({ level: s.level, towerId: s.towerId, floor: s.floor, unitPos: s.unitPos, goSite: s.goSite, goTower: s.goTower, goFloor: s.goFloor })));
  const t = TOWERS.find((x) => x.id === towerId);
  const crumbs: { label: string; on?: () => void }[] = [{ label: "Township", on: goSite }];
  if (t) crumbs.push({ label: t.name, on: () => goTower(t.id) });
  if (t && floor !== null) crumbs.push({ label: floorLabel(t, floor), on: () => goFloor(floor) });
  if (t && floor !== null && unitPos !== null) crumbs.push({ label: getUnit(t, floor, unitPos).id });
  return (
    <nav className="flex items-center gap-1 text-[13px] overflow-x-auto whitespace-nowrap">
      {crumbs.map((c, i) => (
        <span key={i} className="flex items-center gap-1">
          {i > 0 && <span className="text-white/30">/</span>}
          <button
            onClick={c.on}
            disabled={i === crumbs.length - 1}
            className={i === crumbs.length - 1 ? "text-[var(--gold)] font-medium" : "text-white/70 hover:text-white"}
          >
            {c.label}
          </button>
        </span>
      ))}
      <span className="sr-only">{level}</span>
    </nav>
  );
}

function SitePanel() {
  const { goTower, hoverTower, setHoverTower } = useExplorer(useShallow((s) => ({ goTower: s.goTower, hoverTower: s.hoverTower, setHoverTower: s.setHoverTower })));
  return (
    <>
      <button onClick={() => useExplorer.getState().setPhoto({ src: RENDERS.aerialDay, title: "Highstreet CBD – township aerial" })} className="block w-full mb-3 overflow-hidden rounded-xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={RENDERS.aerialDay} alt="Highstreet CBD aerial render" className="w-full h-28 object-cover hover:scale-105 transition" />
      </button>
      <p className="eyebrow">9-acre township · Kolhapur</p>
      <h2 className="panel-title">Choose a building</h2>
      <p className="text-sm text-white/60 mb-4">Click any tower in 3D or pick one below to see its floors.</p>
      <ul className="space-y-2">
        {TOWERS.map((t) => {
          const avail = floorList(t).reduce((n, f) => n + unitsOnFloor(t, f).filter((u) => u.status === "available").length, 0);
          return (
            <li key={t.id}>
              <button
                onClick={() => goTower(t.id)}
                onMouseEnter={() => setHoverTower(t.id)}
                onMouseLeave={() => setHoverTower(null)}
                className={`card w-full text-left ${hoverTower === t.id ? "card-hover" : ""}`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <strong className="text-[15px]">{t.name}</strong>
                  <span className="text-[11px] uppercase tracking-wider text-[var(--gold)]">{t.use}</span>
                </div>
                <p className="text-xs text-white/60 mt-1">{t.tagline}</p>
                <p className="text-xs text-white/45 mt-2">
                  {floorList(t).length} floors · {avail} units available
                </p>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="eyebrow mt-5">Amenities · tap to view render</p>
      <div className="grid grid-cols-3 gap-1.5">
        {HOTSPOTS.map((h) => (
          <button key={h.name} onClick={() => useExplorer.getState().setPhoto({ src: h.image, title: h.name })} className="group relative overflow-hidden rounded-lg aspect-[4/3]" title={h.name}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={h.image} alt={h.name} className="h-full w-full object-cover group-hover:scale-110 transition" />
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-1.5 pb-1 pt-3 text-[9px] leading-tight text-left">{h.name}</span>
          </button>
        ))}
      </div>
    </>
  );
}

function TowerPanel() {
  const { towerId, goFloor, hoverFloor, setHoverFloor } = useExplorer(useShallow((s) => ({ towerId: s.towerId, goFloor: s.goFloor, hoverFloor: s.hoverFloor, setHoverFloor: s.setHoverFloor })));
  const t = TOWERS.find((x) => x.id === towerId)!;
  const floors = [...floorList(t)].reverse();
  return (
    <>
      <button onClick={() => useExplorer.getState().setPhoto({ src: t.image, title: t.name })} className="block w-full mb-3 overflow-hidden rounded-xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={t.image} alt={t.name} className="w-full h-28 object-cover hover:scale-105 transition" />
      </button>
      <p className="eyebrow">{t.use} · faces {t.facing}</p>
      <h2 className="panel-title">{t.name}</h2>
      <p className="text-sm text-white/60 mb-4">Hover a floor on the tower and click to step inside.</p>
      <ul className="space-y-1 max-h-[52vh] overflow-y-auto pr-1">
        {floors.map((f) => {
          const units = unitsOnFloor(t, f);
          return (
            <li key={f}>
              <button
                onClick={() => goFloor(f)}
                onMouseEnter={() => setHoverFloor(f)}
                onMouseLeave={() => setHoverFloor(null)}
                className={`w-full flex items-center justify-between rounded-md px-3 py-2 text-sm transition ${hoverFloor === f ? "bg-[var(--gold)]/20 text-white" : "hover:bg-white/5 text-white/80"}`}
              >
                <span>
                  {floorLabel(t, f)} <span className="text-white/40 text-xs ml-1">{units[0].type.short}</span>
                </span>
                <span className="flex gap-1">
                  {units.map((u) => (
                    <span key={u.id} className={`h-2 w-2 rounded-full ${STATUS[u.status].cls}`} title={`${u.id}: ${STATUS[u.status].label}`} />
                  ))}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function FloorPanel() {
  const { towerId, floor, goUnit, hoverUnit, setHoverUnit } = useExplorer(useShallow((s) => ({ towerId: s.towerId, floor: s.floor, goUnit: s.goUnit, hoverUnit: s.hoverUnit, setHoverUnit: s.setHoverUnit })));
  const t = TOWERS.find((x) => x.id === towerId)!;
  const units = unitsOnFloor(t, floor!);
  return (
    <>
      <p className="eyebrow">{t.name}</p>
      <h2 className="panel-title">{floorLabel(t, floor!)}</h2>
      <p className="text-sm text-white/60 mb-4">The floor is cut open so you can see every home on it. Pick one to enter.</p>
      <ul className="space-y-2">
        {units.map((u) => (
          <li key={u.id}>
            <button
              onClick={() => goUnit(u.pos)}
              onMouseEnter={() => setHoverUnit(u.pos)}
              onMouseLeave={() => setHoverUnit(null)}
              className={`card w-full text-left ${hoverUnit === u.pos ? "card-hover" : ""}`}
            >
              <div className="flex items-center justify-between">
                <strong>{u.id}</strong>
                <span className={`text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full text-white ${STATUS[u.status].cls}`}>{STATUS[u.status].label}</span>
              </div>
              <p className="text-xs text-white/60 mt-1">
                {u.type.label} · {u.type.carpetSqft} sq.ft carpet
              </p>
              <p className="text-xs text-white/45 mt-1">
                Faces {u.facing} · {formatPrice(u.price)}
              </p>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function UnitPanel() {
  const { towerId, floor, unitPos, view, roomId, setView, walkRoom, walkPos } = useExplorer(useShallow((s) => ({ towerId: s.towerId, floor: s.floor, unitPos: s.unitPos, view: s.view, roomId: s.roomId, setView: s.setView, walkRoom: s.walkRoom, walkPos: s.walkPos })));
  const t = TOWERS.find((x) => x.id === towerId)!;
  const u = getUnit(t, floor!, unitPos!);
  // real compass direction the home's balconies open to, and what lies that way
  const c0 = unitToWorld(u, u.type.width / 2, 0, u.type.depth / 2);
  const c1 = unitToWorld(u, u.type.width / 2, 0, u.type.depth / 2 + 1);
  const faceDeg = Math.round(realBearingOfModelDir(c1[0] - c0[0], c1[2] - c0[2]));
  const sees = landmarksToward(toReal(c0[0], c0[2]), faceDeg, 50).slice(0, 5);
  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="eyebrow">
            {t.name} · {floorLabel(t, u.floor)}
          </p>
          <h2 className="panel-title">{u.id}</h2>
        </div>
        <span className={`mt-1 text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full text-white ${STATUS[u.status].cls}`}>{STATUS[u.status].label}</span>
      </div>
      <p className="text-sm text-white/70">{u.type.label}</p>
      <dl className="grid grid-cols-3 gap-2 my-4 text-center">
        <div className="stat"><dt>Carpet</dt><dd>{u.type.carpetSqft}</dd></div>
        <div className="stat"><dt>Super</dt><dd>{u.type.superSqft}</dd></div>
        <div className="stat"><dt>Price</dt><dd>{formatPrice(u.price)}</dd></div>
      </dl>
      <div className="rounded-lg bg-white/5 px-3 py-2 mb-3 text-xs">
        <p>
          Balcony faces <strong className="text-[var(--gold)]">{compass8Name(faceDeg)}</strong> ({faceDeg}°) · {floorLabel(t, u.floor)} at about {Math.round(c0[1])} m
        </p>
        {sees.length > 0 && (
          <p className="text-white/60 mt-1">
            View toward: {sees.map((l) => `${l.name} (${fmtDist(l.d)})`).join(", ")}
          </p>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2 mb-4">
        {VIEWS.map((v) => (
          <button key={v.id} onClick={() => setView(v.id)} className={`view-btn ${view === v.id ? "is-active" : ""}`}>
            {v.label}
          </button>
        ))}
      </div>
      <div className="rounded-lg bg-[#faf7f1] p-2">
        <FloorPlan2D type={u.type} activeRoom={view === "walk" ? walkRoom : roomId} marker={view === "walk" ? walkPos : null} onRoom={(id) => setView(view === "dollhouse" ? "dollhouse" : "walk", id)} />
      </div>
      <p className="text-[11px] text-white/45 mt-2">Click a room on the plan to {view === "dollhouse" ? "highlight it" : "walk into it"}.</p>
      <div className="flex flex-wrap gap-1.5 mt-3">
        {u.type.rooms.map((r) => (
          <button key={r.id} onClick={() => setView("walk", r.id)} className={`chip ${roomId === r.id && view === "walk" ? "is-active" : ""}`}>
            {r.name}
          </button>
        ))}
      </div>
      <Link href={`/?unit=${u.id}#enquire`} className="btn-gold w-full mt-5 justify-center">
        Enquire about {u.id}
      </Link>
      <p className="text-[11px] text-white/40 mt-2">Faces {u.facing}. Layout, areas and prices are indicative.</p>
    </>
  );
}

export default function Explorer() {
  const [panelOpen, setPanelOpen] = useState(true);
  // subscribe only to what this component shows (the compass updates the store many times a second)
  const s = useExplorer(useShallow((st) => ({ back: st.back, goFloor: st.goFloor, goTower: st.goTower, goUnit: st.goUnit, level: st.level, photo: st.photo, preset: st.preset, setPhoto: st.setPhoto, setPreset: st.setPreset, setTime: st.setTime, time: st.time, view: st.view })));

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const tw = q.get("tower");
    if (tw && TOWERS.some((t) => t.id === tw)) {
      s.goTower(tw);
      const f = q.get("floor");
      if (f !== null) {
        s.goFloor(Number(f));
        const p = Number(q.get("unit"));
        const tt = TOWERS.find((t) => t.id === tw)!;
        if (p >= 1 && p <= unitCount(tt)) {
          s.goUnit(p);
          // share links (/tour/<id>) open straight into the walkthrough
          if (q.get("view") === "walk") useExplorer.getState().setView("walk");
        }
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const st = useExplorer.getState();
      if (st.photo) st.setPhoto(null);
      else st.back();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hint =
    s.level === "site"
      ? "Drag to orbit · scroll to zoom · click a tower"
      : s.level === "tower"
        ? "Hover a floor · click to enter it"
        : s.level === "floor"
          ? "Click a home to step inside"
          : VIEWS.find((v) => v.id === s.view)!.hint;

  return (
    <div className="fixed inset-0 bg-[var(--ink)] text-white">
      <div className="absolute inset-0">
        <Scene />
      </div>

      {/* top bar */}
      <header className="absolute top-0 inset-x-0 z-20 flex items-center gap-4 px-4 md:px-6 py-3 bg-gradient-to-b from-black/60 to-transparent">
        <Link href="/" className="font-display text-xl tracking-wide shrink-0">
          Highstreet <span className="text-[var(--gold)]">CBD</span>
        </Link>
        <div className="min-w-0 flex-1">
          <Breadcrumb />
        </div>
        <div className="hidden sm:flex rounded-full bg-black/40 backdrop-blur p-1 text-xs">
          {(["day", "sunset", "night"] as const).map((t) => (
            <button key={t} onClick={() => s.setTime(t)} className={`px-3 py-1 rounded-full capitalize ${s.time === t ? "bg-[var(--gold)] text-black" : "text-white/70"}`}>
              {t}
            </button>
          ))}
        </div>
        {s.level !== "site" && (
          <button onClick={s.back} className="rounded-full border border-white/25 px-4 py-1.5 text-sm hover:bg-white/10 shrink-0">
            ← Back
          </button>
        )}
      </header>

      {/* side panel — can be minimised to a small pill so the 3D view is unobstructed */}
      {panelOpen ? (
        <aside className="panel absolute z-20 left-3 right-3 bottom-3 md:right-auto md:left-5 md:top-20 md:bottom-auto md:w-[340px] max-h-[46vh] md:max-h-[calc(100vh-8rem)] overflow-y-auto">
          <button
            onClick={() => setPanelOpen(false)}
            title="Minimise panel"
            aria-label="Minimise panel"
            className="sticky top-0 float-right -mt-1 -mr-1 z-10 grid h-8 w-8 place-items-center rounded-full bg-black/50 text-white/80 backdrop-blur hover:bg-white/15 hover:text-white"
          >
            <span className="text-lg leading-none">–</span>
          </button>
          {s.level === "site" && <SitePanel />}
          {s.level === "tower" && <TowerPanel />}
          {s.level === "floor" && <FloorPanel />}
          {s.level === "unit" && <UnitPanel />}
        </aside>
      ) : (
        <button
          onClick={() => setPanelOpen(true)}
          aria-label="Show details panel"
          className="absolute z-20 left-3 bottom-3 md:left-5 md:top-20 md:bottom-auto flex items-center gap-2 rounded-full bg-black/55 backdrop-blur border border-white/15 px-4 py-2 text-sm text-white/90 hover:bg-black/70"
        >
          <span className="text-[var(--gold)]">☰</span> Details
        </button>
      )}

      {/* camera presets (match the walkthrough shots) */}
      {s.level === "site" && (
        <div className="absolute z-20 top-16 left-1/2 -translate-x-1/2 md:left-auto md:translate-x-0 md:right-5 flex flex-wrap justify-center gap-1 rounded-2xl bg-black/45 backdrop-blur p-1 text-xs max-w-[92vw]">
          {PRESET_LIST.map(([id, label]) => (
            <button key={id} onClick={() => s.setPreset(id)} className={`px-3 py-1.5 rounded-xl ${s.preset === id ? "bg-[var(--gold)] text-black" : "text-white/80 hover:bg-white/10"}`}>
              {label}
            </button>
          ))}
        </div>
      )}

      <CompassHud />
      {s.level === "unit" && s.view === "walk" && <WalkHud />}

      {/* render lightbox */}
      {s.photo && (
        <div className="absolute inset-0 z-50 bg-black/80 backdrop-blur-sm grid place-items-center p-4" onClick={() => s.setPhoto(null)}>
          <figure className="max-w-5xl w-full" onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.photo.src} alt={s.photo.title} className="w-full rounded-xl shadow-2xl" />
            <figcaption className="mt-3 flex items-center justify-between text-sm text-white/80">
              <span>{s.photo.title} · from the official walkthrough</span>
              <button onClick={() => s.setPhoto(null)} className="rounded-full border border-white/30 px-4 py-1">Close ✕</button>
            </figcaption>
          </figure>
        </div>
      )}

      {/* legend + hint */}
      <div className="hidden md:flex absolute z-20 bottom-5 right-5 items-center gap-4 rounded-full bg-black/50 backdrop-blur px-4 py-2 text-xs text-white/75">
        {(Object.keys(STATUS) as Status[]).map((k) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${STATUS[k].cls}`} /> {STATUS[k].label}
          </span>
        ))}
      </div>
      <div className="hidden md:block absolute z-20 bottom-5 left-1/2 -translate-x-1/2 rounded-full bg-black/50 backdrop-blur px-4 py-2 text-xs text-white/80">{hint}</div>
    </div>
  );
}
