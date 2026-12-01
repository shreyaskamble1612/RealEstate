"use client";
import { useMemo } from "react";
import { TOWERS, getUnit, partyWalls } from "@/data/project";
import { useExplorer } from "../store";
import { buildNav, exitsOf } from "./nav";

function Pad({ k, label, className = "" }: { k: string; label: string; className?: string }) {
  const setWalkKey = useExplorer((s) => s.setWalkKey);
  const on = useExplorer((s) => !!s.walkKeys[k]);
  const press = (down: boolean) => (e: React.PointerEvent) => {
    e.preventDefault();
    setWalkKey(k, down);
  };
  return (
    <button
      aria-label={label}
      onPointerDown={press(true)}
      onPointerUp={press(false)}
      onPointerLeave={press(false)}
      onPointerCancel={press(false)}
      className={`walk-pad ${on ? "is-on" : ""} ${className}`}
    >
      {label}
    </button>
  );
}

export function WalkHud() {
  const towerId = useExplorer((s) => s.towerId);
  const floor = useExplorer((s) => s.floor);
  const unitPos = useExplorer((s) => s.unitPos);
  const walkRoom = useExplorer((s) => s.walkRoom);
  const setView = useExplorer((s) => s.setView);
  const t = TOWERS.find((x) => x.id === towerId);
  const unit = t && floor !== null && unitPos !== null ? getUnit(t, floor, unitPos) : null;
  const nav = useMemo(() => (unit && t ? buildNav(unit.type, partyWalls(t, unit.pos)) : null), [unit?.type, t, unit?.pos]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!unit || !nav) return null;
  const here = unit.type.rooms.find((r) => r.id === walkRoom);
  const exits = walkRoom ? exitsOf(nav, walkRoom) : [];
  const name = (id: string) => unit.type.rooms.find((r) => r.id === id)?.name ?? id;

  return (
    <>
      {/* where am I + where can I go */}
      <div className="absolute z-20 left-1/2 -translate-x-1/2 bottom-16 md:bottom-16 flex flex-col items-center gap-2 pointer-events-none">
        <div className="rounded-full bg-black/60 backdrop-blur px-4 py-1.5 text-sm text-white shadow-lg">
          <span className="text-[var(--gold)]">●</span> You are in <strong>{here?.name ?? "the corridor"}</strong>
        </div>
        {exits.length > 0 && (
          <div className="flex flex-wrap justify-center gap-1.5 pointer-events-auto max-w-[90vw]">
            {exits.map((l) => (
              <button key={`${l.x}${l.z}`} onClick={() => setView("walk", l.b)} className="walk-go">
                {name(l.b)} ›
              </button>
            ))}
          </div>
        )}
      </div>
      {/* gamepad-style controls */}
      <div className="absolute z-20 right-4 bottom-16 grid grid-cols-3 gap-1.5 select-none" style={{ touchAction: "none" }}>
        <span />
        <Pad k="f" label="▲" />
        <span />
        <Pad k="tl" label="⟲" />
        <Pad k="b" label="▼" />
        <Pad k="tr" label="⟳" />
        <Pad k="l" label="◀" className="text-xs" />
        <Pad k="run" label="RUN" className="text-[10px] tracking-widest" />
        <Pad k="r" label="▶" className="text-xs" />
      </div>
    </>
  );
}
