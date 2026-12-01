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
        if (e.axis === "x") segs.push({ x1: a, z1: e.at, x2: b, z2: e.at, kind, nx: e.nx, nz: e.nz });
        else segs.push({ x1: e.at, z1: a, x2: e.at, z2: b, kind, nx: e.nx, nz: e.nz });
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
