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
   * How the flat's own brochure page relates to unit-local axes: maps an offset on the page image (dx right, dy down)
   * to a unit-local offset (dx, dz). Used to place the flat on the key plan in the same orientation the page shows.
   */
  page?: Mat2;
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
    /** front door: on `side` of `room` (default z0, the corridor side), centred at `at` along that side */
    entry: { room: string; at?: number; side?: "z0" | "z1" | "x0" | "x1" };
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

/** 2×2 integer matrix [a, b, c, d]: (dx, dy) → (a·dx + b·dy, c·dx + d·dy) */
export type Mat2 = [number, number, number, number];
const ID: Mat2 = [1, 0, 0, 1];

/**
 * Converts rooms traced (in pixels) off a brochure floor-plan image into unit-local metres.
 * `pxPerFt` comes from the printed room dimensions. The front door must end up on the z=0 side:
 * by default the entrance is at the top of the image; `flip` (entrance at the bottom) turns the plan 180°,
 * `turn` (entrance on the right) turns it 90°, `turn: "left"` (entrance on the left) the other way.
 */
function traced(o: {
  pxPerFt: number;
  flip?: boolean;
  turn?: boolean | "left";
  rooms: [string, string, RoomKind, Px][];
  voids: Px[];
  /** door centre is in pixels along the shared edge */
  doors: [string, string, number?][];
  open: [string, string][];
  /** `at`: pixel along the entrance edge (an x pixel, or a y pixel when `turn`) */
  entry: { room: string; at?: number; side?: "z0" | "z1" | "x0" | "x1" };
  source: string;
}) {
  const s = 0.3048 / o.pxPerFt;
  const all = [...o.rooms.map((q) => q[3]), ...o.voids];
  const L = Math.min(...all.map((p) => p[0])), T = Math.min(...all.map((p) => p[1]));
  const R = Math.max(...all.map((p) => p[2])), Bt = Math.max(...all.map((p) => p[3]));
  const m = (v: number) => Math.round(v * s * 1000) / 1000;
  // image pixel → unit-local metres
  const left = o.turn === "left";
  const lx = (px: number, py: number) => (left ? m(Bt - py) : o.turn ? m(py - T) : o.flip ? m(R - px) : m(px - L));
  const lz = (px: number, py: number) => (left ? m(px - L) : o.turn ? m(R - px) : o.flip ? m(Bt - py) : m(py - T));
  const rect = ([a, b, c, d]: Px) => {
    const x0 = Math.min(lx(a, b), lx(c, d)), x1 = Math.max(lx(a, b), lx(c, d));
    const z0 = Math.min(lz(a, b), lz(c, d)), z1 = Math.max(lz(a, b), lz(c, d));
    return { x: x0, z: z0, w: x1 - x0, d: z1 - z0 };
  };
  const px = Object.fromEntries(o.rooms.map((q) => [q[0], q[3]]));
  // a door position is a y pixel if the two rooms meet on a vertical image edge, else an x pixel
  const along = (a: string, b: string, v?: number) => {
    if (v === undefined) return undefined;
    const A = px[a], B = px[b];
    const vertical = A[2] === B[0] || A[0] === B[2];
    if (o.turn) return vertical ? lx(0, v) : lz(v, 0);
    return vertical ? lz(0, v) : lx(v, 0);
  };
  const page: Mat2 = left ? [0, -1, 1, 0] : o.turn ? [0, 1, -1, 0] : o.flip ? [-1, 0, 0, -1] : ID;
  return {
    width: o.turn ? m(Bt - T) : m(R - L),
    depth: o.turn ? m(R - L) : m(Bt - T),
    page,
    rooms: o.rooms.map(([id, name, kind, p]) => ({ id, name, kind, ...rect(p) })),
    plan: {
      doors: o.doors.map(([a, b, v]) => [a, b, along(a, b, v)] as [string, string, number?]),
      open: o.open,
      entry: {
        room: o.entry.room,
        side: o.entry.side,
        // on the corridor side `at` is an x pixel; on a side wall (x0/x1) it is a y pixel
        at: o.entry.at === undefined ? undefined : o.entry.side === "x0" || o.entry.side === "x1" ? lz(0, o.entry.at) : o.turn ? lx(0, o.entry.at) : lx(o.entry.at, 0),
      },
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
  source: "C Tower typical floor plan, 2 series (amgoc.in); rooms and doors from the Blender trace (blender-tour/c-3bhk)",
  pxPerFt: 32.8,
  flip: false,
  rooms: [
    ["foy", "Entrance Lobby", "foyer", [215.3, 84.4, 388.2, 259.1]],
    ["liv", "Living", "living", [33.1, 259.1, 388.2, 787.4]],
    ["bal", "Balcony", "balcony", [33.1, 787.4, 388.2, 999.5]],
    ["din", "Dining", "dining", [388.2, 259.1, 690.3, 553.4]],
    ["kit", "Kitchen", "kitchen", [388.2, 553.4, 690.3, 832.1]],
    ["ut", "Utility", "utility", [388.2, 832.1, 690.3, 997.4]],
    ["wash", "Wash Area", "passage", [690.3, 259.1, 811.2, 432.8]],
    ["ct", "Common Toilet", "bath", [811.2, 259.1, 1037.6, 432.8]],
    ["psg", "Passage", "passage", [690.3, 432.8, 1234.2, 561.7]],
    ["tl3", "Bedroom 3 Toilet", "bath", [1037.6, 36.6, 1218.8, 311.1]],
    ["wd3", "Bedroom 3 Wardrobe", "walkin", [1108.6, 311.1, 1218.8, 432.8]],
    ["bed3", "Bedroom 3", "bedroom", [1218.8, 82.3, 1617.1, 432.8]],
    ["mbr", "Master Bedroom", "master", [1234.2, 432.8, 1617.1, 903.8]],
    ["dr", "Master Dressing", "walkin", [1037.6, 561.7, 1234.2, 677.1]],
    ["tlm", "Master Toilet", "bath", [1037.6, 677.1, 1234.2, 904.9]],
    ["mbay", "Master Bay", "master", [1234.2, 903.8, 1445.2, 985]],
    ["bed2", "Bedroom 2", "bedroom", [690.3, 561.7, 1037.6, 909]],
    ["b2bay", "Bedroom 2 Bay", "bedroom", [690.3, 909, 860.6, 981.8]],
  ],
  voids: [[1037.6, 311.1, 1108.6, 432.8]],
  doors: [
    ["kit", "ut", 515.3],
    ["wash", "ct", 388.6],
    ["tl3", "bed3", 132.7],
    ["wd3", "psg", 1156],
    ["dr", "psg", 1156],
    ["tlm", "mbr", 852.4],
    ["bed2", "psg", 744.8],
    ["liv", "bal", 212.2],
  ],
  open: [["foy", "liv"], ["liv", "din"], ["din", "kit"], ["din", "psg"], ["wash", "psg"], ["wd3", "bed3"], ["dr", "mbr"], ["mbay", "mbr"], ["b2bay", "bed2"]],
  entry: { room: "foy", side: "x0", at: 193.6 },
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

/** E Tower, 2 series (end flats): flats 302, 402, 702, 802, 1102, 1202, 1502 & 1602 */
const PLAN_2BHK_END = traced({
  source: "E Tower typical floor plan, 2 series (amgoc.in)",
  pxPerFt: 28.8,
  flip: true,
  rooms: [
    ["foy", "Entrance Lobby", "foyer", [125, 805, 265, 945]],
    ["liv", "Living", "living", [125, 385, 410, 805]],
    ["bal", "Balcony", "balcony", [125, 240, 410, 385]],
    ["din", "Dining", "dining", [410, 310, 660, 535]],
    ["kit", "Kitchen", "kitchen", [410, 535, 660, 815]],
    ["ut", "Utility", "utility", [410, 815, 660, 930]],
    ["psg", "Passage", "passage", [660, 430, 810, 645]],
    ["tl1", "Master Toilet", "bath", [660, 190, 810, 430]],
    ["ct", "Common Toilet", "bath", [660, 645, 810, 830]],
    ["mbr", "Master Bedroom", "master", [810, 190, 1105, 535]],
    ["bed2", "Bedroom", "bedroom", [810, 535, 1105, 830]],
  ],
  voids: [],
  doors: [
    ["mbr", "psg", 505],
    ["bed2", "psg", 590],
    ["tl1", "psg", 760],
    ["ct", "psg", 760],
    ["ut", "kit", 520],
    ["liv", "bal"],
  ],
  open: [
    ["liv", "foy"],
    ["liv", "din"],
    ["din", "kit"],
    ["din", "psg"],
  ],
  entry: { room: "foy", at: 190 },
});

/** D Tower, 8 series: flats 308, 408, 708, 808, 1108, 1208, 1508 & 1608 (entrance on the right of the page) */
const PLAN_2BHK_D = traced({
  source: "D Tower typical floor plan, 8 series (amgoc.in)",
  pxPerFt: 28,
  turn: true,
  rooms: [
    ["foy", "Entrance Lobby", "foyer", [885, 245, 1045, 355]],
    ["liv", "Living", "living", [750, 355, 1045, 705]],
    ["din", "Dining", "dining", [570, 355, 750, 545]],
    ["bal", "Balcony", "balcony", [570, 545, 750, 730]],
    ["kit", "Kitchen", "kitchen", [570, 80, 780, 355]],
    ["ut", "Utility", "utility", [780, 150, 885, 355]],
    ["lob", "Lobby", "passage", [420, 245, 570, 435]],
    ["tl1", "Toilet", "bath", [420, 80, 570, 245]],
    ["tl2", "Master Toilet", "bath", [420, 435, 570, 650]],
    ["bed2", "Bedroom", "bedroom", [105, 80, 420, 350]],
    ["mbr", "Master Bedroom", "master", [105, 350, 420, 650]],
  ],
  voids: [[780, 80, 885, 150]],
  doors: [
    ["bed2", "lob", 300],
    ["mbr", "lob", 395],
    ["tl1", "lob", 495],
    ["tl2", "lob", 495],
    ["ut", "kit", 300],
    ["din", "bal"],
  ],
  open: [
    ["lob", "kit"],
    ["lob", "din"],
    ["kit", "din"],
    ["kit", "liv"],
    ["din", "liv"],
    ["liv", "foy"],
  ],
  entry: { room: "foy", at: 300 },
});

/** C Tower, 1 series: flats 101, 201, 501 … 1601 (4 series is its mirror). Its utility projects down beside the 2 series entrance. */
const PLAN_3BHK_C1 = traced({
  source: "C Tower typical floor plan, 1 series (amgoc.in)",
  pxPerFt: 22,
  flip: true,
  rooms: [
    ["foy", "Entrance Lobby", "foyer", [215, 630, 330, 740]],
    ["liv", "Living", "living", [100, 295, 335, 630]],
    ["bal", "Balcony", "balcony", [100, 165, 335, 295]],
    ["din", "Dining", "dining", [335, 285, 540, 520]],
    ["kit", "Kitchen", "kitchen", [335, 520, 540, 715]],
    ["ut", "Utility", "utility", [340, 715, 465, 850]],
    ["psg", "Passage", "passage", [540, 440, 890, 520]],
    ["bed2", "Bedroom 2", "bedroom", [540, 165, 760, 440]],
    ["tl1", "Bedroom 3 Toilet", "bath", [760, 215, 890, 370]],
    ["dr1", "Dress", "passage", [760, 370, 890, 440]],
    ["bed3", "Bedroom 3", "bedroom", [890, 165, 1140, 440]],
    ["tl2", "Common Toilet", "bath", [545, 520, 760, 630]],
    ["tl3", "Master Toilet", "bath", [760, 520, 890, 715]],
    ["mbr", "Master Bedroom", "master", [890, 440, 1140, 735]],
  ],
  voids: [],
  doors: [
    ["bed2", "psg", 650],
    ["tl1", "dr1", 825],
    ["bed3", "dr1", 405],
    ["tl2", "psg", 650],
    ["mbr", "psg", 480],
    ["tl3", "mbr", 650],
    ["ut", "kit", 400],
    ["liv", "bal"],
  ],
  open: [
    ["liv", "din"],
    ["liv", "foy"],
    ["din", "kit"],
    ["din", "psg"],
    ["dr1", "psg"],
  ],
  entry: { room: "foy", at: 270 },
});

/** D Tower, 1 series: flats 301, 401, 701, 801, 1101, 1201, 1501 & 1601 (4 series is its mirror) */
const PLAN_2BHK_D1 = traced({
  source: "D Tower typical floor plan, 1 series (amgoc.in)",
  pxPerFt: 26.5,
  flip: true,
  rooms: [
    ["foy", "Entrance Lobby", "foyer", [800, 480, 945, 580]],
    ["liv", "Living", "living", [800, 175, 1060, 480]],
    ["bal", "Balcony", "balcony", [800, 60, 1060, 175]],
    ["din", "Dining", "dining", [595, 285, 800, 450]],
    ["kit", "Kitchen", "kitchen", [585, 450, 800, 645]],
    ["ut", "Utility", "utility", [490, 450, 585, 645]],
    ["psg", "Passage", "passage", [350, 350, 595, 450]],
    ["tl1", "Toilet", "bath", [455, 175, 580, 350]],
    ["tl2", "Master Toilet", "bath", [355, 450, 490, 645]],
    ["bed2", "Bedroom", "bedroom", [160, 65, 445, 350]],
    ["mbr", "Master Bedroom", "master", [50, 350, 350, 645]],
  ],
  voids: [],
  doors: [
    ["bed2", "psg", 400],
    ["mbr", "psg", 400],
    ["tl1", "psg", 520],
    ["tl2", "psg", 420],
    ["ut", "kit", 550],
    ["liv", "bal"],
  ],
  open: [
    ["psg", "din"],
    ["din", "liv"],
    ["din", "kit"],
    ["liv", "foy"],
  ],
  entry: { room: "foy", at: 880 },
});

/** D Tower, 2 series: flats 302 … 1602 (3, 6 & 7 series are its mirrors) — the kitchen projects out of the block */
const PLAN_2BHK_D2 = traced({
  source: "D Tower typical floor plan, 2 series (amgoc.in)",
  pxPerFt: 28,
  turn: "left",
  rooms: [
    ["foy", "Entrance Lobby", "foyer", [150, 495, 310, 590]],
    ["liv", "Living", "living", [175, 140, 455, 495]],
    ["bal", "Balcony", "balcony", [175, 20, 455, 140]],
    ["lob", "Lobby", "passage", [310, 495, 455, 570]],
    ["din", "Dining", "dining", [455, 430, 700, 570]],
    ["psg", "Passage", "passage", [455, 345, 885, 430]],
    ["tl1", "Toilet", "bath", [700, 430, 885, 570]],
    ["tl2", "Master Toilet", "bath", [885, 345, 1025, 570]],
    ["bed2", "Bedroom", "bedroom", [455, 20, 745, 345]],
    ["mbr", "Master Bedroom", "master", [745, 20, 1025, 345]],
    ["kit", "Kitchen", "kitchen", [310, 570, 555, 745]],
    ["ut", "Utility", "utility", [310, 745, 555, 850]],
  ],
  voids: [],
  doors: [
    ["bed2", "psg", 600],
    ["mbr", "psg", 800],
    ["tl1", "psg", 790],
    ["tl2", "psg", 390],
    ["ut", "kit", 430],
    ["liv", "bal"],
  ],
  open: [
    ["liv", "foy"],
    ["lob", "foy"],
    ["lob", "liv"],
    ["lob", "kit"],
    ["lob", "din"],
    ["din", "psg"],
    ["liv", "psg"],
    ["din", "kit"],
  ],
  entry: { room: "foy", at: 545 },
});

/** B Tower, 2 series: flats 102, 202, 502 … 1402. An L wrapped round the lift core; the front door opens off the lift lobby at the top */
const PLAN_4BHK_B2 = traced({
  source: "B Tower typical floor plan, 2 series (amgoc.in)",
  pxPerFt: 18.7,
  rooms: [
    ["foy", "Entrance Lobby", "foyer", [750, 405, 860, 515]],
    ["mps", "Master Lobby", "passage", [860, 295, 920, 515]],
    ["mbr", "Master Bedroom", "master", [755, 90, 1015, 295]],
    ["mbal", "Master Balcony", "balcony", [1015, 90, 1140, 295]],
    ["wim", "Master Walk-in", "walkin", [920, 295, 1135, 405]],
    ["tlm", "Master Toilet", "bath", [920, 405, 1080, 515]],
    ["liv", "Living / Dining", "living", [570, 515, 1005, 745]],
    ["bal", "Balcony", "balcony", [1005, 515, 1140, 745]],
    ["st", "Store", "storage", [460, 565, 570, 745]],
    ["tl1", "Common Toilet", "bath", [345, 610, 460, 745]],
    ["psg", "Passage", "passage", [365, 745, 855, 825]],
    ["bed2", "Bedroom 2", "bedroom", [155, 750, 365, 1010]],
    ["bal2", "Bedroom 2 Balcony", "balcony", [155, 1010, 365, 1100]],
    ["bed3", "Bedroom 3", "bedroom", [365, 825, 570, 1095]],
    ["kit", "Kitchen", "kitchen", [570, 825, 750, 1000]],
    ["ut", "Utility", "utility", [570, 1000, 750, 1100]],
    ["tl4", "Bedroom 4 Toilet", "bath", [750, 825, 855, 1000]],
    ["bed4", "Bedroom 4", "bedroom", [855, 750, 1135, 1010]],
  ],
  voids: [[1080, 405, 1140, 515]],
  doors: [
    ["mbr", "mps", 890],
    ["tlm", "wim", 1000],
    ["tl1", "psg", 410],
    ["st", "psg", 515],
    ["bed2", "psg", 790],
    ["bed3", "psg", 470],
    ["tl4", "psg", 800],
    ["bed4", "psg", 790],
    ["ut", "kit", 660],
    ["bed2", "bal2"],
    ["liv", "bal"],
    ["mbr", "mbal"],
  ],
  open: [
    ["foy", "mps"],
    ["wim", "mps"],
    ["liv", "foy"],
    ["liv", "psg"],
    ["kit", "psg"],
  ],
  entry: { room: "foy", at: 800 },
});

/** B Tower, 3 series: flats 103, 203, 503, 603, 903, 1003, 1303 & 1403 */
const PLAN_3BHK_B = traced({
  source: "B Tower typical floor plan, 3 series (amgoc.in)",
  pxPerFt: 25.3,
  rooms: [
    ["foy", "Entrance Lobby", "foyer", [1020, 145, 1160, 275]],
    ["bal", "Balcony", "balcony", [640, 145, 1020, 275]],
    ["liv", "Living / Dining", "living", [640, 275, 1160, 595]],
    ["mbr", "Master Bedroom", "master", [150, 275, 500, 595]],
    ["tlm", "Master Toilet", "bath", [500, 275, 640, 490]],
    ["mps", "Master Lobby", "passage", [500, 490, 640, 595]],
    ["psg", "Passage", "passage", [375, 595, 905, 700]],
    ["bed2", "Bedroom 2", "bedroom", [100, 595, 375, 935]],
    ["tl2", "Common Toilet", "bath", [375, 700, 520, 935]],
    ["kit", "Kitchen", "kitchen", [520, 700, 770, 940]],
    ["ut", "Utility", "utility", [520, 940, 770, 1040]],
    ["tl3", "Bedroom 3 Toilet", "bath", [770, 700, 905, 935]],
    ["bed3", "Bedroom 3", "bedroom", [905, 595, 1160, 935]],
  ],
  voids: [
    [500, 145, 640, 275],
    [375, 935, 520, 1040],
    [770, 935, 905, 1040],
  ],
  doors: [
    ["mbr", "psg", 440],
    ["tlm", "mps", 570],
    ["bed2", "psg", 650],
    ["tl2", "psg", 450],
    ["ut", "kit", 645],
    ["tl3", "bed3", 820],
    ["bed3", "psg", 650],
    ["liv", "bal"],
  ],
  open: [
    ["mps", "mbr"],
    ["mps", "psg"],
    ["liv", "psg"],
    ["liv", "foy"],
    ["kit", "psg"],
  ],
  entry: { room: "foy", at: 1090 },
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
  "3bhk-c1": {
    id: "3bhk-c1",
    label: "3 BHK Residence (corner balcony)",
    short: "3 BHK",
    ...PLAN_3BHK_C1,
    carpetSqft: 1032, // 95.88 m²
    superSqft: 1594, // 148.08 m² total chargeable
    priceLakh: 113, // estimate: 3 BHK "from" price scaled by chargeable area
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
  "2bhk-end": {
    id: "2bhk-end",
    label: "2 BHK Residence (corner)",
    short: "2 BHK",
    ...PLAN_2BHK_END,
    carpetSqft: 679, // 63.04 m²
    superSqft: 1058, // 98.30 m² total chargeable
    priceLakh: 64, // estimate: 2 BHK "from" price scaled by chargeable area
  },
  "2bhk-d": {
    id: "2bhk-d",
    label: "2 BHK Residence",
    short: "2 BHK",
    ...PLAN_2BHK_D,
    carpetSqft: 639, // 59.39 m²
    superSqft: 957, // 88.91 m² total chargeable
    priceLakh: 58, // estimate: 2 BHK "from" price scaled by chargeable area
  },
  "2bhk-d1": {
    id: "2bhk-d1",
    label: "2 BHK Residence (east–west)",
    short: "2 BHK",
    ...PLAN_2BHK_D1,
    carpetSqft: 626, // 58.20 m²
    superSqft: 943, // 87.63 m² total chargeable
    priceLakh: 57, // estimate: 2 BHK "from" price scaled by chargeable area
  },
  "2bhk-d2": {
    id: "2bhk-d2",
    label: "2 BHK Residence (garden)",
    short: "2 BHK",
    ...PLAN_2BHK_D2,
    carpetSqft: 604, // 56.12 m²
    superSqft: 933, // 86.72 m² total chargeable
    priceLakh: 57, // estimate: 2 BHK "from" price scaled by chargeable area
  },
  "4bhk-b2": {
    id: "4bhk-b2",
    label: "4 BHK Residence (wrap-around)",
    short: "4 BHK",
    ...PLAN_4BHK_B2,
    carpetSqft: 1430, // 132.83 m²
    superSqft: 2354, // 218.68 m² total chargeable
    priceLakh: 160, // estimate: 4 BHK "from" price scaled by chargeable area
  },
  "3bhk-b": {
    id: "3bhk-b",
    label: "3 BHK Residence",
    short: "3 BHK",
    ...PLAN_3BHK_B,
    carpetSqft: 1126, // 104.58 m²
    superSqft: 1735, // 161.23 m² total chargeable
    priceLakh: 123, // estimate: 3 BHK "from" price scaled by chargeable area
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

/* ------------------------------------------------------------------ floor layouts traced from the key plans */

/**
 * How a flat sits on the key plan, relative to how its own brochure page draws it (image axes, y down):
 * id = as drawn, mx / my = mirrored left-right / top-bottom, r180 = turned round, r90 / r270 = turned clockwise / anticlockwise.
 */
export type Orient = "id" | "mx" | "my" | "r180" | "r90" | "r270";
const ORIENT: Record<Orient, Mat2> = { id: ID, mx: [-1, 0, 0, 1], my: [1, 0, 0, -1], r180: [-1, 0, 0, -1], r90: [0, -1, 1, 0], r270: [0, 1, -1, 0] };

/** one flat on a typical floor: `pos` is the series number (flat 501 = floor 5, series 1); `at` = its centre on the key plan */
export interface Slot {
  pos: number;
  type: string;
  at: [number, number];
  o: Orient;
}
export type CoreKind = "lobby" | "lift" | "stair" | "duct" | "refuge" | "terrace";
/** shared parts of a floor (key-plan pixels). `floors` limits a part to some floors (refuge 7 & 12, terrace on 1) */
export interface CorePart {
  kind: CoreKind;
  r: Px;
  floors?: number[];
}
export interface FloorLayout {
  source: string;
  /** key-plan pixels per metre */
  pxPerM: number;
  /** image right = tower +x, image down = tower +z; the footprint's bounding box is centred on the tower position */
  slots: Slot[];
  core: CorePart[];
}

const REFUGE = [7, 12];

/** C Tower key plan: 4 × 3 BHK around a central lift lobby (2 lifts, 2 staircases) */
const LAYOUT_C: FloorLayout = {
  source: "C Tower key plan (amgoc.in)",
  pxPerM: 49.5,
  slots: [
    // C pages are drawn north-up like the key plan: 1 series as drawn (4 mirrored), 2 series as drawn (3 mirrored)
    { pos: 1, type: "3bhk-c1", at: [1485, 278], o: "id" },
    { pos: 2, type: "3bhk", at: [1490, 645], o: "id" },
    { pos: 3, type: "3bhk", at: [425, 645], o: "mx" },
    { pos: 4, type: "3bhk-c1", at: [430, 278], o: "mx" },
  ],
  core: [
    { kind: "lobby", r: [715, 362, 1205, 515] },
    { kind: "lobby", r: [980, 262, 1125, 362] },
    { kind: "lift", r: [797, 215, 887, 357] },
    { kind: "lift", r: [895, 265, 980, 357] },
    { kind: "duct", r: [797, 100, 890, 215] },
    { kind: "duct", r: [797, 515, 845, 660] },
    { kind: "stair", r: [960, 100, 1125, 262] },
    { kind: "stair", r: [960, 515, 1125, 660] },
    { kind: "refuge", r: [797, 662, 1125, 822], floors: REFUGE },
    { kind: "terrace", r: [797, 662, 1125, 822], floors: [1] },
  ],
};

/** E Tower key plan: 8 × 2 BHK on a central passage (3 lifts, main + fire staircase) */
const LAYOUT_E: FloorLayout = {
  source: "E Tower key plan (amgoc.in)",
  pxPerM: 27.7,
  slots: [
    { pos: 1, type: "2bhk", at: [1015, 165], o: "id" },
    { pos: 2, type: "2bhk-end", at: [1329, 165], o: "id" },
    { pos: 3, type: "2bhk-end", at: [1335, 470], o: "my" },
    { pos: 4, type: "2bhk", at: [1018, 470], o: "my" },
    { pos: 5, type: "2bhk", at: [480, 470], o: "my" },
    { pos: 6, type: "2bhk-end", at: [172, 470], o: "r180" },
    { pos: 7, type: "2bhk-end", at: [163, 165], o: "mx" },
    { pos: 8, type: "2bhk", at: [480, 165], o: "id" },
  ],
  core: [
    { kind: "lobby", r: [372, 295, 1215, 345] },
    { kind: "lobby", r: [645, 250, 852, 365] },
    { kind: "stair", r: [765, 170, 852, 290] },
    { kind: "lift", r: [645, 335, 700, 410] },
    { kind: "lift", r: [705, 365, 755, 420] },
    { kind: "lift", r: [757, 360, 812, 415] },
    { kind: "duct", r: [852, 340, 905, 410] },
    { kind: "stair", r: [700, 420, 852, 500] },
    { kind: "refuge", r: [700, 95, 852, 250], floors: REFUGE },
  ],
};

/** D Tower key plan: 8 × 2 BHK on an H of 1.2 m passages around the core (3 lifts, 2 staircases) */
const LAYOUT_D: FloorLayout = {
  source: "D Tower key plan (amgoc.in)",
  pxPerM: 31,
  slots: [
    // every D page is drawn north-up like the key plan, so each flat is its own page as drawn, or a mirror of it
    { pos: 1, type: "2bhk-d1", at: [315, 185], o: "id" },
    { pos: 2, type: "2bhk-d2", at: [645, 213], o: "id" },
    { pos: 3, type: "2bhk-d2", at: [1100, 213], o: "mx" },
    { pos: 4, type: "2bhk-d1", at: [1450, 185], o: "mx" },
    { pos: 5, type: "2bhk-d", at: [1450, 497], o: "mx" },
    { pos: 6, type: "2bhk-d2", at: [1100, 545], o: "r180" },
    { pos: 7, type: "2bhk-d2", at: [640, 545], o: "my" },
    { pos: 8, type: "2bhk-d", at: [292, 497], o: "id" },
  ],
  core: [
    { kind: "lobby", r: [490, 360, 1250, 400] },
    { kind: "lobby", r: [455, 250, 490, 500] },
    { kind: "lobby", r: [1250, 250, 1290, 500] },
    { kind: "lobby", r: [780, 260, 965, 460] },
    { kind: "stair", r: [850, 170, 940, 260] },
    { kind: "stair", r: [850, 460, 940, 560] },
    { kind: "lift", r: [845, 265, 900, 330] },
    { kind: "lift", r: [905, 265, 965, 330] },
    { kind: "lift", r: [865, 400, 960, 460] },
    { kind: "refuge", r: [780, 560, 965, 660], floors: REFUGE },
  ],
};

/** B Tower key plan: L-shaped, 2 × 4 BHK + 1 × 3 BHK (2 lifts, main + fire staircase) */
const LAYOUT_B: FloorLayout = {
  source: "B Tower key plan (amgoc.in)",
  pxPerM: 29.2,
  slots: [
    { pos: 1, type: "4bhk", at: [482, 265], o: "id" },
    { pos: 2, type: "4bhk-b2", at: [512, 772], o: "id" },
    { pos: 3, type: "3bhk-b", at: [90, 855], o: "id" },
  ],
  core: [
    { kind: "stair", r: [365, 405, 500, 495] },
    { kind: "lift", r: [365, 495, 455, 550] },
    { kind: "lift", r: [405, 555, 460, 600] },
    { kind: "stair", r: [365, 600, 510, 690] },
    { kind: "lobby", r: [455, 405, 555, 732] },
    { kind: "lobby", r: [285, 690, 555, 732] },
    { kind: "terrace", r: [555, 465, 715, 550], floors: [1] },
    { kind: "refuge", r: [555, 465, 715, 550], floors: REFUGE },
  ],
};

export const CORRIDOR = 3;

/** commercial block: `cols` suites either side of a central corridor (metres, so pxPerM = 1) */
function corridorLayout(type: string, cols: number): FloorLayout {
  const ut = UNIT_TYPES[type];
  const w = ut.width * cols, c = CORRIDOR / 2;
  const slots: Slot[] = [];
  for (let i = 0; i < cols; i++) slots.push({ pos: i + 1, type, at: [-w / 2 + (i + 0.5) * ut.width, c + ut.depth / 2], o: "id" });
  for (let k = 0; k < cols; k++) slots.push({ pos: cols + k + 1, type, at: [w / 2 - (k + 0.5) * ut.width, -(c + ut.depth / 2)], o: "r180" });
  return { source: "estimate", pxPerM: 1, slots, core: [{ kind: "lobby", r: [-w / 2, -c, w / 2, c] }, { kind: "lift", r: [-1.6, -0.65, 1.6, 0.65] }] };
}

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
  /** lay the key plan a quarter turn round on site (the master plan stands E north–south) */
  turn?: boolean;
  /** headline flat type (marketing filters); the flats themselves come from `layout` */
  unitType: string;
  layout: FloorLayout;
  penthouseFrom?: number;
  shopFloorsBelow?: number;
  facing: string;
  rearFacing: string;
  image: string;
}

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
    layout: corridorLayout("office", 4),
    shopFloorsBelow: 1,
    facing: "Main road",
    rearFacing: "Township driveway",
    image: "/media/renders/commercial-corner.jpg",
  },
  {
    id: "B",
    name: "Tower B",
    use: "Residential",
    tagline: "3 flats a floor: two 4 BHK homes with walk-in wardrobes and one 3 BHK",
    x: 4.5,
    z: 14,
    floors: 16,
    floorHeight: 3.2,
    lobbyHeight: 4.5,
    unitType: "4bhk",
    layout: LAYOUT_B,
    facing: "Front lawn & main road",
    rearFacing: "Central courtyard",
    image: "/media/renders/towers-sunset.jpg",
  },
  {
    id: "C",
    name: "Tower C",
    use: "Residential",
    tagline: "4 × 3 BHK a floor around the lift lobby, every bedroom with its own toilet",
    x: -38,
    z: 20,
    floors: 16,
    floorHeight: 3.2,
    lobbyHeight: 4.5,
    unitType: "3bhk",
    layout: LAYOUT_C,
    facing: "Front lawn & main road",
    rearFacing: "Central courtyard",
    image: "/media/renders/inner-road.jpg",
  },
  {
    id: "D",
    name: "Tower D",
    use: "Residential",
    tagline: "8 × 2 BHK a floor overlooking the green lawns",
    x: -90,
    z: 18,
    floors: 16,
    floorHeight: 3.2,
    lobbyHeight: 4.5,
    unitType: "2bhk-d",
    layout: LAYOUT_D,
    facing: "Front lawn",
    rearFacing: "Football turf",
    image: "/media/renders/driveway.jpg",
  },
  {
    id: "E",
    name: "Tower E",
    use: "Residential",
    tagline: "8 × 2 BHK a floor facing the courtyard",
    x: -105,
    z: -45,
    turn: true,
    floors: 16,
    floorHeight: 3.2,
    lobbyHeight: 4.5,
    unitType: "2bhk",
    layout: LAYOUT_E,
    facing: "Central courtyard",
    rearFacing: "Rankala Lake side",
    image: "/media/renders/football-turf.jpg",
  },
  {
    // no brochure for F: the master layout plan draws it like D
    id: "F",
    name: "Tower F",
    use: "Residential",
    tagline: "8 × 2 BHK a floor above the pool deck",
    x: -64,
    z: -75,
    floors: 16,
    floorHeight: 3.2,
    lobbyHeight: 4.5,
    unitType: "2bhk-d",
    layout: LAYOUT_D,
    facing: "Pool & courtyard",
    rearFacing: "Rankala Lake side",
    image: "/media/renders/pool-deck.jpg",
  },
  {
    // no brochure for G: the master layout plan draws it like E
    id: "G",
    name: "Tower G",
    use: "Residential",
    tagline: "8 × 2 BHK a floor by the clubhouse",
    x: -6.5,
    z: -77,
    floors: 16,
    floorHeight: 3.2,
    lobbyHeight: 4.5,
    unitType: "2bhk",
    layout: LAYOUT_E,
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

export function slotOf(t: Tower, pos: number) {
  return t.layout.slots.find((q) => q.pos === pos) ?? t.layout.slots[0];
}

export function unitTypeFor(t: Tower, floor: number, pos = t.layout.slots[0].pos): UnitType {
  if (t.penthouseFrom && floor >= t.penthouseFrom && UNIT_TYPES.penthouse) return UNIT_TYPES.penthouse;
  if (t.shopFloorsBelow !== undefined && floor < t.shopFloorsBelow) return UNIT_TYPES.shop;
  return UNIT_TYPES[slotOf(t, pos).type];
}

export function unitCount(t: Tower) {
  return t.layout.slots.length;
}

/** flat number as printed on the plans: floor 5, series 1 → 501 */
export function flatNo(floor: number, pos: number) {
  return floor * 100 + pos;
}

export function getUnit(t: Tower, floor: number, pos: number): Unit {
  const type = unitTypeFor(t, floor, pos);
  const id = `${t.id}-${flatNo(floor, pos)}`;
  const h = hash(id);
  const status: Status = h < 0.55 ? "available" : h < 0.85 ? "booked" : "hold";
  const front = unitOffset(t, pos).cz > 0;
  const facing = front ? t.facing : t.rearFacing;
  const floorRise = 1 + floor * 0.006 + (front ? 0.03 : 0);
  return { id, tower: t, floor, pos, type, status, facing, price: Math.round(type.priceLakh * floorRise * 10) / 10 };
}

export function unitsOnFloor(t: Tower, floor: number): Unit[] {
  return t.layout.slots.map((q) => getUnit(t, floor, q.pos));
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

const mul = (a: Mat2, b: Mat2): Mat2 => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3]];
const tr = (a: Mat2): Mat2 => [a[0], a[2], a[1], a[3]];

export interface UnitFrame {
  /** tower-local position of the unit-local origin (the flat's entry-left corner) */
  x: number;
  z: number;
  /** group rotation.y and x-scale (−1 = mirrored flat) */
  rot: number;
  m: 1 | -1;
  /** unit-local → tower-local matrix on (x, z) */
  M: Mat2;
  /** tower-local centre of the flat */
  cx: number;
  cz: number;
  /** footprint in tower-local axes */
  w: number;
  d: number;
}

const frameCache = new WeakMap<Tower, Map<number, UnitFrame>>();
const plateCache = new WeakMap<Tower, { w: number; d: number; ox: number; oz: number }>();

/** the key plan as laid on site: a quarter-turned tower (`turn`) has image down running along −x */
const SITE_TURN: Mat2 = [0, -1, 1, 0];
const siteM = (t: Tower): Mat2 => (t.turn ? SITE_TURN : ID);
/** key-plan pixels → tower-local metres before centring */
function kp(t: Tower, px: number, py: number): [number, number] {
  const R = siteM(t), x = px / t.layout.pxPerM, z = py / t.layout.pxPerM;
  return [R[0] * x + R[1] * z, R[2] * x + R[3] * z];
}
/** a flat's unit-local → tower-local matrix */
const slotM = (t: Tower, q: Slot): Mat2 => mul(siteM(t), mul(ORIENT[q.o], tr(UNIT_TYPES[q.type].page ?? ID)));

/** footprint bounds of a floor in tower-local metres, before centring */
function rawPlate(t: Tower) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  const add = (a: number, b: number, c: number, d: number) => {
    x0 = Math.min(x0, a, c); x1 = Math.max(x1, a, c); z0 = Math.min(z0, b, d); z1 = Math.max(z1, b, d);
  };
  for (const q of t.layout.slots) {
    const ut = UNIT_TYPES[q.type];
    const M = slotM(t, q);
    const hw = (Math.abs(M[0]) * ut.width + Math.abs(M[1]) * ut.depth) / 2;
    const hd = (Math.abs(M[2]) * ut.width + Math.abs(M[3]) * ut.depth) / 2;
    const [cx, cz] = kp(t, q.at[0], q.at[1]);
    add(cx - hw, cz - hd, cx + hw, cz + hd);
  }
  for (const c of t.layout.core)
    if (c.kind !== "terrace" && c.kind !== "refuge") {
      const [a, b] = kp(t, c.r[0], c.r[1]), [cc, d] = kp(t, c.r[2], c.r[3]);
      add(a, b, cc, d);
    }
  return { x0, x1, z0, z1 };
}

function plate(t: Tower) {
  let p = plateCache.get(t);
  if (!p) {
    const r = rawPlate(t);
    p = { w: r.x1 - r.x0, d: r.z1 - r.z0, ox: (r.x0 + r.x1) / 2, oz: (r.z0 + r.z1) / 2 };
    plateCache.set(t, p);
  }
  return p;
}

/** floor footprint (tower-local, centred on the tower position) */
export function plateSize(t: Tower) {
  const p = plate(t);
  return { w: p.w, d: p.d };
}

/** key-plan pixels → tower-local metres */
export function planToLocal(t: Tower, px: number, py: number): [number, number] {
  const p = plate(t);
  const [x, z] = kp(t, px, py);
  return [x - p.ox, z - p.oz];
}

/** a key-plan rectangle → tower-local { x, z (centre), w, d } */
export function coreRect(t: Tower, r: Px) {
  const [a, b] = planToLocal(t, r[0], r[1]);
  const [c, d] = planToLocal(t, r[2], r[3]);
  return { x: (a + c) / 2, z: (b + d) / 2, w: Math.abs(c - a), d: Math.abs(d - b) };
}

/** where a flat sits on its floor: use as <group position={[x, y, z]} rotation-y={rot} scale={[m, 1, 1]}> around unit-local geometry */
export function unitOffset(t: Tower, pos: number): UnitFrame {
  let cache = frameCache.get(t);
  if (!cache) frameCache.set(t, (cache = new Map()));
  const hit = cache.get(pos);
  if (hit) return hit;
  const q = slotOf(t, pos);
  const ut = UNIT_TYPES[q.type];
  const M = slotM(t, q);
  const [cx, cz] = planToLocal(t, q.at[0], q.at[1]);
  const W = ut.width, D = ut.depth;
  // three.js: rotation.y θ then scale.x m gives columns m·(cosθ, −sinθ) and (sinθ, cosθ)
  const rot = Math.atan2(M[1], M[3]);
  const m = (M[0] * M[3] - M[1] * M[2] > 0 ? 1 : -1) as 1 | -1;
  const f: UnitFrame = {
    x: cx - (M[0] * W + M[1] * D) / 2,
    z: cz - (M[2] * W + M[3] * D) / 2,
    rot,
    m,
    M,
    cx,
    cz,
    w: Math.abs(M[0]) * W + Math.abs(M[1]) * D,
    d: Math.abs(M[2]) * W + Math.abs(M[3]) * D,
  };
  cache.set(pos, f);
  return f;
}

/** unit-local (x, z) → tower-local (x, z) */
export function unitLocalToTower(t: Tower, pos: number, lx: number, lz: number): [number, number] {
  const o = unitOffset(t, pos);
  return [o.x + o.M[0] * lx + o.M[1] * lz, o.z + o.M[2] * lx + o.M[3] * lz];
}

/** which unit-local sides (x = 0 "left", x = width "right") back onto a neighbouring flat: those get solid party walls */
export function partyWalls(t: Tower, pos: number) {
  const ut = UNIT_TYPES[slotOf(t, pos).type];
  const others = t.layout.slots.filter((q) => q.pos !== pos).map((q) => unitOffset(t, q.pos));
  const touches = (lx: number) => {
    // sample three points just outside the side wall
    for (const lz of [ut.depth * 0.2, ut.depth * 0.5, ut.depth * 0.8]) {
      const [x, z] = unitLocalToTower(t, pos, lx, lz);
      if (others.some((o) => Math.abs(x - o.cx) < o.w / 2 + 0.05 && Math.abs(z - o.cz) < o.d / 2 + 0.05)) return true;
    }
    return false;
  };
  return { left: touches(-0.5), right: touches(ut.width + 0.5) };
}

/** unit-local (x, y, z) -> world */
export function unitToWorld(u: Unit, lx: number, ly: number, lz: number): [number, number, number] {
  const [x, z] = unitLocalToTower(u.tower, u.pos, lx, lz);
  return [u.tower.x + x, floorBaseY(u.tower, u.floor) + ly, u.tower.z + z];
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
    { label: "Configuration", value: "2, 3 & 4 BHK" },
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
  { name: "Residential Entry & Exit", p: [6, 104], image: RENDERS.entrance },
  { name: "Driveway & Basement Ramp", p: [15, 62], image: "/media/brochure/driveway.jpg" },
  { name: "Commercial Entry & Exit", p: [112, 44], image: RENDERS.commercialCorner },
  { name: "Puzzle Parking", p: [76, 30], image: RENDERS.commercialStreet },
  { name: "Pool", p: [-38, -52], image: "/media/brochure/pool-night.jpg" },
  { name: "Play Court", p: [0, -51], image: "/media/brochure/play-court.jpg" },
  { name: "Turf", p: [-76, -51], image: "/media/brochure/cricket-football-nets.jpg" },
  { name: "Kids' Play", p: [-78, -22], image: "/media/brochure/kids-play-night.jpg" },
  { name: "Party Lawn", p: [-56, -22], image: "/media/brochure/party-lawn.jpg" },
  { name: "Amphitheatre", p: [-37, -26], image: "/media/brochure/amphitheatre-deck.jpg" },
  { name: "Gazebo", p: [-4, -23], image: "/media/brochure/mini-garden.jpg" },
  { name: "Clubhouse", p: [-28, -20], image: "/media/brochure/multipurpose-hall.jpg" },
  { name: "Lawn Café", p: [40, -32], image: RENDERS.lawnCafe },
  { name: "Ganpati Mandir", p: [55, -10], image: "/media/brochure/ganpati-mandir.jpg" },
  { name: "Pets Park", p: [52, -74], image: "/media/brochure/mini-garden.jpg" },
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
