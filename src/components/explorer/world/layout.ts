import { TOWERS, plateSize } from "@/data/project";
import { rng, fbm, smoothstep } from "./noise";
import type { TreeInst, Species } from "./trees";
import { ROADS, LAKES, NALA, RANGES, ROT_DEG, toModel, toReal, zoneAt, polar, distPolyline, type LakeDef, type RoadKind, type Zone } from "./geo";

/* plot & road constants (metres, model space) — shared with Site.tsx */
export const PLOT = { x0: -126, x1: 110, z0: -106, z1: 100 };
export const MAIN_ROAD_Z = 113;
export const SIDE_ROAD_X = 120;
export const GATE_X = 6;
const ROT = (ROT_DEG * Math.PI) / 180;
/** rotation.y that aligns a box with the real north/east street grid */
export const GRID_RY = -ROT;

/* Major Dhyanchand hockey stadium, NE of the chowk across the ring road */
const st = toModel(160, 165);
export const STADIUM = { x: st[0], z: st[1], ry: -((20 + ROT_DEG) * Math.PI) / 180 + Math.PI / 2 };

/* ------------------------------------------------------------------ lakes */
function lakeEdge(l: LakeDef, theta: number) {
  const s = l.seed;
  return 1 + 0.07 * Math.sin(3 * theta + s) + 0.045 * Math.sin(7 * theta + 2.2 * s) + 0.025 * Math.sin(13 * theta + 0.3 * s);
}
function lakeLocal(l: LakeDef, e: number, n: number) {
  const r = (l.rot * Math.PI) / 180;
  const de = e - l.e, dn = n - l.n;
  // rotate into the lake's own frame
  const u = de * Math.cos(r) - dn * Math.sin(r);
  const v = de * Math.sin(r) + dn * Math.cos(r);
  return [u / l.re, v / l.rn];
}
/** <1 inside the nearest lake outline */
export function lakeDist(x: number, z: number) {
  const [e, n] = toReal(x, z);
  let best = Infinity;
  for (const l of LAKES) {
    const [u, v] = lakeLocal(l, e, n);
    best = Math.min(best, Math.hypot(u, v) / lakeEdge(l, Math.atan2(v, u)));
  }
  return best;
}
export function lakePoint(l: LakeDef, theta: number, grow: number): [number, number] {
  const k = lakeEdge(l, theta) * grow;
  const u = Math.cos(theta) * l.re * k, v = Math.sin(theta) * l.rn * k;
  const r = (l.rot * Math.PI) / 180;
  const de = u * Math.cos(r) + v * Math.sin(r);
  const dn = -u * Math.sin(r) + v * Math.cos(r);
  return toModel(l.e + de, l.n + dn);
}

/* ------------------------------------------------------------------ terrain: Panhala / Jotiba / western ridges */
const CRESTS = RANGES.map((r) => ({ ...r, m: r.pts.map(([b, km]) => polar(b, km)) }));

export function hillsReal(e: number, n: number) {
  const r = Math.hypot(e, n);
  if (r < 3200) return 0;
  let h = 0;
  for (const R of CRESTS) {
    const d = distPolyline(e, n, R.m);
    if (d > R.w * 2.6) continue;
    if (R.mesa) {
      const prof = smoothstep(R.w, R.w * 0.42, d);
      const scarp = 0.82 + 0.3 * fbm(e / 1400 + 3, n / 1400, 4);
      h = Math.max(h, R.h * prof * scarp);
    } else {
      const prof = Math.exp(-((d / R.w) ** 2));
      const ridged = 1 - Math.abs(fbm(e / 2200 + 7, n / 2200 + 1, 5) * 2 - 1);
      h = Math.max(h, R.h * prof * (0.4 + 0.8 * ridged));
    }
  }
  const hum = Math.max(0, fbm(e / 1600, n / 1600, 4) - 0.48) * 160 * smoothstep(4000, 12000, r);
  return (h + hum) * smoothstep(3200, 6500, r);
}

export function terrainH(x: number, z: number) {
  const [e, n] = toReal(x, z);
  return hillsReal(e, n) - 0.06;
}

/* ------------------------------------------------------------------ roads */
export interface Run {
  name: string;
  kind: RoadKind;
  width: number;
  pts: [number, number][]; // model space, evenly spaced every STEP metres
}
export const STEP = 20;

function resample(pts: [number, number][], closed = false): [number, number][] {
  const src = closed ? [...pts, pts[0]] : pts;
  const out: [number, number][] = [src[0]];
  let carry = 0;
  for (let i = 0; i < src.length - 1; i++) {
    const [ax, az] = src[i], [bx, bz] = src[i + 1];
    const L = Math.hypot(bx - ax, bz - az);
    let d = STEP - carry;
    while (d <= L) {
      out.push([ax + ((bx - ax) * d) / L, az + ((bz - az) * d) / L]);
      d += STEP;
    }
    carry = L - (d - STEP);
  }
  return out;
}

/** the model plot is larger than the real one, so nudge nearby real roads around it */
function keepOffPlot(pts: [number, number][], width: number) {
  const m = width / 2 + 10;
  const box = { x0: PLOT.x0 - m, x1: PLOT.x1 + m, z0: PLOT.z0 - m, z1: PLOT.z1 + m };
  const moved = pts.map(() => false);
  pts.forEach((p, i) => {
    const [x, z] = p;
    if (x > box.x0 && x < box.x1 && z > box.z0 && z < box.z1) {
      const opts: [number, [number, number]][] = [
        [x - box.x0, [box.x0, z]],
        [box.x1 - x, [box.x1, z]],
        [z - box.z0, [x, box.z0]],
        [box.z1 - z, [x, box.z1]],
      ];
      opts.sort((a, b) => a[0] - b[0]);
      pts[i] = opts[0][1];
      moved[i] = true;
    }
  });
  if (!moved.some(Boolean)) return pts;
  // relax the kinks either side of the moved stretch (never back into the plot)
  for (let it = 0; it < 30; it++) {
    for (let i = 1; i < pts.length - 1; i++) {
      const near = moved.slice(Math.max(0, i - 6), i + 7).some(Boolean);
      if (!near || moved[i]) continue;
      const nx = (pts[i - 1][0] + pts[i + 1][0]) / 2, nz = (pts[i - 1][1] + pts[i + 1][1]) / 2;
      if (nx > box.x0 && nx < box.x1 && nz > box.z0 && nz < box.z1) continue;
      pts[i] = [pts[i][0] * 0.5 + nx * 0.5, pts[i][1] * 0.5 + nz * 0.5];
    }
  }
  return resample(pts);
}

function clipRuns(base: Omit<Run, "pts">, pts: [number, number][], limit: number): Run[] {
  const runs: Run[] = [];
  let cur: [number, number][] = [];
  const flush = () => {
    if (cur.length > 2) runs.push({ ...base, pts: cur });
    cur = [];
  };
  for (const p of pts) {
    const ok = lakeDist(p[0], p[1]) > 1.06 && Math.hypot(p[0], p[1]) < limit;
    if (ok) cur.push(p);
    else flush();
  }
  flush();
  return runs;
}

/* ------------------------------------------------------------------ occupancy grid (model space) */
const G0 = -2400, CELL = 4, GN = 1200;
class Occ {
  a = new Uint8Array(GN * GN);
  idx(x: number, z: number) {
    const i = Math.floor((x - G0) / CELL), j = Math.floor((z - G0) / CELL);
    if (i < 0 || j < 0 || i >= GN || j >= GN) return -1;
    return j * GN + i;
  }
  get(x: number, z: number) {
    const k = this.idx(x, z);
    return k < 0 ? 255 : this.a[k];
  }
  set(x: number, z: number, v: number) {
    const k = this.idx(x, z);
    if (k >= 0 && this.a[k] === 0) this.a[k] = v;
  }
  /** rotated rectangle */
  rect(cx: number, cz: number, w: number, d: number, v: number, ry = 0) {
    const c = Math.cos(ry), s = Math.sin(ry);
    for (let u = -w / 2; u <= w / 2; u += CELL / 2)
      for (let t = -d / 2; t <= d / 2; t += CELL / 2) this.set(cx + u * c + t * s, cz - u * s + t * c, v);
  }
  free(cx: number, cz: number, w: number, d: number, ry = 0) {
    const c = Math.cos(ry), s = Math.sin(ry);
    for (let u = -w / 2; u <= w / 2; u += CELL / 2)
      for (let t = -d / 2; t <= d / 2; t += CELL / 2) if (this.get(cx + u * c + t * s, cz - u * s + t * c) !== 0) return false;
    return true;
  }
}

/* ------------------------------------------------------------------ world generation */
export interface Building {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  ry: number;
  color: string;
  tank: boolean;
}

export interface Label {
  text: string;
  x: number;
  z: number;
  kind: "road" | "place";
}

export interface World {
  runs: Run[];
  buildings: Building[];
  trees: TreeInst[];
  nearTrees: TreeInst[];
  labels: Label[];
}

const PALETTE = ["#d8d0bf", "#cfc4ad", "#e0d9ca", "#c4b9a3", "#d9c79c", "#d4b896", "#b9bcb6", "#d6b9a2", "#c5cdb8", "#bfae8e", "#a9aca8", "#dcc98a", "#b4c6cc", "#d2aaa0", "#e2ddd2", "#9fa39c", "#c9a77a", "#bcd0b4"];
const OLD_CITY = ["#cfc2a8", "#bfb39b", "#d8cbb0", "#b8a98f", "#c9b48d", "#a99f8e", "#d3c09c"];

let WORLD: World | null = null;

export function world(): World {
  if (WORLD) return WORLD;
  const r = rng(2024);
  const occ = new Occ();
  const labels: Label[] = [];

  /* ---------- named roads traced from the map */
  const runs: Run[] = [];
  for (const def of ROADS) {
    let pts = resample(def.pts.map(([e, n]) => toModel(e, n)));
    if (def.name === "Hockey Stadium Rd") {
      // the developer's render has the frontage straight along the site
      pts = pts.map(([x, z]) => (x > -330 && x < 125 ? [x, MAIN_ROAD_Z] : [x, z]) as [number, number]);
    }
    pts = keepOffPlot(pts, def.width);
    runs.push(...clipRuns({ name: def.name, kind: def.kind, width: def.width }, pts, 9000));
    if (def.label) {
      const [x, z] = toModel(...def.label);
      labels.push({ text: def.name, x, z, kind: "road" });
    }
  }
  /* ---------- Rankala lake ring road + promenade (Rankala chowpatty) */
  for (const l of LAKES.filter((k) => k.promenade)) {
    const ring: [number, number][] = [], prom: [number, number][] = [];
    for (let i = 0; i < 200; i++) {
      ring.push(lakePoint(l, (i / 200) * Math.PI * 2, 1.16));
      prom.push(lakePoint(l, (i / 200) * Math.PI * 2, 1.05));
    }
    runs.push({ name: `${l.name} Rd`, kind: "ring", width: 10, pts: resample(ring, true) });
    runs.push({ name: `${l.name} promenade`, kind: "prom", width: 7, pts: resample(prom, true) });
  }
  /* ---------- colony lanes on the real N–S / E–W grid */
  const lane = (e0: number, n0: number, e1: number, n1: number) => {
    const raw: [number, number][] = [];
    const L = Math.hypot(e1 - e0, n1 - n0), k = Math.ceil(L / 15);
    for (let i = 0; i <= k; i++) {
      const e = e0 + ((e1 - e0) * i) / k, n = n0 + ((n1 - n0) * i) / k;
      const z = zoneAt(e, n);
      const [x, mz] = toModel(e, n);
      const inPlot = x > PLOT.x0 - 14 && x < PLOT.x1 + 14 && mz > PLOT.z0 - 14 && mz < PLOT.z1 + 14;
      // real colony lanes are short and broken, not one continuous grid line
      const gap = Math.sin(i * 0.37 + e0 * 0.013 + n0 * 0.017) > 0.35;
      raw.push((z === "urban" || z === "oldcity" || z === "village") && !gap && !inPlot ? [x, mz] : [NaN, NaN]);
    }
    let cur: [number, number][] = [];
    const flush = () => {
      if (cur.length > 3) runs.push(...clipRuns({ name: "lane", kind: "lane", width: 6 }, resample(cur), 2300));
      cur = [];
    };
    for (const p of raw) {
      if (Number.isNaN(p[0])) flush();
      else cur.push(p);
    }
    flush();
  };
  for (let e = -2200; e <= 2600; e += 105 + Math.floor(r() * 40)) lane(e + (r() - 0.5) * 20, -2000, e + (r() - 0.5) * 30, 2400);
  for (let n = -2000; n <= 2400; n += 95 + Math.floor(r() * 40)) lane(-2200, n + (r() - 0.5) * 20, 2600, n + (r() - 0.5) * 30);

  for (const run of runs) {
    const pad = run.kind === "main" ? 16 : run.kind === "lane" ? 3 : run.kind === "prom" ? 6 : 9;
    for (let i = 0; i < run.pts.length - 1; i++) {
      const [ax, az] = run.pts[i], [bx, bz] = run.pts[i + 1];
      for (let t = 0; t <= 1; t += 0.1) occ.rect(ax + (bx - ax) * t, az + (bz - az) * t, run.width + pad, run.width + pad, 1);
    }
  }

  /* ---------- reserved areas */
  occ.rect((PLOT.x0 + PLOT.x1) / 2, (PLOT.z0 + PLOT.z1) / 2, PLOT.x1 - PLOT.x0 + 12, PLOT.z1 - PLOT.z0 + 12, 2);
  occ.rect(STADIUM.x, STADIUM.z, 150, 110, 4, STADIUM.ry);
  for (let x = G0; x < -G0; x += CELL)
    for (let z = G0; z < -G0; z += CELL) if (lakeDist(x, z) < 1.1) occ.set(x, z, 3);

  const trees: TreeInst[] = [];
  const add = (sp: Species, x: number, z: number, s: number, y?: number) => trees.push({ sp, x, z, s, ry: r() * Math.PI * 2, tint: r() * 2 - 1, y });
  const zoneM = (x: number, z: number): Zone => zoneAt(...toReal(x, z));

  /* ---------- avenue trees along named roads */
  for (const run of runs) {
    if (run.kind === "prom" || run.kind === "lane") continue;
    const off = run.width / 2 + (run.kind === "main" ? 4.5 : 3);
    for (let i = 0; i < run.pts.length - 1; i++) {
      if (Math.hypot(run.pts[i][0], run.pts[i][1]) > 2300) continue;
      if (run.kind === "main" && i % 2) continue;
      const [ax, az] = run.pts[i], [bx, bz] = run.pts[i + 1];
      const L = Math.hypot(bx - ax, bz - az);
      const nx = (bz - az) / L, nz = -(bx - ax) / L;
      for (const s of [-1, 1]) {
        if (r() < 0.3) continue;
        const x = ax + nx * off * s, z = az + nz * off * s;
        const v = occ.get(x + nx * s * 3, z + nz * s * 3);
        if (v === 1 || v === 2 || v === 3 || v === 255) continue;
        const roll = r();
        add(roll < 0.35 ? "rain" : roll < 0.52 ? "gulmohar" : roll < 0.8 ? "round" : "column", x, z, 0.75 + r() * 0.45);
        occ.rect(x, z, 6, 6, 6);
      }
    }
  }

  /* ---------- Jayanti Nala: dense riverine trees */
  const nalaM = NALA.map(([e, n]) => toModel(e, n));
  for (let i = 0; i < nalaM.length - 1; i++) {
    const [ax, az] = nalaM[i], [bx, bz] = nalaM[i + 1];
    const L = Math.hypot(bx - ax, bz - az);
    for (let k = 0; k < L / 2.2; k++) {
      const t = r();
      const off = (r() - 0.5) * 80;
      if (Math.abs(off) < 7) continue; // keep the water channel clear
      const x = ax + (bx - ax) * t + ((bz - az) / L) * off, z = az + (bz - az) * t - ((bx - ax) / L) * off;
      if (occ.get(x, z) !== 0) continue;
      add(r() < 0.45 ? "rain" : r() < 0.6 ? "palm" : "round", x, z, 0.9 + r() * 0.6);
      occ.rect(x, z, 5, 5, 6);
    }
  }

  /* ---------- lake shores */
  for (const l of LAKES) {
    const count = l.promenade ? 520 : 380;
    for (let i = 0; i < count; i++) {
      const [x, z] = lakePoint(l, r() * Math.PI * 2, 1.08 + r() * 0.2);
      if (occ.get(x, z) === 1 && r() < 0.85) continue;
      const roll = r();
      add(roll < 0.3 ? "palm" : roll < 0.65 ? "rain" : roll < 0.8 ? "gulmohar" : "round", x, z, 0.8 + r() * 0.5);
      occ.rect(x, z, 5, 5, 6);
    }
  }

  /* ---------- buildings by land use */
  const buildings: Building[] = [];
  const tryBuild = (x: number, z: number, w: number, d: number, storeys: number, ry: number, pal: string[]) => {
    if (!occ.free(x, z, w + 2, d + 2, ry)) return false;
    buildings.push({ x, z, w, d, h: storeys * 3.1 + 1, ry, color: pal[Math.floor(r() * pal.length)], tank: r() < 0.8 });
    occ.rect(x, z, w + 1.5, d + 1.5, 5, ry);
    return true;
  };
  // fine-grained houses near the site, coarser blocks further out
  for (let gx = -2350; gx < 2350; gx += 13)
    for (let gz = -2350; gz < 2350; gz += 13) {
      const x = gx + (r() - 0.5) * 7, z = gz + (r() - 0.5) * 7;
      const dist = Math.hypot(x, z);
      const zone = zoneM(x, z);
      const far = dist > 1300;
      if (far && (Math.abs(gx) % 26 || Math.abs(gz) % 26)) continue;
      let dens = 0, storeys = 2, w = 10, d = 10;
      const ry = GRID_RY + (r() < 0.15 ? (r() - 0.5) * 0.5 : 0);
      if (zone === "urban") {
        dens = 0.82 - smoothstep(0.62, 0.8, fbm(x / 220, z / 220, 3)) * 0.6;
        const roll = r();
        storeys = roll < 0.025 ? 7 + Math.floor(r() * 6) : roll < 0.16 ? 4 + Math.floor(r() * 2) : 1 + Math.floor(r() * 3);
        w = 8 + r() * 7;
        d = 9 + r() * 8;
      } else if (zone === "oldcity") {
        dens = 0.92;
        storeys = 2 + Math.floor(r() * 3);
        w = 10 + r() * 9;
        d = 10 + r() * 9;
      } else if (zone === "village") {
        dens = 0.55;
        storeys = 1 + Math.floor(r() * 2);
        w = 8 + r() * 6;
        d = 8 + r() * 6;
      } else if (zone === "campus") {
        dens = 0.05;
        storeys = 2 + Math.floor(r() * 3);
        w = 25 + r() * 30;
        d = 14 + r() * 12;
      } else if (zone === "open") {
        dens = 0.015;
        storeys = 1;
      } else if (zone === "farm") {
        dens = 0.02;
        storeys = 1;
      }
      if (far) {
        w *= 1.7;
        d *= 1.7;
      }
      if (r() > dens) continue;
      tryBuild(x, z, w, d, storeys, ry, zone === "oldcity" ? OLD_CITY : PALETTE);
    }
  // old city & distant built-up area beyond the grid (seen on the horizon to the north)
  for (let i = 0; i < 9000; i++) {
    const a = r() * Math.PI * 2, dd = 2400 + r() * 2600;
    const x = Math.cos(a) * dd, z = Math.sin(a) * dd;
    const zone = zoneM(x, z);
    if (zone !== "urban" && zone !== "oldcity" && !(zone === "village" && r() < 0.5)) continue;
    if (lakeDist(x, z) < 1.12) continue;
    const s = 18 + r() * 22;
    buildings.push({ x, z, w: s, d: s * (0.7 + r() * 0.6), h: (zone === "village" ? 1 : 2 + Math.floor(r() * 3)) * 3.1 + 1, ry: GRID_RY, color: (zone === "oldcity" ? OLD_CITY : PALETTE)[Math.floor(r() * 7)], tank: false });
  }

  /* ---------- greenery in the gaps, campus, open land and farms */
  let guard = 0, placed = 0;
  while (placed < 9500 && guard++ < 200000) {
    const x = (r() - 0.5) * 4700, z = (r() - 0.5) * 4700;
    if (!occ.free(x, z, 5, 5)) continue;
    const zone = zoneM(x, z);
    const pZone = zone === "campus" ? 0.95 : zone === "green" ? 0.95 : zone === "open" ? 0.3 : zone === "farm" || zone === "village" ? 0.4 : 0.6;
    if (r() > pZone) continue;
    const roll = r();
    const sp: Species = zone === "open" ? (roll < 0.5 ? "round" : "rain") : roll < 0.12 ? "palm" : roll < 0.45 ? "round" : roll < 0.75 ? "rain" : roll < 0.85 ? "gulmohar" : "column";
    add(sp, x, z, 0.8 + r() * 0.6);
    occ.rect(x, z, 5, 5, 6);
    placed++;
  }

  /* ---------- forest patches on the hills */
  guard = 0;
  placed = 0;
  while (placed < 1800 && guard++ < 60000) {
    const [e, n] = polar(r() * 360, 4 + r() * 20);
    const h = hillsReal(e, n);
    if (h < 25 || fbm(e / 900 + 3, n / 900, 3) < 0.48) continue;
    const [x, z] = toModel(e, n);
    add(r() < 0.6 ? "round" : "rain", x, z, 3 + r() * 2, h - 1);
    placed++;
  }

  /* ---------- on-site landscaping (as in the walkthrough) */
  const blocked = (x: number, z: number, pad: number) =>
    TOWERS.some((t) => {
      const { w, d } = plateSize(t);
      return Math.abs(x - t.x) < w / 2 + pad && Math.abs(z - t.z) < d / 2 + pad;
    });
  for (let i = 0; i < 30; i++) {
    const x = -122 + r() * 100, z = 48 + r() * 48;
    if (x > GATE_X - 12 && x < 20) continue;
    if (!blocked(x, z, 6)) add(r() < 0.5 ? "rain" : "round", x, z, 0.75 + r() * 0.35);
  }
  for (let x = PLOT.x0 + 4; x < PLOT.x1; x += 8) add(r() < 0.5 ? "column" : "round", x, PLOT.z0 + 3, 0.8 + r() * 0.3);
  for (let z = PLOT.z0 + 6; z < 40; z += 8) add("column", PLOT.x0 + 3, z, 0.8 + r() * 0.3);
  for (let z = PLOT.z0 + 6; z < 40; z += 9) add("column", PLOT.x1 - 3, z, 0.8 + r() * 0.3);
  // residential driveway (A Tower ground plan): palms in the west retaining planter, shade trees on the median
  for (let z = 47; z < 93; z += 7) {
    add("palm", GATE_X - 8, z, 0.75 + r() * 0.15);
    add("shrub", GATE_X - 9.6, z + 3.5, 1.0, 1.0);
  }
  for (let z = 49; z < 78; z += 7.5) add(r() < 0.5 ? "round" : "rain", GATE_X, z, 0.55 + r() * 0.15);
  for (let z = 47.5; z < 79; z += 3.6) add("shrub", GATE_X + (r() - 0.5) * 0.8, z, 0.7, 0.8);
  for (const [x, z] of [[-57, -59], [-57, -44], [-18.5, -59], [-18.5, -43], [-88, -36], [-66, -35], [-46, -35], [-17, -34], [10, -35], [-88, -9], [-67, -9], [-45, -9], [-17, -10], [8, -12], [-72, -63], [-28, -63], [12, -63]] as [number, number][])
    add("palm", x, z, 0.8 + r() * 0.2);
  for (let x = -112; x < 20; x += 12) add("palm", x, 45, 0.85 + r() * 0.2);
  for (const t of TOWERS) {
    if (t.use === "Commercial") continue;
    const { w, d } = plateSize(t);
    for (let i = 0; i < 14; i++) {
      const a = r() * Math.PI * 2;
      add("shrub", t.x + Math.cos(a) * (w / 2 + 7), t.z + Math.sin(a) * (d / 2 + 7), 0.8 + r() * 0.8);
    }
  }

  const near = (t: TreeInst) => Math.abs(t.x) < 260 && Math.abs(t.z) < 260;
  WORLD = { runs, buildings, trees: trees.filter((t) => !near(t)), nearTrees: trees.filter(near), labels };
  return WORLD;
}
