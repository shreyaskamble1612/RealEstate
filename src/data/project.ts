/**
 * Single source of truth for the project.
 * Everything in the 3D explorer, the 2D plans and the UI panels is generated from this file.
 * Campus layout & massing follow the official walkthrough video (HIGHSTREET DEVELOPERS PRESENTS).
 * NOTE: floor counts, unit sizes, room layouts and prices are PLACEHOLDERS — replace them with the
 * figures from the official floor-plan PDFs / brochure.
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
  | "storage";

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
}

const r = (id: string, name: string, kind: RoomKind, x: number, z: number, w: number, d: number): Room => ({ id, name, kind, x, z, w, d });

export const UNIT_TYPES: Record<string, UnitType> = {
  "2bhk": {
    id: "2bhk",
    label: "2 BHK Residence",
    short: "2 BHK",
    width: 10,
    depth: 11,
    carpetSqft: 760,
    superSqft: 1080,
    priceLakh: 45,
    rooms: [
      r("kit", "Kitchen", "kitchen", 0, 0, 3.5, 3.5),
      r("foy", "Foyer", "foyer", 3.5, 0, 2.5, 3.5),
      r("b1", "Common Bath", "bath", 6, 0, 2, 3.5),
      r("ut", "Utility", "utility", 8, 0, 2, 3.5),
      r("liv", "Living & Dining", "living", 0, 3.5, 5.5, 6),
      r("bed2", "Bedroom 2", "bedroom", 5.5, 3.5, 4.5, 3),
      r("mbr", "Master Bedroom", "master", 5.5, 6.5, 4.5, 4.5),
      r("bal", "Living Balcony", "balcony", 0, 9.5, 5.5, 1.5),
    ],
  },
  "3bhk": {
    id: "3bhk",
    label: "3 BHK Residence",
    short: "3 BHK",
    width: 12,
    depth: 12,
    carpetSqft: 1120,
    superSqft: 1560,
    priceLakh: 72,
    rooms: [
      r("kit", "Kitchen", "kitchen", 0, 0, 3.5, 3.5),
      r("foy", "Foyer", "foyer", 3.5, 0, 2.5, 3.5),
      r("b1", "Common Bath", "bath", 6, 0, 2, 3.5),
      r("bed3", "Bedroom 3", "bedroom", 8, 0, 4, 3.5),
      r("liv", "Living & Dining", "living", 0, 3.5, 6.5, 6.5),
      r("bed2", "Bedroom 2", "bedroom", 6.5, 3.5, 3.5, 3),
      r("b2", "Bath 2", "bath", 10, 3.5, 2, 3),
      r("mbr", "Master Bedroom", "master", 6.5, 6.5, 5.5, 4),
      r("bal", "Living Balcony", "balcony", 0, 10, 6.5, 2),
      r("mbal", "Master Balcony", "balcony", 6.5, 10.5, 5.5, 1.5),
    ],
  },
  "4bhk": {
    id: "4bhk",
    label: "4 BHK Residence",
    short: "4 BHK",
    width: 14,
    depth: 13,
    carpetSqft: 1580,
    superSqft: 2150,
    priceLakh: 115,
    rooms: [
      r("kit", "Kitchen", "kitchen", 0, 0, 4, 3.5),
      r("foy", "Foyer", "foyer", 4, 0, 2.5, 3.5),
      r("b1", "Common Bath", "bath", 6.5, 0, 2, 3.5),
      r("bed4", "Bedroom 4", "bedroom", 8.5, 0, 3.5, 3.5),
      r("b4", "Bath 4", "bath", 12, 0, 2, 3.5),
      r("liv", "Living & Dining", "living", 0, 3.5, 7, 7.5),
      r("bed3", "Bedroom 3", "bedroom", 7, 3.5, 4.5, 3.5),
      r("b3", "Bath 3", "bath", 11.5, 3.5, 2.5, 3.5),
      r("mbr", "Master Bedroom", "master", 7, 7, 4, 4.5),
      r("bed2", "Bedroom 2", "bedroom", 11, 7, 3, 4.5),
      r("bal", "Living Balcony", "balcony", 0, 11, 7, 2),
      r("mbal", "Bedroom Balcony", "balcony", 7, 11.5, 7, 1.5),
    ],
  },
  penthouse: {
    id: "penthouse",
    label: "4 BHK Sky Penthouse",
    short: "Penthouse",
    width: 14,
    depth: 13,
    carpetSqft: 2050,
    superSqft: 2900,
    priceLakh: 185,
    rooms: [
      r("kit", "Chef's Kitchen", "kitchen", 0, 0, 4, 3.5),
      r("foy", "Grand Foyer", "foyer", 4, 0, 2.5, 3.5),
      r("b1", "Powder Room", "bath", 6.5, 0, 2, 3.5),
      r("bed4", "Bedroom 4", "bedroom", 8.5, 0, 3.5, 3.5),
      r("b4", "Bath 4", "bath", 12, 0, 2, 3.5),
      r("liv", "Double-height Living", "living", 0, 3.5, 7, 7.5),
      r("bed3", "Bedroom 3", "bedroom", 7, 3.5, 4.5, 3.5),
      r("b3", "Bath 3", "bath", 11.5, 3.5, 2.5, 3.5),
      r("mbr", "Master Suite", "master", 7, 7, 4, 4.5),
      r("bed2", "Bedroom 2", "bedroom", 11, 7, 3, 4.5),
      r("bal", "Sky Deck", "balcony", 0, 11, 7, 2),
      r("mbal", "Suite Balcony", "balcony", 7, 11.5, 7, 1.5),
    ],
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
    tagline: "3 BHK homes beside the entrance driveway",
    x: -14,
    z: 14,
    floors: 18,
    floorHeight: 3.2,
    lobbyHeight: 4.5,
    unitType: "3bhk",
    cols: 2,
    facing: "Front lawn & main road",
    rearFacing: "Central courtyard",
    image: "/media/renders/towers-sunset.jpg",
  },
  {
    id: "C",
    name: "Tower C",
    use: "Residential",
    tagline: "Signature 4 BHK homes & sky penthouses",
    x: -58,
    z: 20,
    floors: 17,
    floorHeight: 3.2,
    lobbyHeight: 4.5,
    unitType: "4bhk",
    cols: 2,
    penthouseFrom: 17,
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
  if (t.penthouseFrom && floor >= t.penthouseFrom) return UNIT_TYPES.penthouse;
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
    { label: "Price", value: "₹ 45 L onwards" },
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
