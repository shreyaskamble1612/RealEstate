"use client";
import type { UnitType } from "@/data/project";

const FILL: Record<string, string> = {
  living: "#efe2cf",
  bedroom: "#f3e9da",
  master: "#ecdcc4",
  kitchen: "#e7e9eb",
  bath: "#dfe8ee",
  foyer: "#f1ece4",
  balcony: "#e3efe0",
  utility: "#e9e7e3",
  office: "#e8eaed",
  cabin: "#efe2cf",
  conference: "#ecdcc4",
  pantry: "#e7e9eb",
  showroom: "#f4f1ea",
  storage: "#e5e3df",
  dining: "#efe2cf",
  passage: "#f1ece4",
  walkin: "#ecdcc4",
};

const ft = (m: number) => {
  const f = m * 3.28084;
  const feet = Math.floor(f);
  const inch = Math.round((f - feet) * 12);
  return `${feet}'${inch}"`;
};

export function FloorPlan2D({
  type,
  activeRoom,
  onRoom,
  compact = false,
  marker,
}: {
  type: UnitType;
  activeRoom?: string | null;
  onRoom?: (id: string) => void;
  compact?: boolean;
  /** "you are here" dot with a view cone (walkthrough) */
  marker?: { x: number; z: number; yaw: number } | null;
}) {
  const pad = 0.6;
  const W = type.width, D = type.depth;
  return (
    <svg viewBox={`${-pad} ${-pad} ${W + pad * 2} ${D + pad * 2 + 0.9}`} className="w-full h-auto select-none" role="img" aria-label={`${type.label} floor plan`}>
      <defs>
        <pattern id="hatch" width="0.4" height="0.4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="0.4" stroke="#9fb89a" strokeWidth="0.06" />
        </pattern>
      </defs>
      {!type.plan && <rect x={0} y={0} width={W} height={D} fill="none" stroke="#2b2b2b" strokeWidth={0.22} />}
      {type.plan?.voids.map((v, i) => <rect key={`v${i}`} x={v.x} y={v.z} width={v.w} height={v.d} fill="#d4d0c8" stroke="#3a3a3a" strokeWidth={0.1} />)}
      {type.plan?.entry && (() => {
        const e = type.rooms.find((q) => q.id === type.plan!.entry.room);
        if (!e) return null;
        const side = type.plan!.entry.side ?? "z0";
        if (side === "x0" || side === "x1") {
          const z = type.plan!.entry.at ?? e.z + e.d / 2;
          const x = side === "x0" ? e.x : e.x + e.w;
          const s = side === "x0" ? -1 : 1;
          return <path d={`M${x + s * 0.45} ${z - 0.35} L${x + s * 0.45} ${z + 0.35} L${x + s * 0.05} ${z} Z`} fill="#c8962e" />;
        }
        const x = type.plan!.entry.at ?? e.x + e.w / 2;
        return <path d={`M${x - 0.35} ${e.z - 0.45} L${x + 0.35} ${e.z - 0.45} L${x} ${e.z - 0.05} Z`} fill="#c8962e" />;
      })()}
      {type.rooms.map((r) => {
        const active = activeRoom === r.id;
        return (
          <g key={r.id} onClick={() => onRoom?.(r.id)} style={{ cursor: onRoom ? "pointer" : "default" }}>
            <rect
              x={r.x}
              y={r.z}
              width={r.w}
              height={r.d}
              fill={active ? "#e8c77a" : FILL[r.kind]}
              stroke="#3a3a3a"
              strokeWidth={r.kind === "balcony" ? 0.05 : 0.1}
            />
            {r.kind === "balcony" && <rect x={r.x} y={r.z} width={r.w} height={r.d} fill="url(#hatch)" pointerEvents="none" />}
            <text x={r.x + r.w / 2} y={r.z + r.d / 2 - (compact ? 0 : 0.15)} textAnchor="middle" fontSize={Math.min(0.42, r.w / 7)} fontWeight={600} fill="#2a2620" pointerEvents="none">
              {r.name}
            </text>
            {!compact && r.d > 1.4 && (
              <text x={r.x + r.w / 2} y={r.z + r.d / 2 + 0.42} textAnchor="middle" fontSize={Math.min(0.32, r.w / 9)} fill="#6b6357" pointerEvents="none">
                {ft(r.w)} × {ft(r.d)}
              </text>
            )}
          </g>
        );
      })}
      {marker && (
        <g transform={`translate(${marker.x} ${marker.z}) rotate(${(-marker.yaw * 180) / Math.PI})`} pointerEvents="none">
          <path d="M0 0 L-0.75 1.7 A1.85 1.85 0 0 0 0.75 1.7 Z" fill="#c8962e" opacity={0.35} />
          <circle r={0.26} fill="#c8962e" stroke="#fff" strokeWidth={0.08} />
        </g>
      )}
      <text x={W / 2} y={-0.18} textAnchor="middle" fontSize={0.32} fill="#7a7368">
        ENTRY · CORRIDOR
      </text>
      <text x={W / 2} y={D + 0.75} textAnchor="middle" fontSize={0.32} fill="#7a7368">
        ▼ VIEW SIDE
      </text>
    </svg>
  );
}
