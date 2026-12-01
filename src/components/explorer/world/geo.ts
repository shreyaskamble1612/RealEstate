/**
 * Real-world geography around Highstreet CBD (Google Maps pin 16.67584 N, 74.22723 E, Kalamba, Kolhapur).
 *
 * All "real" coordinates are metres relative to that pin: e = east, n = north.
 * The 3D model was laid out to match the developer's render: its front "main road" is Hockey Stadium Rd
 * and its side road meets it at Hockey Stadium Chowk. So:
 *   - model junction (SIDE_ROAD_X, MAIN_ROAD_Z) = Hockey Stadium Chowk
 *   - model bearing = real bearing + ROT_DEG  (model north is -z)
 */
export const ROT_DEG = 59;
const ROT = (ROT_DEG * Math.PI) / 180;
const C = Math.cos(ROT), S = Math.sin(ROT);

export const MODEL_JUNCTION: [number, number] = [120, 113];
export const CHOWK: [number, number] = [82, 123]; // Hockey Stadium Chowk, metres from pin

export function toModel(e: number, n: number): [number, number] {
  const ve = e - CHOWK[0], vn = n - CHOWK[1];
  const e2 = ve * C + vn * S;
  const n2 = -ve * S + vn * C;
  return [MODEL_JUNCTION[0] + e2, MODEL_JUNCTION[1] - n2];
}

export function toReal(x: number, z: number): [number, number] {
  const e2 = x - MODEL_JUNCTION[0], n2 = MODEL_JUNCTION[1] - z;
  return [e2 * C - n2 * S + CHOWK[0], e2 * S + n2 * C + CHOWK[1]];
}

/** compass bearing (0 = north, clockwise) of a model-space direction */
export function realBearingOfModelDir(dx: number, dz: number) {
  const modelBearing = (Math.atan2(dx, -dz) * 180) / Math.PI;
  return (((modelBearing - ROT_DEG) % 360) + 360) % 360;
}

export function polar(bearingDeg: number, km: number): [number, number] {
  const b = (bearingDeg * Math.PI) / 180;
  return [Math.sin(b) * km * 1000, Math.cos(b) * km * 1000];
}

const DIRS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
const DIR_NAMES: Record<string, string> = { N: "North", NE: "North-East", E: "East", SE: "South-East", S: "South", SW: "South-West", W: "West", NW: "North-West" };
export function compass16(b: number) {
  return DIRS[Math.round(b / 22.5) % 16];
}
export function compass8Name(b: number) {
  const d = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(b / 45) % 8];
  return DIR_NAMES[d];
}

/* ------------------------------------------------------------------ roads (traced off the satellite map) */

export type RoadKind = "main" | "artery" | "street" | "lane" | "ring" | "prom";
export interface RoadDef {
  name: string;
  kind: RoadKind;
  width: number;
  pts: [number, number][]; // real metres
  label?: [number, number]; // where to print the name
}

export const ROADS: RoadDef[] = [
  {
    name: "Hockey Stadium Rd",
    kind: "main",
    width: 20,
    pts: [[420, 1900], [328, 1379], [305, 1197], [237, 560], [82, 123], [0, 0], [-150, -214], [-355, -441], [-764, -578], [-1128, -669], [-1401, -805], [-1800, -1000]],
    label: [-260, -330],
  },
  {
    name: "Nirman Chowk Ring Rd",
    kind: "main",
    width: 22,
    pts: [[-1700, 900], [-1310, 696], [-946, 514], [-582, 350], [-250, 236], [82, 123]],
    label: [-700, 400],
  },
  {
    name: "Isolation Ring Rd",
    kind: "main",
    width: 22,
    pts: [[82, 123], [510, -55], [828, -159], [1056, -191], [1420, -77], [1875, 287], [2239, 787], [2557, 1242], [2900, 1800]],
    label: [600, -85],
  },
  {
    name: "Kolhapur – Gargoti Rd",
    kind: "artery",
    width: 15,
    pts: [[-150, 2600], [-309, 1288], [-491, 833], [-628, 332], [-696, 14], [-810, -259], [-1037, -578], [-1310, -987], [-1583, -1351], [-2100, -2100], [-2600, -3200]],
    label: [-760, -150],
  },
  {
    name: "Ramanand Nagar Main Rd",
    kind: "street",
    width: 10,
    pts: [[-250, 236], [-215, 116], [-198, 39], [-172, -39], [-138, -108], [-160, -320], [-300, -560], [-420, -820]],
    label: [-230, -470],
  },
  {
    name: "Jawahar Nagar Rd",
    kind: "street",
    width: 10,
    pts: [[820, 1500], [874, 787], [960, 300], [1056, -191]],
    label: [920, 500],
  },
  {
    name: "Shenda Park Rd",
    kind: "street",
    width: 10,
    pts: [[1056, -191], [1056, -669], [1147, -1078], [1283, -1442], [1400, -2000]],
    label: [1080, -850],
  },
  {
    name: "Old Pune – Bangalore Hwy",
    kind: "main",
    width: 22,
    pts: [[2900, 4500], [3194, 1379], [3330, -1529], [3600, -4500]],
    label: [3250, 0],
  },
  {
    name: "Pachgaon Rd",
    kind: "street",
    width: 9,
    pts: [[-628, 332], [-560, -120], [-520, -700], [-450, -1500], [-300, -2300]],
  },
  {
    name: "Rajendra Nagar Rd",
    kind: "street",
    width: 9,
    pts: [[1056, -669], [1500, -560], [2200, -500], [2800, -300]],
  },
  {
    name: "Rankala – Station Rd",
    kind: "artery",
    width: 14,
    pts: [[-1092, 514], [-700, 900], [-387, 1500], [-100, 2400]],
  },
];

/* ------------------------------------------------------------------ water */
export interface LakeDef {
  name: string;
  e: number;
  n: number;
  re: number; // radius east-west
  rn: number; // radius north-south
  rot: number; // degrees, clockwise
  seed: number;
  promenade?: boolean;
}
export const LAKES: LakeDef[] = [
  { name: "Rankala Lake", e: -1450, n: 1180, re: 430, rn: 520, rot: -15, seed: 1, promenade: true },
  { name: "Kalamba Lake", e: -1340, n: -2080, re: 620, rn: 360, rot: 12, seed: 2 },
  { name: "Rajaram Tank", e: 2850, n: -330, re: 200, rn: 130, rot: 30, seed: 3 },
];

/** Jayanti Nala — tree-lined stream east of the site */
export const NALA: [number, number][] = [[140, 260], [150, 60], [170, -60], [200, -200], [260, -380], [330, -560], [400, -750], [430, -1000]];

/* ------------------------------------------------------------------ land use */
export type Zone = "urban" | "oldcity" | "open" | "green" | "campus" | "village" | "farm";

function distSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - ax - dx * t, py - ay - dy * t);
}
export function distPolyline(e: number, n: number, pts: [number, number][]) {
  let d = Infinity;
  for (let i = 0; i < pts.length - 1; i++) d = Math.min(d, distSeg(e, n, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]));
  return d;
}

/** how far the built-up city reaches in each compass direction (metres) */
function urbanReach(b: number) {
  const table: [number, number][] = [
    [0, 4600], [30, 4200], [60, 3600], [90, 3300], [120, 1500], [150, 1700], [180, 1900], [210, 2300], [240, 2000], [270, 2400], [300, 3200], [330, 4300], [360, 4600],
  ];
  for (let i = 0; i < table.length - 1; i++) {
    if (b >= table[i][0] && b <= table[i + 1][0]) {
      const t = (b - table[i][0]) / (table[i + 1][0] - table[i][0]);
      return table[i][1] + (table[i + 1][1] - table[i][1]) * t;
    }
  }
  return 3000;
}

export function zoneAt(e: number, n: number): Zone {
  const r = Math.hypot(e, n);
  const b = ((Math.atan2(e, n) * 180) / Math.PI + 360) % 360;
  if (Math.hypot((e - 2650) / 700, (n - 250) / 520) < 1) return "campus"; // Shivaji University
  if (Math.hypot((e - 700) / 360, (n + 650) / 520) < 1) return "open"; // Shenda Park
  if (Math.hypot((e + 150) / 120, (n - 30) / 110) < 1) return "open"; // open land west of the site
  if (distPolyline(e, n, NALA) < 45) return "green";
  for (const l of LAKES) if (l.promenade && Math.hypot((e - l.e) / (l.re + 160), (n - l.n) / (l.rn + 160)) < 1) return "green";
  if (r > urbanReach(b)) return r < urbanReach(b) + 2500 && Math.sin(e / 400) * Math.cos(n / 330) > 0.55 ? "village" : "farm";
  if (n > 1100 && b > 300 || n > 1100 && b < 40) return "oldcity";
  return "urban";
}

/* ------------------------------------------------------------------ hills */

interface Range {
  pts: [number, number][]; // polar [bearing°, km] along the crest
  h: number;
  w: number;
  mesa?: boolean; // flat-topped basalt plateau
}
export const RANGES: Range[] = [
  { pts: [[306, 21], [318, 18.5], [326, 17.5]], h: 420, w: 1800, mesa: true }, // Panhala fort plateau
  { pts: [[326, 17.5], [338, 15.5], [348, 14.5]], h: 380, w: 1500, mesa: true }, // Jotiba hill
  { pts: [[348, 14.5], [5, 17], [20, 21]], h: 220, w: 2200 }, // Wadi Ratnagiri ridge (north)
  { pts: [[242, 9], [258, 7.5], [276, 8.5], [292, 11]], h: 170, w: 1500 }, // ridges W (Shiroli Dumala side)
  { pts: [[200, 12], [218, 10], [234, 11.5]], h: 190, w: 1900 }, // SW hills
  { pts: [[168, 18], [186, 20], [205, 24]], h: 260, w: 3200 }, // south (Rashivade side)
  { pts: [[232, 34], [255, 30], [278, 31], [300, 36]], h: 560, w: 6500 }, // Sahyadri ranges far west
  { pts: [[122, 15], [140, 17], [156, 19]], h: 120, w: 2400 }, // low ridges SE (Kagal side)
];

/* ------------------------------------------------------------------ landmarks (for compass + labels) */
export interface Landmark {
  name: string;
  e: number;
  n: number;
  far?: boolean;
}
export const LANDMARKS: Landmark[] = [
  { name: "Hockey Stadium Chowk", e: 82, n: 123 },
  { name: "Major Dhyanchand Hockey Stadium", e: 160, n: 165 },
  { name: "Jayanti Nala green belt", e: 220, n: -250 },
  { name: "Shenda Park", e: 700, n: -650 },
  { name: "Kalamba village", e: -127, n: -669 },
  { name: "Central Bus Stand", e: -1092, n: 514 },
  { name: "Rankala Lake", e: -1450, n: 1180 },
  { name: "Rankala Tower", e: -1080, n: 1664 },
  { name: "Ambabai (Mahalaxmi) Temple", e: -387, n: 1700 },
  { name: "Shivaji University", e: 2650, n: 250 },
  { name: "Kalamba Lake", e: -1340, n: -2080 },
  { name: "Kolhapur Airport", e: 9950, n: -1945, far: true },
  { name: "Panhala Fort", ...xy(polar(318, 18.5)), far: true },
  { name: "Jotiba hill", ...xy(polar(338, 15.5)), far: true },
  { name: "Sahyadri ranges", ...xy(polar(262, 30)), far: true },
];
function xy(p: [number, number]) {
  return { e: p[0], n: p[1] };
}
