import type { Room, RoomKind, UnitType } from "@/data/project";

export const WALL_H = 2.9;
export const WALL_T = 0.12;

export type SegKind = "solid" | "window" | "railing";
export interface Seg {
  /** start & end on the room edge (unit-local) */
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  kind: SegKind;
  /** inward normal of the room, used to inset the wall */
  nx: number;
  nz: number;
  /** id of the room this wall piece belongs to */
  room: string;
}

const HUBS: RoomKind[] = ["living", "foyer", "office", "showroom"];
const SLEEP: RoomKind[] = ["bedroom", "master"];
const EPS = 1e-3;

function allowDoor(a: Room, b: Room) {
  if (a.kind === "balcony" && b.kind === "balcony") return false;
  if (a.kind === "bath" && b.kind === "bath") return false;
  if (HUBS.includes(a.kind) || HUBS.includes(b.kind)) return true;
  const pair = (p: RoomKind[], q: RoomKind[]) => (p.includes(a.kind) && q.includes(b.kind)) || (p.includes(b.kind) && q.includes(a.kind));
  if (pair(SLEEP, ["bath"])) return true;
  if (pair(SLEEP, ["balcony"])) return true;
  if (pair(["kitchen"], ["utility"])) return true;
  if (pair(["cabin", "conference"], ["balcony"])) return true;
  return false;
}

interface Edge {
  axis: "x" | "z"; // edge runs along this axis
  at: number; // fixed coordinate
  from: number;
  to: number;
  nx: number;
  nz: number;
}

function edgesOf(r: Room): Edge[] {
  return [
    { axis: "x", at: r.z, from: r.x, to: r.x + r.w, nx: 0, nz: 1 },
    { axis: "x", at: r.z + r.d, from: r.x, to: r.x + r.w, nx: 0, nz: -1 },
    { axis: "z", at: r.x, from: r.z, to: r.z + r.d, nx: 1, nz: 0 },
    { axis: "z", at: r.x + r.w, from: r.z, to: r.z + r.d, nx: -1, nz: 0 },
  ];
}

function cut(from: number, to: number, gaps: [number, number][]): [number, number][] {
  const sorted = gaps.map(([a, b]) => [Math.max(a, from), Math.min(b, to)] as [number, number]).filter(([a, b]) => b > a).sort((p, q) => p[0] - q[0]);
  const out: [number, number][] = [];
  let cur = from;
  for (const [a, b] of sorted) {
    if (a > cur + EPS) out.push([cur, a]);
    cur = Math.max(cur, b);
  }
  if (to > cur + EPS) out.push([cur, to]);
  return out;
}

/**
 * party: which unit-local sides touch a neighbouring unit (solid wall, no windows)
 */
export function computeWalls(t: UnitType, party: { left: boolean; right: boolean }): Seg[] {
  const segs: Seg[] = [];
  const W = t.width;
  const D = t.depth;

  for (const room of t.rooms) {
    for (const e of edgesOf(room)) {
      const isBoundaryZ0 = e.axis === "x" && Math.abs(e.at) < EPS;
      const isBoundaryZD = e.axis === "x" && Math.abs(e.at - D) < EPS;
      const isBoundaryX0 = e.axis === "z" && Math.abs(e.at) < EPS;
      const isBoundaryXW = e.axis === "z" && Math.abs(e.at - W) < EPS;
      const push = (a: number, b: number, kind: SegKind) => {
        if (e.axis === "x") segs.push({ x1: a, z1: e.at, x2: b, z2: e.at, kind, nx: e.nx, nz: e.nz, room: room.id });
        else segs.push({ x1: e.at, z1: a, x2: e.at, z2: b, kind, nx: e.nx, nz: e.nz, room: room.id });
      };

      if (isBoundaryZ0 || isBoundaryZD || isBoundaryX0 || isBoundaryXW) {
        let kind: SegKind = "window";
        if (isBoundaryZ0) kind = "solid";
        else if ((isBoundaryX0 && party.left) || (isBoundaryXW && party.right)) kind = "solid";
        if (room.kind === "balcony" && kind !== "solid") kind = "railing";
        if (room.kind === "bath" && kind === "window") kind = "solid";
        const gaps: [number, number][] = [];
        if (isBoundaryZ0 && (room.kind === "foyer" || (t.commercial && room.kind !== "bath" && room.kind !== "storage" && room.kind !== "cabin" && room.kind !== "pantry"))) {
          const c = (e.from + e.to) / 2;
          gaps.push([c - 0.55, c + 0.55]);
        }
        for (const [a, b] of cut(e.from, e.to, gaps)) push(a, b, kind);
        continue;
      }

      // interior edge: look for neighbours
      const gaps: [number, number][] = [];
      let glazed = false;
      for (const other of t.rooms) {
        if (other === room) continue;
        for (const oe of edgesOf(other)) {
          if (oe.axis !== e.axis || Math.abs(oe.at - e.at) > EPS || oe.nx === e.nx && oe.nz === e.nz) continue;
          const a = Math.max(e.from, oe.from);
          const b = Math.min(e.to, oe.to);
          if (b - a < 0.3) continue;
          if (other.kind === "balcony" || room.kind === "balcony") glazed = true;
          if (b - a >= 1.2 && allowDoor(room, other)) {
            const big = other.kind === "balcony" || room.kind === "balcony";
            const half = big ? Math.min(1.1, (b - a) / 2 - 0.25) : 0.45;
            const c = (a + b) / 2;
            gaps.push([c - half, c + half]);
          }
        }
      }
      // the balcony side of a balcony/room edge is drawn by the room, skip
      if (room.kind === "balcony") continue;
      for (const [a, b] of cut(e.from, e.to, gaps)) push(a, b, glazed ? "window" : "solid");
    }
  }
  return segs;
}

export function roomCenter(r: Room) {
  return { x: r.x + r.w / 2, z: r.z + r.d / 2 };
}

export function mainBalcony(t: UnitType) {
  return t.rooms.find((r) => r.id === "bal") ?? t.rooms.find((r) => r.kind === "balcony") ?? t.rooms[t.rooms.length - 1];
}

export function livingRoom(t: UnitType) {
  return t.rooms.find((r) => ["living", "office", "showroom"].includes(r.kind)) ?? t.rooms[0];
}

/* ------------------------------------------------------------------ per-room wall info for furniture placement */

export type Side = "z0" | "z1" | "x0" | "x1";
export interface SideInfo {
  side: Side;
  from: number;
  to: number;
  /** openings (doors / balcony doors) along this side */
  doors: [number, number][];
  /** glazed stretches (windows / railings) */
  glass: [number, number][];
}

/** for each side of a room: where the doors and windows are (from the generated walls) */
export function roomSides(t: UnitType, room: Room, segs: Seg[]): Record<Side, SideInfo> {
  const mine = segs.filter((s) => s.room === room.id);
  const make = (side: Side): SideInfo => {
    const along = side === "z0" || side === "z1";
    const from = along ? room.x : room.z;
    const to = along ? room.x + room.w : room.z + room.d;
    const n = side === "z0" ? [0, 1] : side === "z1" ? [0, -1] : side === "x0" ? [1, 0] : [-1, 0];
    const parts = mine
      .filter((s) => s.nx === n[0] && s.nz === n[1])
      .map((s) => ({ a: along ? Math.min(s.x1, s.x2) : Math.min(s.z1, s.z2), b: along ? Math.max(s.x1, s.x2) : Math.max(s.z1, s.z2), kind: s.kind }));
    const glass = parts.filter((p) => p.kind !== "solid").map((p) => [p.a, p.b] as [number, number]);
    const covered = parts.map((p) => [p.a, p.b] as [number, number]);
    const doors = room.kind === "balcony" ? [] : cut(from, to, covered).filter(([a, b]) => b - a > 0.3);
    return { side, from, to, doors, glass };
  };
  return { z0: make("z0"), z1: make("z1"), x0: make("x0"), x1: make("x1") };
}

const overlaps = (a: number, b: number, list: [number, number][], pad: number) => list.some(([c, d]) => a < d + pad && b > c - pad);

/** centre of a free stretch of `len` along a side (avoids doors, optionally windows), nearest to `prefer` */
export function freeSpot(s: SideInfo, len: number, opts: { avoidGlass?: boolean; prefer?: number } = {}): number | null {
  const lo = s.from + 0.15 + len / 2, hi = s.to - 0.15 - len / 2;
  if (hi < lo) return null;
  const prefer = opts.prefer ?? (s.from + s.to) / 2;
  let best: number | null = null;
  for (let c = lo; c <= hi + 1e-6; c += 0.05) {
    if (overlaps(c - len / 2, c + len / 2, s.doors, 0.12)) continue;
    if (opts.avoidGlass && overlaps(c - len / 2, c + len / 2, s.glass, 0)) continue;
    if (best === null || Math.abs(c - prefer) < Math.abs(best - prefer)) best = c;
  }
  return best;
}

/** length of solid, door-free wall on a side */
export function solidLength(s: SideInfo) {
  let L = s.to - s.from;
  for (const [a, b] of [...s.doors, ...s.glass]) L -= b - a;
  return L;
}
