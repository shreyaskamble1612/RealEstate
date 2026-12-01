import type { Room, Unit, UnitType } from "@/data/project";
import { floorBaseY } from "@/data/project";
import { computeWalls, roomSides, WALL_T, type Seg, type Side } from "../layout";

/** floor level of a unit's interior (ground-floor units sit on a slab above the lawn) */
export function interiorBaseY(unit: Unit) {
  const b = floorBaseY(unit.tower, unit.floor);
  return b < 0.2 ? b + 0.12 : b;
}

/** a doorway between two rooms; (nx, nz) points from room a into room b */
export interface DoorLink {
  a: string;
  b: string;
  x: number;
  z: number;
  nx: number;
  nz: number;
  w: number;
}

export interface Nav {
  t: UnitType;
  segs: Seg[];
  links: DoorLink[];
  entry: { x: number; z: number; yaw: number };
}

const NORMAL: Record<Side, [number, number]> = { z0: [0, -1], z1: [0, 1], x0: [-1, 0], x1: [1, 0] };

export function buildNav(t: UnitType, party: { left: boolean; right: boolean }): Nav {
  const segs = computeWalls(t, party);
  const links: DoorLink[] = [];
  let entry: Nav["entry"] | null = null;
  for (const room of t.rooms) {
    if (room.kind === "balcony") continue;
    const s = roomSides(t, room, segs);
    for (const sd of ["z0", "z1", "x0", "x1"] as Side[]) {
      for (const [lo, hi] of s[sd].doors) {
        const c = (lo + hi) / 2;
        const edge = sd === "z0" ? room.z : sd === "z1" ? room.z + room.d : sd === "x0" ? room.x : room.x + room.w;
        const other = t.rooms.find((o) => {
          if (o === room) return false;
          const oe = sd === "z0" ? o.z + o.d : sd === "z1" ? o.z : sd === "x0" ? o.x + o.w : o.x;
          if (Math.abs(oe - edge) > 1e-3) return false;
          const [a, b] = sd[0] === "z" ? [o.x, o.x + o.w] : [o.z, o.z + o.d];
          return c > a && c < b;
        });
        const [nx, nz] = NORMAL[sd];
        const x = sd[0] === "z" ? c : edge, z = sd[0] === "z" ? edge : c;
        if (!other) {
          // the front door from the common corridor: arrive just inside, facing in
          if (!entry || room.kind === "foyer") entry = { x, z: z + 0.9, yaw: 0 };
          continue;
        }
        if (links.some((l) => Math.abs(l.x - x) < 0.05 && Math.abs(l.z - z) < 0.05)) continue;
        links.push({ a: room.id, b: other.id, x, z, nx, nz, w: hi - lo });
      }
    }
  }
  const first = t.rooms[0];
  return { t, segs, links, entry: entry ?? { x: first.x + first.w / 2, z: first.z + first.d / 2, yaw: 0 } };
}

export function roomAt(t: UnitType, x: number, z: number): Room | null {
  return t.rooms.find((r) => x >= r.x && x <= r.x + r.w && z >= r.z && z <= r.z + r.d) ?? null;
}

/** links that leave room `id`, oriented outward */
export function exitsOf(nav: Nav, id: string) {
  return nav.links
    .filter((l) => l.a === id || l.b === id)
    .map((l) => (l.a === id ? l : { ...l, a: l.b, b: l.a, nx: -l.nx, nz: -l.nz }));
}

/** a good spot to stand in a room: its centre, nudged off the walls */
export function standPoint(r: Room): [number, number] {
  return [r.x + r.w / 2, r.z + r.d / 2];
}

/** waypoints from (x, z) to room `to` (through doorways), ending at `goal` if given */
export function planPath(nav: Nav, x: number, z: number, to: string, goal?: [number, number]): [number, number][] {
  const from = roomAt(nav.t, x, z)?.id;
  const target = nav.t.rooms.find((r) => r.id === to);
  if (!target) return [];
  const end = goal ?? standPoint(target);
  if (!from || from === to) return [end];
  // breadth-first search over the room graph
  const prev = new Map<string, { room: string; link: DoorLink }>();
  const queue = [from];
  const seen = new Set([from]);
  while (queue.length) {
    const cur = queue.shift()!;
    if (cur === to) break;
    for (const l of exitsOf(nav, cur)) {
      if (seen.has(l.b)) continue;
      seen.add(l.b);
      prev.set(l.b, { room: cur, link: l });
      queue.push(l.b);
    }
  }
  if (!prev.has(to)) return [end];
  const hops: DoorLink[] = [];
  for (let r = to; r !== from; r = prev.get(r)!.room) hops.unshift(prev.get(r)!.link);
  const pts: [number, number][] = [];
  for (const l of hops) {
    pts.push([l.x - l.nx * 0.55, l.z - l.nz * 0.55], [l.x, l.z], [l.x + l.nx * 0.6, l.z + l.nz * 0.6]);
  }
  pts.push(end);
  return pts;
}

/** keep a walker of radius R out of the walls and inside the unit */
export function collide(nav: Nav, x: number, z: number, R = 0.24): [number, number] {
  const half = WALL_T / 2;
  for (let pass = 0; pass < 2; pass++) {
    for (const s of nav.segs) {
      const ax = s.x1 + s.nx * half, az = s.z1 + s.nz * half;
      const bx = s.x2 + s.nx * half, bz = s.z2 + s.nz * half;
      const dx = bx - ax, dz = bz - az;
      const L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
      const px = ax + dx * t, pz = az + dz * t;
      const ex = x - px, ez = z - pz;
      const d = Math.hypot(ex, ez);
      const min = R + half;
      if (d < min) {
        if (d < 1e-5) {
          x += s.nx * min;
          z += s.nz * min;
        } else {
          x = px + (ex / d) * min;
          z = pz + (ez / d) * min;
        }
      }
    }
  }
  return [Math.min(nav.t.width - R, Math.max(R, x)), Math.min(nav.t.depth - R, Math.max(R, z))];
}
