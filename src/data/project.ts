/**
 * Single source of truth for the project.
 * Everything in the 3D explorer, the 2D plans and the UI panels is generated from this file.
 * Campus layout & massing follow the official walkthrough video (HIGHSTREET DEVELOPERS PRESENTS).
 * Residential layouts, areas and floor counts for towers B–E come from the official floor-plan PDFs
 * (amgoc.in/wp-content/uploads/2024/04/). Towers F & G and the commercial units are still estimates.
 */

export type RoomKind =
  | "living"
  | "bedroom"
  | "master"
  | "kitchen"
  | "bath"
  | "foyer"
  | "balcony"
  | "utility"
  | "office"
  | "cabin"
  | "conference"
  | "pantry"
  | "showroom"
  | "storage"
  | "dining"
  | "passage"
  | "walkin";

export interface Room {
  id: string;
  name: string;
  kind: RoomKind;
  /** rectangle in unit-local metres; z=0 is the corridor/entry side, z=depth faces outside */
  x: number;
  z: number;
  w: number;
  d: number;
}

export interface UnitType {
  id: string;
  label: string;
  short: string;
  width: number;
  depth: number;
  carpetSqft: number;
  superSqft: number;
  priceLakh: number;
  rooms: Room[];
  commercial?: boolean;
  /**
   * Traced from the official floor plans. When set, the walls follow the plan instead of the generic rules:
   * room edges with no neighbour are outside walls (windows), doors appear only where listed,
   * open-plan pairs have no wall between them, and voids (ducts, shafts) get solid walls.
   */
  plan?: {
    /** [roomA, roomB, centre along the shared edge (optional, unit-local metres)] */
    doors: [string, string, number?][];
    /** pairs with no wall between them (open plan) */
    open: [string, string][];
    /** room whose corridor-side (z0) edge holds the front door, and where along it */
    entry: { room: string; at?: number };
    /** ducts / shafts / wardrobe recesses: solid walls, not walkable */
    voids: { x: number; z: number; w: number; d: number }[];
    /** source of the plan, shown in the UI */
    source: string;
  };
}

const r = (id: string, name: string, kind: RoomKind, x: number, z: number, w: number, d: number): Room => ({ id, name, kind, x, z, w, d });

/* ------------------------------------------------------------------ plans traced from the official brochure PDFs */

/** rectangle in brochure-image pixels: [left, top, right, bottom] */
type Px = [number, number, number, number];

/**
 * Converts rooms traced (in pixels) off a brochure floor-plan image into unit-local metres.
 * `pxPerFt` comes from the printed room dimensions. The front door must end up on the z=0 side:
 * if the entrance is at the bottom of the image, `flip` turns the plan 180°.
 */
function traced(o: {
  pxPerFt: number;
  flip: boolean;
  rooms: [string, string, RoomKind, Px][];
  voids: Px[];
  /** door centre is in pixels along the shared edge */
  doors: [string, string, number?][];
  open: [string, string][];
  entry: { room: string; at?: number };
  source: string;
}) {
  const s = 0.3048 / o.pxPerFt;
  const all = [...o.rooms.map((q) => q[3]), ...o.voids];
  const L = Math.min(...all.map((p) => p[0])), T = Math.min(...all.map((p) => p[1]));
  const R = Math.max(...all.map((p) => p[2])), Bt = Math.max(...all.map((p) => p[3]));
  const m = (v: number) => Math.round(v * s * 1000) / 1000;
  const X = (px: number) => (o.flip ? m(R - px) : m(px - L));
  const Z = (py: number) => (o.flip ? m(Bt - py) : m(py - T));
  const rect = ([a, b, c, d]: Px) => {
    const x0 = Math.min(X(a), X(c)), x1 = Math.max(X(a), X(c));
    const z0 = Math.min(Z(b), Z(d)), z1 = Math.max(Z(b), Z(d));
    return { x: x0, z: z0, w: x1 - x0, d: z1 - z0 };
  };
  const px = Object.fromEntries(o.rooms.map((q) => [q[0], q[3]]));
  // a door position is a y pixel if the two rooms meet on a vertical edge, else an x pixel
  const along = (a: string, b: string, v?: number) => {
    if (v === undefined) return undefined;
    const A = px[a], B = px[b];
    const vertical = A[2] === B[0] || A[0] === B[2];
    return vertical ? Z(v) : X(v);
  };
  return {
    width: m(R - L),
    depth: m(Bt - T),
    rooms: o.rooms.map(([id, name, kind, p]) => ({ id, name, kind, ...rect(p) })),
    plan: {
      doors: o.doors.map(([a, b, v]) => [a, b, along(a, b, v)] as [string, string, number?]),
      open: o.open,
      entry: { room: o.entry.room, at: o.entry.at === undefined ? undefined : X(o.entry.at) },
      voids: o.voids.map(rect),
      source: o.source,
    },
  };
}

/** E Tower, 1 series: flats 301, 401, 701, 801, 1101, 1201, 1501 & 1601 */
const PLAN_2BHK = traced({
  source: "E Tower typical floor plan, 1 series (amgoc.in)",
  pxPerFt: 44,
  flip: true,
  rooms: [
    ["foy", "Entrance Lobby", "foyer", [1505, 1205, 1740, 1400]],
    ["liv", "Living", "living", [1300, 580, 1740, 1205]],
    ["din", "Dining", "dining", [940, 580, 1300, 1000]],
    ["kit", "Kitchen", "kitchen", [940, 1000, 1300, 1400]],
    ["ut", "Utility", "utility", [745, 1075, 940, 1400]],
    ["bal", "Balcony", "balcony", [940, 335, 1340, 580]],
    ["psg", "Passage", "passage", [497, 580, 940, 745]],
    ["bed2", "Bedroom", "bedroom", [497, 140, 935, 580]],
    ["mbr", "Master Bedroom", "master", [40, 215, 497, 745]],
    ["tl1", "Master Toilet", "bath", [40, 745, 430, 955]],
    ["ct", "Common Toilet", "bath", [430, 745, 735, 955]],
  ],
  voids: [
    [735, 745, 940, 1075],
    [1300, 1205, 1505, 1400],
  ],
  doors: [
    ["mbr", "psg"],
    ["bed2", "psg", 860],
    ["ct", "psg", 680],
    ["tl1", "mbr", 260],
    ["ut", "kit", 1240],
    ["din", "bal"],
  ],
  open: [
    ["psg", "din"],
    ["din", "liv"],
    ["din", "kit"],
    ["liv", "foy"],
  ],
  entry: { room: "foy", at: 1660 },
});

/** C Tower, 2 series: flats 102, 202, 502, 602, 902, 1002, 1302 & 1402 */
const PLAN_3BHK = traced({
  source: "C Tower typical floor plan, 2 series (amgoc.in)",
  pxPerFt: 32.8,
  flip: false,
  rooms: [
    ["foy", "Entrance Lobby", "foyer", [210, 85, 390, 265]],
    ["liv", "Living", "living", [40, 265, 390, 785]],
    ["din", "Dining", "dining", [390, 265, 690, 555]],
    ["kit", "Kitchen", "kitchen", [390, 555, 690, 830]],
    ["ut", "Utility", "utility", [390, 830, 690, 985]],
    ["bal", "Balcony", "balcony", [40, 785, 390, 995]],
    ["wash", "Wash Area", "passage", [690, 265, 815, 440]],
    ["ct", "Common Toilet", "bath", [815, 265, 1040, 440]],
    ["psg", "Passage", "passage", [690, 440, 1230, 555]],
    ["bed2", "Bedroom 2", "bedroom", [690, 555, 1040, 905]],
    ["bed3", "Bedroom 3", "bedroom", [1215, 90, 1610, 440]],
    ["wd3", "Bedroom 3 Wardrobe", "walkin", [1120, 305, 1215, 440]],
    ["tl3", "Bedroom 3 Toilet", "bath", [1040, 45, 1215, 305]],
    ["mbr", "Master Bedroom", "master", [1230, 440, 1610, 905]],
    ["dr", "Master Dressing", "walkin", [1040, 555, 1230, 685]],
    ["tlm", "Master Toilet", "bath", [1040, 685, 1230, 905]],
  ],
  voids: [[1040, 305, 1120, 440]],
  doors: [
    ["ct", "psg", 860],
    ["wd3", "psg", 1168],
    ["bed2", "psg", 770],
    ["mbr", "psg", 497],
    ["tl3", "bed3", 240],
    ["tlm", "mbr", 790],
    ["ut", "kit", 545],
    ["liv", "bal"],
  ],
  open: [
    ["foy", "liv"],
    ["liv", "din"],
    ["din", "kit"],
    ["din", "wash"],
    ["din", "psg"],
    ["wash", "psg"],
    ["wd3", "bed3"],
    ["dr", "mbr"],
  ],
  entry: { room: "foy", at: 300 },
});

/** B Tower, 4 series: flats 101, 201, 501, 601, 901, 1001, 1301 & 1401 */
const PLAN_4BHK = traced({
  source: "B Tower typical floor plan, 4 series (amgoc.in)",
  pxPerFt: 30.3,
  flip: true,
  rooms: [
    ["foy", "Entrance Lobby", "foyer", [915, 975, 1095, 1280]],
    ["liv", "Living", "living", [915, 620, 1385, 975]],
    ["din", "Dining", "dining", [620, 620, 915, 975]],
    ["bal", "Living Balcony", "balcony", [1385, 630, 1570, 975]],
    ["kit", "Kitchen", "kitchen", [590, 975, 915, 1270]],
    ["ut", "Utility", "utility", [435, 975, 590, 1270]],
    ["st", "Store", "storage", [760, 245, 915, 620]],
    ["mbr", "Master Bedroom", "master", [915, 130, 1285, 455]],
    ["wim", "Master Walk-in", "walkin", [915, 455, 1285, 620]],
    ["tlm", "Master Toilet", "bath", [1285, 455, 1495, 620]],
    ["mbal", "Master Balcony", "balcony", [1285, 130, 1495, 455]],
    ["bed2", "Bedroom 2", "bedroom", [435, 310, 760, 620]],
    ["bed3", "Bedroom 3", "bedroom", [95, 310, 435, 735]],
    ["wi3", "Bedroom 3 Walk-in", "walkin", [435, 620, 620, 975]],
    ["tl3", "Bedroom 3 Toilet", "bath", [265, 735, 435, 975]],
    ["v4", "Bedroom 4 Lobby", "passage", [1095, 975, 1215, 1140]],
    ["tl4", "Bedroom 4 Toilet", "bath", [1215, 975, 1475, 1140]],
    ["bed4", "Bedroom 4", "bedroom", [1095, 1140, 1500, 1480]],
  ],
  voids: [
    [760, 110, 915, 245],
    [95, 735, 265, 975],
    [1475, 975, 1575, 1140],
  ],
  doors: [
    ["bed2", "din", 700],
    ["st", "din", 840],
    ["wim", "liv", 970],
    ["wi3", "din", 685],
    ["tl3", "wi3", 850],
    ["tlm", "wim", 575],
    ["mbal", "mbr"],
    ["liv", "bal"],
    ["kit", "din", 850],
    ["ut", "kit", 1150],
    ["v4", "liv", 1155],
    ["tl4", "v4", 1060],
  ],
  open: [
    ["foy", "liv"],
    ["din", "liv"],
    ["wim", "mbr"],
    ["wi3", "bed3"],
    ["v4", "bed4"],
  ],
  entry: { room: "foy", at: 1005 },
});

export const UNIT_TYPES: Record<string, UnitType> = {
  // Residential types come from the official floor-plan PDFs: room sizes traced off the plans, areas from the
  // RERA area statement (carpet = RERA carpet, super = total chargeable area), prices = "starting from" on highstreetcbd.in.
  "2bhk": {
    id: "2bhk",
    label: "2 BHK Residence",
    short: "2 BHK",
    ...PLAN_2BHK,
    carpetSqft: 700, // 65.05 m²
    superSqft: 1080,
    priceLakh: 65,
  },
  "3bhk": {
    id: "3bhk",
    label: "3 BHK Residence",
    short: "3 BHK",
    ...PLAN_3BHK,
    carpetSqft: 1048, // 97.34 m²
    superSqft: 1617,
    priceLakh: 115,
  },
  "4bhk": {
    id: "4bhk",
    label: "4 BHK Residence",
    short: "4 BHK",
    ...PLAN_4BHK,
    carpetSqft: 1418, // 131.75 m²
    superSqft: 2207,
    priceLakh: 150,
  },
  shop: {
    id: "shop",
    label: "High-street Retail Showroom",
    short: "Retail",
    width: 22,
    depth: 15.5,
    carpetSqft: 2650,
    superSqft: 3600,
    priceLakh: 260,
    commercial: true,
    rooms: [
      r("st", "Stock Room", "storage", 0, 0, 5, 3.5),
      r("wc", "Washroom", "bath", 5, 0, 2.5, 3.5),
      r("bo", "Back Office", "cabin", 7.5, 0, 5, 3.5),
      r("st2", "Trial / Store", "storage", 12.5, 0, 4.5, 3.5),
      r("mg", "Manager Cabin", "cabin", 17, 0, 5, 3.5),
      r("sh", "Double-height Showroom", "showroom", 0, 3.5, 22, 10.5),
      r("fr", "Shopfront Arcade", "balcony", 0, 14, 22, 1.5),
    ],
  },
  office: {
    id: "office",
    label: "Business Office Suite",
    short: "Office",
    width: 22,
    depth: 15.5,
    carpetSqft: 2450,
    superSqft: 3300,
    priceLakh: 160,
    commercial: true,
    rooms: [
      r("rec", "Reception", "foyer", 0, 0, 4, 3.5),
      r("pan", "Pantry", "pantry", 4, 0, 3, 3.5),
      r("wc", "Washroom", "bath", 7, 0, 2.5, 3.5),
      r("srv", "Server / Store", "storage", 9.5, 0, 3, 3.5),
      r("cab", "Director Cabin", "cabin", 12.5, 0, 4.5, 3.5),
      r("cab2", "Manager Cabin", "cabin", 17, 0, 5, 3.5),
      r("ws", "Open Workspace", "office", 0, 3.5, 15, 10.5),
      r("conf", "Conference Room", "conference", 15, 3.5, 7, 6),
      r("disc", "Discussion Room", "cabin", 15, 9.5, 7, 4.5),
      r("dk", "Planter Deck", "balcony", 0, 14, 22, 1.5),
    ],
  },
};

export interface Tower {
  id: string;
  name: string;
  use: "Residential" | "Commercial";
  tagline: string;
  /** world position of tower centre (metres). +z faces the main road */
  x: number;
  z: number;
  /** residential: floors excluding the ground lobby. commercial: total levels incl. ground (floor 0) */
  floors: number;
  floorHeight: number;
  /** residential stilt / lobby height */
  lobbyHeight: number;
  /** commercial ground (double-height retail) */
  groundHeight?: number;
  unitType: string;
  /** units per side of the corridor */
  cols: number;
  penthouseFrom?: number;
  shopFloorsBelow?: number;
  facing: string;
  rearFacing: string;
  image: string;
}

export const CORRIDOR = 3;

export const TOWERS: Tower[] = [
  {
    id: "A",
    name: "Highstreet Commercial",
    use: "Commercial",
    tagline: "Double-height high-street retail & business suites on the main road",
    x: 62,
    z: 66,
    floors: 7,
    floorHeight: 3.8,
    lobbyHeight: 0,
    groundHeight: 6.5,
    unitType: "office",
    cols: 4,
    shopFloorsBelow: 1,
    facing: "Main road",
    rearFacing: "Township driveway",
    image: "/media/renders/commercial-corner.jpg",
  },
  {
    id: "B",
    name: "Tower B",
    use: "Residential",
    tagline: "4 BHK homes with walk-in wardrobes beside the entrance driveway",
    x: -14,
    z: 14,
    floors: 14,
    floorHeight: 3.2,
    lobbyHeight: 4.5,
    unitType: "4bhk",
    cols: 2,
    facing: "Front lawn & main road",
    rearFacing: "Central courtyard",
    image: "/media/renders/towers-sunset.jpg",
  },
  {
    id: "C",
    name: "Tower C",
    use: "Residential",
    tagline: "3 BHK homes, every bedroom with its own toilet",
    x: -58,
    z: 20,
    floors: 14,
    floorHeight: 3.2,
    lobbyHeight: 4.5,
    unitType: "3bhk",
    cols: 2,
    facing: "Front lawn & main road",
    rearFacing: "Central courtyard",
    image: "/media/renders/inner-road.jpg",
  },
  {
    id: "D",
    name: "Tower D",
    use: "Residential",
    tagline: "2 BHK homes overlooking the green lawns",
    x: -104,
    z: 2,
    floors: 16,
    floorHeight: 3.2,
    lobbyHeight: 4.5,
    unitType: "2bhk",
    cols: 2,
    facing: "Front lawn",
    rearFacing: "Football turf",
    image: "/media/renders/driveway.jpg",
  },
  {
    id: "E",
    name: "Tower E",
    use: "Residential",
    tagline: "2 BHK homes facing the courtyard",
    x: -92,
    z: -62,
    floors: 16,
    floorHeight: 3.2,
    lobbyHeight: 4.5,
    unitType: "2bhk",
    cols: 2,
    facing: "Central courtyard",
    rearFacing: "Rankala Lake side",
    image: "/media/renders/football-turf.jpg",
  },
  {
    id: "F",
    name: "Tower F",
    use: "Residential",
    tagline: "3 BHK homes above the pool deck",
    x: -45,
    z: -74,
    floors: 17,
    floorHeight: 3.2,
    lobbyHeight: 4.5,
    unitType: "3bhk",
    cols: 2,
    facing: "Pool & courtyard",
    rearFacing: "Rankala Lake side",
    image: "/media/renders/pool-deck.jpg",
  },
  {
    id: "G",
    name: "Tower G",
    use: "Residential",
    tagline: "2 BHK homes by the clubhouse",
    x: 4,
    z: -58,
    floors: 16,
    floorHeight: 3.2,
    lobbyHeight: 4.5,
    unitType: "2bhk",
    cols: 2,
    facing: "Clubhouse & lawn café",
    rearFacing: "Rankala Lake side",
    image: "/media/renders/clubhouse.jpg",
  },
];

export type Status = "available" | "booked" | "hold";

export interface Unit {
  id: string;
  tower: Tower;
  floor: number;
  pos: number;
  type: UnitType;
  status: Status;
  facing: string;
  price: number;
}

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 1000;
}

export function floorLabel(t: Tower, f: number) {
  if (t.use === "Commercial") return f === 0 ? "Ground (Retail)" : `Level ${f}`;
  return `Floor ${f}`;
}

export function floorList(t: Tower) {
  const start = t.use === "Commercial" ? 0 : 1;
  const end = t.use === "Commercial" ? t.floors - 1 : t.floors;
  const out: number[] = [];
  for (let f = start; f <= end; f++) out.push(f);
  return out;
}

export function unitTypeFor(t: Tower, floor: number): UnitType {
  if (t.penthouseFrom && floor >= t.penthouseFrom && UNIT_TYPES.penthouse) return UNIT_TYPES.penthouse;
  if (t.shopFloorsBelow !== undefined && floor < t.shopFloorsBelow) return UNIT_TYPES.shop;
  return UNIT_TYPES[t.unitType];
}

export function unitCount(t: Tower) {
  return t.cols * 2;
}

export function getUnit(t: Tower, floor: number, pos: number): Unit {
  const type = unitTypeFor(t, floor);
  const id = `${t.id}-${floor}${String(pos).padStart(2, "0")}`;
  const h = hash(id);
  const status: Status = h < 0.55 ? "available" : h < 0.85 ? "booked" : "hold";
  const front = pos <= t.cols;
  const facing = front ? t.facing : t.rearFacing;
  const floorRise = 1 + floor * 0.006 + (front ? 0.03 : 0);
  return { id, tower: t, floor, pos, type, status, facing, price: Math.round(type.priceLakh * floorRise * 10) / 10 };
}

export function unitsOnFloor(t: Tower, floor: number): Unit[] {
  return Array.from({ length: unitCount(t) }, (_, i) => getUnit(t, floor, i + 1));
}

export function floorHeightOf(t: Tower, floor: number) {
  return t.use === "Commercial" && floor === 0 ? t.groundHeight ?? t.floorHeight : t.floorHeight;
}

/** base Y of a floor's slab */
export function floorBaseY(t: Tower, floor: number) {
  if (t.use === "Commercial") return floor === 0 ? 0 : (t.groundHeight ?? t.floorHeight) + (floor - 1) * t.floorHeight;
  return t.lobbyHeight + (floor - 1) * t.floorHeight;
}

export function towerHeight(t: Tower) {
  if (t.use === "Commercial") return (t.groundHeight ?? t.floorHeight) + (t.floors - 1) * t.floorHeight;
  return t.lobbyHeight + t.floors * t.floorHeight;
}

export function plateSize(t: Tower) {
  const ut = UNIT_TYPES[t.unitType];
  return { w: ut.width * t.cols, d: ut.depth * 2 + CORRIDOR, uw: ut.width, ud: ut.depth };
}

/** position & rotation of a unit group inside the tower (tower-local). Front units: 1..cols, rear: cols+1..2cols */
export function unitOffset(t: Tower, pos: number) {
  const { w, uw } = plateSize(t);
  const c = CORRIDOR / 2;
  if (pos <= t.cols) return { x: -w / 2 + (pos - 1) * uw, z: c, rot: 0 };
  const k = pos - t.cols - 1;
  return { x: w / 2 - k * uw, z: -c, rot: Math.PI };
}

/** which unit-local sides touch a neighbouring unit (solid party walls) */
export function partyWalls(t: Tower, pos: number) {
  const i = pos <= t.cols ? pos - 1 : pos - t.cols - 1;
  return { left: i > 0, right: i < t.cols - 1 };
}

/** unit-local (x, y, z) -> world */
export function unitToWorld(u: Unit, lx: number, ly: number, lz: number): [number, number, number] {
  const o = unitOffset(u.tower, u.pos);
  const cos = Math.cos(o.rot);
  const sin = Math.sin(o.rot);
  const rx = lx * cos + lz * sin;
  const rz = -lx * sin + lz * cos;
  return [u.tower.x + o.x + rx, floorBaseY(u.tower, u.floor) + ly, u.tower.z + o.z + rz];
}

export function formatPrice(lakh: number) {
  if (lakh >= 100) return `₹ ${(lakh / 100).toFixed(2)} Cr`;
  return `₹ ${lakh.toFixed(1)} L`;
}

export const PROJECT = {
  name: "Highstreet CBD",
  by: "AMGOC",
  tagline: "Elevate your dreams",
  sub: "South Maharashtra's largest development",
  address: "M6GG+8V4, Main Road, Opp. Hockey Stadium Chowk, Kalamba, Kolhapur, Maharashtra 416007",
  stats: [
    { label: "Land Area", value: "9 Acres" },
    { label: "Scheme", value: "Township" },
    { label: "Configuration", value: "2, 3, 4 BHK & Penthouses" },
    { label: "Price", value: "₹ 65 L onwards" },
    { label: "Status", value: "Ongoing" },
    { label: "Towers", value: "6 + Commercial" },
  ],
  phone: "090499 81030",
  office: "0231 2666 530",
  email: "info@amgoc.in",
  corporate: "7-B & 38-A-3, 2nd Floor, Millenia, Near Hotel Vrishali, Tarabai Park, Kolhapur 416002",
  credits: [
    ["Architect", "Vision Associates, Kolhapur"],
    ["Structural consultant", "Dr. A.B. Kulkarni & Associates"],
    ["Legal advisor", "Advocate Snehal Vankudre"],
  ],
};

export const RENDERS = {
  aerialDay: "/media/renders/aerial-day.jpg",
  aerialNight: "/media/renders/aerial-night.jpg",
  sunset: "/media/renders/towers-sunset.jpg",
  commercialCorner: "/media/renders/commercial-corner.jpg",
  commercialStreet: "/media/renders/commercial-street.jpg",
  retail: "/media/renders/retail-frontage.jpg",
  entrance: "/media/renders/entrance-gate.jpg",
  signage: "/media/renders/entrance-signage.jpg",
  driveway: "/media/renders/driveway.jpg",
  innerRoad: "/media/renders/inner-road.jpg",
  lawnCafe: "/media/renders/lawn-cafe.jpg",
  clubhouse: "/media/renders/clubhouse.jpg",
  temple: "/media/renders/temple.jpg",
  kids: "/media/renders/kids-play.jpg",
  basketball: "/media/renders/basketball.jpg",
  turf: "/media/renders/football-turf.jpg",
  pergola: "/media/renders/pergola.jpg",
  poolDeck: "/media/renders/pool-deck.jpg",
  poolWaterfall: "/media/renders/pool-waterfall.jpg",
  poolNight: "/media/renders/pool-night.jpg",
  courtyard: "/media/renders/courtyard-top.jpg",
};

export const GALLERY: { src: string; title: string }[] = [
  { src: RENDERS.aerialDay, title: "Township aerial" },
  { src: RENDERS.commercialCorner, title: "Highstreet commercial – corner" },
  { src: RENDERS.commercialStreet, title: "Retail frontage on main road" },
  { src: RENDERS.entrance, title: "Entrance gate" },
  { src: RENDERS.driveway, title: "Entry driveway" },
  { src: RENDERS.clubhouse, title: "Clubhouse" },
  { src: RENDERS.poolDeck, title: "Swimming pool deck" },
  { src: RENDERS.kids, title: "Kids' play area" },
  { src: RENDERS.basketball, title: "Basketball court" },
  { src: RENDERS.turf, title: "Football & cricket turf" },
  { src: RENDERS.temple, title: "Ganpati Mandir" },
  { src: RENDERS.lawnCafe, title: "Lawn café" },
  { src: RENDERS.sunset, title: "Residential towers at sunset" },
  { src: RENDERS.aerialNight, title: "Township by night" },
];

export const HIGHLIGHTS = [
  { title: "A life of wellness", body: "World-class recreation, sports and fitness facilities around a landscaped central courtyard.", image: RENDERS.poolDeck },
  { title: "A world of thoughtful design", body: "Warm bronze facades, deep balconies with planters, and efficient, vastu-aware layouts.", image: RENDERS.sunset },
  { title: "Embrace nature's magic", body: "Palm-lined driveways, lawns and gardens, with towers that look out over the city and Rankala Lake.", image: RENDERS.driveway },
];

export const AMENITIES: { group: string; items: string[]; image: string }[] = [
  {
    group: "Convenience",
    image: RENDERS.clubhouse,
    items: ["Guest Rooms", "Conference Hall", "Co-Study Space", "Library", "Co-Working Space", "Multipurpose Hall", "Crèche", "Party Lawn", "Ganpati Mandir"],
  },
  {
    group: "Sports & Fitness",
    image: RENDERS.basketball,
    items: ["Gym", "Basketball Court", "Indoor Games Room", "Yoga & Zumba Centre", "Multipurpose Play Court", "Football & Cricket Turf", "Swimming Pool", "Jogging Track"],
  },
  {
    group: "Lifestyle & Wellness",
    image: RENDERS.kids,
    items: ["Amphitheatre", "Senior Citizens Area", "Pets Park", "Poolside Deck", "Kids' Play Area", "Nature Walk", "Gazebo", "Water Fountain", "Trampoline Area"],
  },
];

/** 3D hotspots on the campus, with the matching render from the walkthrough */
export const HOTSPOTS: { name: string; p: [number, number]; image: string }[] = [
  { name: "Entrance Gate", p: [6, 104], image: RENDERS.entrance },
  { name: "Swimming Pool", p: [-30, -22], image: RENDERS.poolDeck },
  { name: "Basketball Court", p: [-30, -45], image: RENDERS.basketball },
  { name: "Football Turf", p: [-70, -30], image: RENDERS.turf },
  { name: "Kids' Play Area", p: [-5, -28], image: RENDERS.kids },
  { name: "Clubhouse", p: [35, 10], image: RENDERS.clubhouse },
  { name: "Lawn Café", p: [40, -32], image: RENDERS.lawnCafe },
  { name: "Ganpati Mandir", p: [55, -10], image: RENDERS.temple },
  { name: "Retail Frontage", p: [62, 100], image: RENDERS.retail },
];

export const LOCATIONS = [
  { name: "North Star Super Speciality Hospital", km: 1 },
  { name: "Aster Aadhar Hospital", km: 2.2 },
  { name: "Shivaji University", km: 2.8 },
  { name: "Buds School", km: 3.3 },
  { name: "Mahalaxmi Mandir", km: 3.4 },
  { name: "Rankala Lake", km: 3.5 },
  { name: "Shantiniketan School", km: 4.8 },
  { name: "Kolhapur Airport", km: 8.9 },
];
