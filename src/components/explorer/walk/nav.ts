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

/** furniture footprint in unit-local metres: [x0, z0, x1, z1] */
export type Box = [number, number, number, number];

export interface Nav {
  t: UnitType;
  segs: Seg[];
  links: DoorLink[];
  entry: { x: number; z: number; yaw: number };
  /** furniture, read from the 3D scene (filled in by the walk controller) */
  obstacles: Box[];
  /** open door leaves: thin, standing in the doorway edge, so routes keep only body clearance from them */
  leaves: Box[];
  /** cached walkability grid, rebuilt when the obstacles change */
  grid?: Record<string, { key: string; nx: number; nz: number; free: Uint8Array }>;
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
          // facing in (forward is (sin yaw, cos yaw)); the outward normal of this side is (nx, nz)
          if (!entry || room.kind === "foyer") entry = { x: x - nx * 0.9, z: z - nz * 0.9, yaw: Math.atan2(-nx, -nz) };
          continue;
        }
        if (links.some((l) => Math.abs(l.x - x) < 0.05 && Math.abs(l.z - z) < 0.05)) continue;
        links.push({ a: room.id, b: other.id, x, z, nx, nz, w: hi - lo });
      }
    }
  }
  const first = t.rooms[0];
  return { t, segs, links, entry: entry ?? { x: first.x + first.w / 2, z: first.z + first.d / 2, yaw: 0 }, obstacles: [], leaves: [] };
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
function roomPath(nav: Nav, x: number, z: number, to: string, goal?: [number, number]): [number, number][] {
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
  // small rooms (toilets, utility, walk-ins, store): stop just inside the door, looking in. Their centre is often
  // taken by a fixture, and the doorway is always kept clear by the bathroom layout.
  if (!goal && ["bath", "utility", "walkin", "storage"].includes(target.kind) && hops.length) {
    const l = hops[hops.length - 1];
    pts[pts.length - 1] = [l.x + l.nx * 0.08, l.z + l.nz * 0.08];
    return pts;
  }
  pts.push(end);
  return pts;
}

/* ------------------------------------------------------------------ routing around furniture */

const CELL = 0.1;
const BODY_R = 0.24;
// comfortable clearance first (routes don't scrape furniture); if that closes a gap a person fits through, go tight
const PLAN_R_LOOSE = 0.28;
const MARGIN_LOOSE = 0.03; // beyond the body radius, from walls and door leaves

function buildGrid(nav: Nav, tight: boolean) {
  const PLAN_R = tight ? BODY_R + 0.01 : PLAN_R_LOOSE, MARGIN = tight ? 0.01 : MARGIN_LOOSE;
  const key = [...nav.obstacles, ...nav.leaves].map((b) => b.map((v) => v.toFixed(2)).join(",")).join(";");
  const mode = tight ? "tight" : "loose";
  const cached = nav.grid?.[mode];
  if (cached?.key === key) return cached;
  const nx = Math.ceil(nav.t.width / CELL), nz = Math.ceil(nav.t.depth / CELL);
  const free = new Uint8Array(nx * nz);
  // inside a room (voids and the outside are blocked)
  for (const r of nav.t.rooms)
    for (let i = Math.floor(r.x / CELL); i < Math.ceil((r.x + r.w) / CELL); i++)
      for (let j = Math.floor(r.z / CELL); j < Math.ceil((r.z + r.d) / CELL); j++) {
        const cx = (i + 0.5) * CELL, cz = (j + 0.5) * CELL;
        if (i >= 0 && j >= 0 && i < nx && j < nz && cx >= r.x && cx <= r.x + r.w && cz >= r.z && cz <= r.z + r.d) free[j * nx + i] = 1;
      }
  const half = WALL_T / 2;
  const block = (x0: number, z0: number, x1: number, z1: number, test: (x: number, z: number) => boolean) => {
    for (let i = Math.max(0, Math.floor(x0 / CELL)); i <= Math.min(nx - 1, Math.floor(x1 / CELL)); i++)
      for (let j = Math.max(0, Math.floor(z0 / CELL)); j <= Math.min(nz - 1, Math.floor(z1 / CELL)); j++)
        if (test((i + 0.5) * CELL, (j + 0.5) * CELL)) free[j * nx + i] = 0;
  };
  const m = BODY_R + half + MARGIN; // walls: just over the collision clearance, so every doorway stays open
  for (const sg of nav.segs) {
    const ax = sg.x1 + sg.nx * half, az = sg.z1 + sg.nz * half, bx = sg.x2 + sg.nx * half, bz = sg.z2 + sg.nz * half;
    block(Math.min(ax, bx) - m, Math.min(az, bz) - m, Math.max(ax, bx) + m, Math.max(az, bz) + m, (x, z) => {
      const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
      return Math.hypot(x - ax - dx * t, z - az - dz * t) < m;
    });
  }
  const blockBox = ([x0, z0, x1, z1]: Box, R: number) =>
    block(x0 - R, z0 - R, x1 + R, z1 + R, (x, z) => Math.hypot(x - Math.max(x0, Math.min(x1, x)), z - Math.max(z0, Math.min(z1, z))) < R);
  for (const b of nav.obstacles) blockBox(b, PLAN_R);
  for (const b of nav.leaves) blockBox(b, BODY_R + MARGIN);
  nav.grid = { ...nav.grid, [mode]: { key, nx, nz, free } };
  return nav.grid[mode];
}

/** nearest walkable cell to (x, z), searching outward */
function nearestFree(g: Grid, x: number, z: number): [number, number] | null {
  const ci = Math.min(g.nx - 1, Math.max(0, Math.floor(x / CELL))), cj = Math.min(g.nz - 1, Math.max(0, Math.floor(z / CELL)));
  for (let rad = 0; rad < 40; rad++) {
    let best: [number, number] | null = null, bd = Infinity;
    for (let i = ci - rad; i <= ci + rad; i++)
      for (let j = cj - rad; j <= cj + rad; j++) {
        if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== rad || i < 0 || j < 0 || i >= g.nx || j >= g.nz || !g.free[j * g.nx + i]) continue;
        const d = Math.hypot(i - ci, j - cj);
        if (d < bd) [bd, best] = [d, [i, j]];
      }
    if (best) return best;
  }
  return null;
}

function lineFree(g: Grid, x0: number, z0: number, x1: number, z1: number) {
  const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / (CELL * 0.5));
  for (let k = 0; k <= n; k++) {
    const x = x0 + ((x1 - x0) * k) / n, z = z0 + ((z1 - z0) * k) / n;
    const i = Math.floor(x / CELL), j = Math.floor(z / CELL);
    if (i < 0 || j < 0 || i >= g.nx || j >= g.nz || !g.free[j * g.nx + i]) return false;
  }
  return true;
}

/**
 * Shortest grid route from (x, z) towards (gx, gz), pulled tight into straight runs. Searches outward from the start
 * over everything reachable, then heads for the reachable cell nearest the goal (inside the goal's room): a goal
 * on top of the bed becomes the closest spot beside it that can actually be walked to.
 */
type Grid = { key: string; nx: number; nz: number; free: Uint8Array };

function gridRoute(nav: Nav, x: number, z: number, gx: number, gz: number): [number, number][] | null {
  return gridRouteOn(nav, buildGrid(nav, false), x, z, gx, gz) ?? gridRouteOn(nav, buildGrid(nav, true), x, z, gx, gz);
}

function gridRouteOn(nav: Nav, g: Grid, x: number, z: number, gx: number, gz: number): [number, number][] | null {
  const s = nearestFree(g, x, z);
  if (!s) return null;
  const N = g.nx * g.nz, start = s[1] * g.nx + s[0];
  const cost = new Float64Array(N).fill(Infinity), from = new Int32Array(N).fill(-1);
  // binary heap keyed on cost (Dijkstra)
  const heap: [number, number][] = [];
  const push = (f: number, k: number) => {
    heap.push([f, k]);
    for (let i = heap.length - 1; i > 0; ) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ; ) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  cost[start] = 0;
  push(0, start);
  const D = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
  while (heap.length) {
    const [c, k] = pop();
    if (c > cost[k]) continue;
    const ci = k % g.nx, cj = Math.floor(k / g.nx);
    for (const [di, dj, w] of D) {
      const i = ci + di, j = cj + dj;
      if (i < 0 || j < 0 || i >= g.nx || j >= g.nz) continue;
      const n = j * g.nx + i;
      if (!g.free[n]) continue;
      if (di && dj && (!g.free[cj * g.nx + i] || !g.free[j * g.nx + ci])) continue; // no corner cutting
      const nc = c + w;
      if (nc < cost[n]) {
        cost[n] = nc;
        from[n] = k;
        push(nc, n);
      }
    }
  }
  // the reachable cell nearest the goal, in the goal's room
  const room = roomAt(nav.t, gx, gz);
  let goal = -1, bd = Infinity;
  for (let k = 0; k < N; k++) {
    if (cost[k] === Infinity) continue;
    const cx = ((k % g.nx) + 0.5) * CELL, cz = (Math.floor(k / g.nx) + 0.5) * CELL;
    if (room && (cx < room.x || cx > room.x + room.w || cz < room.z || cz > room.z + room.d)) continue;
    const d = Math.hypot(cx - gx, cz - gz);
    if (d < bd) [bd, goal] = [d, k];
  }
  if (goal < 0) return null;
  const cells: [number, number][] = [];
  for (let k = goal; k !== -1; k = from[k]) cells.unshift([((k % g.nx) + 0.5) * CELL, (Math.floor(k / g.nx) + 0.5) * CELL]);
  if (bd < CELL) cells.push([gx, gz]); // the exact spot when it is walkable
  // string pulling: keep only the turns needed to stay clear
  const out: [number, number][] = [];
  let a: [number, number] = [x, z];
  let i = 0;
  while (i < cells.length) {
    let j = cells.length - 1;
    while (j > i && !lineFree(g, a[0], a[1], cells[j][0], cells[j][1])) j--;
    out.push(cells[j]);
    a = cells[j];
    i = j + 1;
  }
  return out;
}

/**
 * Waypoints from (x, z) to room `to`, ending at `goal` if given: routed around furniture and through the doorways,
 * in straight runs. Falls back to the doorway-to-doorway route if the grid finds nothing.
 */
export function planPath(nav: Nav, x: number, z: number, to: string, goal?: [number, number]): [number, number][] {
  const rough = roomPath(nav, x, z, to, goal);
  const end = rough[rough.length - 1];
  if (!end) return rough;
  return gridRoute(nav, x, z, end[0], end[1]) ?? rough;
}

/**
 * keep a walker of radius R out of the walls (and door leaves) and inside the unit.
 * Furniture is deliberately NOT solid: the walker glides through sofas, plants and tables
 * (the client asked for this); click-to-walk routes still steer round it via the grid.
 */
export function collide(nav: Nav, x: number, z: number, R = BODY_R): [number, number] {
  const half = WALL_T / 2;
  for (let pass = 0; pass < 2; pass++) {
    for (const [x0, z0, x1, z1] of nav.leaves) {
      const qx = Math.max(x0, Math.min(x1, x)), qz = Math.max(z0, Math.min(z1, z));
      const ex = x - qx, ez = z - qz, d = Math.hypot(ex, ez);
      if (d >= R) continue;
      if (d > 1e-5) {
        x = qx + (ex / d) * R;
        z = qz + (ez / d) * R;
      } else {
        // centre inside the box: leave by the nearest face
        const opts: [number, number, number][] = [[x - x0, x0 - R, z], [x1 - x, x1 + R, z], [z - z0, x, z0 - R], [z1 - z, x, z1 + R]];
        opts.sort((p, q) => p[0] - q[0]);
        [, x, z] = opts[0];
      }
    }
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
