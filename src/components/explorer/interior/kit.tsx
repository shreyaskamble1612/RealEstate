"use client";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { boxGeo } from "../materials";
import { woodTex, fabricTex, marbleTex, tileTex, laminateTex, screenTex, artTex, rugTex, carpetTex } from "./textures";
import { leafCard, frondCard } from "../world/maps";
import { pbr, type PbrId } from "../pbr";

export type V3 = [number, number, number];

/* ------------------------------------------------------------------ materials (cached) */
const mats = new Map<string, THREE.Material>();
function cached<T extends THREE.Material>(key: string, make: () => T): T {
  let m = mats.get(key) as T | undefined;
  if (!m) {
    m = make();
    mats.set(key, m);
  }
  return m;
}
const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);

/** average colour of each scanned texture (measured from diff.jpg), to tint it onto a design colour */
const VENEER_AVG = { white_oak_veneer: "#907962", smoked_walnut_veneer: "#ba9a7e", plank_flooring_04: "#412417" } as const;
function tintFor(target: string, avg: string) {
  const t = new THREE.Color(target), a = new THREE.Color(avg); // both linear after ColorManagement
  return new THREE.Color(t.r / a.r, t.g / a.g, t.b / a.b);
}

export const M = {
  // real veneer: the scanned white-oak grain, tinted so its average lands on the design colour
  wood: (c = "#8a6243") =>
    cached(`wood${c}`, () => {
      const t = pbr("white_oak_veneer", 1);
      return std({ map: t.map, normalMap: t.normalMap, normalScale: new THREE.Vector2(0.5, 0.5), roughnessMap: t.roughnessMap, roughness: 0.8, color: tintFor(c, VENEER_AVG.white_oak_veneer) });
    }),
  /** figured smoked walnut (feature panels, bed walls) */
  figured: (c = "#5a3e2b") =>
    cached(`fig${c}`, () => {
      const t = pbr("smoked_walnut_veneer", 1);
      return std({ map: t.map, normalMap: t.normalMap, normalScale: new THREE.Vector2(0.4, 0.4), roughnessMap: t.roughnessMap, roughness: 0.7, color: tintFor(c, VENEER_AVG.smoked_walnut_veneer) });
    }),
  // upholstery & bedding: the colour stays the design palette, the weave comes from a scanned linen's
  // normal + roughness maps, so the cloth catches light like real fabric instead of reading as painted plastic
  fabric: (c = "#8b8f94") =>
    cached(`fab${c}`, () => {
      const t = pbr("rough_linen", 3);
      return std({ map: fabricTex(c), normalMap: t.normalMap, normalScale: new THREE.Vector2(0.9, 0.9), roughnessMap: t.roughnessMap, roughness: 1 });
    }),
  lam: (c = "#e9e4da") => cached(`lam${c}`, () => std({ map: laminateTex(c), roughness: 0.45 })),
  marble: () => cached("marble", () => std({ map: marbleTex(), roughness: 0.18 })),
  granite: () => cached("granite", () => std({ ...pbr("granite_tile", 1.5), color: "#8a8580", roughness: 0.6, metalness: 0.05 })),
  plain: (c: string, rough = 0.7, metal = 0) => cached(`pl${c}${rough}${metal}`, () => std({ color: c, roughness: rough, metalness: metal })),
  steel: () => cached("steel", () => std({ color: "#c4c8cc", roughness: 0.32, metalness: 0.9 })),
  chrome: () => cached("chrome", () => std({ color: "#eef0f2", roughness: 0.12, metalness: 1 })),
  blackMetal: () => cached("bmetal", () => std({ color: "#232326", roughness: 0.45, metalness: 0.6 })),
  blackGlass: () => cached("bglass", () => std({ color: "#0b0c0e", roughness: 0.12, metalness: 0.3 })),
  ceramic: () => cached("ceramic", () => std({ color: "#f6f5f1", roughness: 0.18 })),
  terracotta: () => cached("terra", () => std({ color: "#a65a3a", roughness: 0.85 })),
  soil: () => cached("soil", () => std({ color: "#3b2a1e", roughness: 1 })),
  // no live reflections: a soft silvery sheen reads as a mirror better than a black metal plate
  mirror: () => cached("mirror", () => std({ color: "#d9e1e4", roughness: 0.06, metalness: 0.5, emissive: "#3b4043", emissiveIntensity: 0.6 })),
  glass: () =>
    cached("glass", () => new THREE.MeshPhysicalMaterial({ color: "#d6e6ee", roughness: 0.04, metalness: 0, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide })),
  lamp: (night: boolean, c = "#fff1d0") => cached(`lamp${c}${night}`, () => std({ color: c, emissive: c, emissiveIntensity: night ? 2.4 : 0.5, roughness: 0.6 })),
  shade: (night: boolean) => cached(`shade${night}`, () => std({ color: "#efe6d6", emissive: "#ffd9a0", emissiveIntensity: night ? 1.2 : 0.12, roughness: 0.9, side: THREE.DoubleSide })),
  screen: (v: number, night: boolean) => cached(`scr${v}${night}`, () => std({ color: "#000", emissive: "#fff", emissiveMap: screenTex(v), emissiveIntensity: night ? 1.1 : 0.85, roughness: 0.2 })),
  art: (v: number) => cached(`art${v}`, () => std({ map: artTex(v), roughness: 0.85 })),
  rug: (v: number) => cached(`rug${v}`, () => std({ map: rugTex(v), roughness: 1 })),
  leaves: (v = 2) => cached(`leaf${v}`, () => std({ map: leafCard(v), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.75 })),
  frond: () => cached("frond", () => std({ map: frondCard(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.75 })),
  /** concealed LED strip: always glowing warm white */
  led: (c = "#ffd59a") => cached(`led${c}`, () => new THREE.MeshBasicMaterial({ color: c, toneMapped: false })),
  brass: () => cached("brass", () => std({ color: "#b8925a", roughness: 0.28, metalness: 0.95 })),
  /** soft velvet upholstery (sheen catches the light along the channels) */
  velvet: (c = "#cbb89d") =>
    cached(`velvet${c}`, () => {
      const t = pbr("velour_velvet", 4);
      return new THREE.MeshPhysicalMaterial({
        map: fabricTex(c),
        normalMap: t.normalMap,
        normalScale: new THREE.Vector2(0.7, 0.7),
        roughnessMap: t.roughnessMap,
        roughness: 0.95,
        sheen: 1,
        sheenRoughness: 0.4,
        sheenColor: new THREE.Color(c).lerp(new THREE.Color("#ffffff"), 0.35),
      });
    }),
  /** nubby bouclé (ottomans, accent chairs, the bed bench) */
  boucle: (c = "#ece4d6") =>
    cached(`boucle${c}`, () => {
      const t = pbr("wool_boucle", 3);
      return std({ color: c, normalMap: t.normalMap, normalScale: new THREE.Vector2(1.2, 1.2), roughnessMap: t.roughnessMap, roughness: 1 });
    }),
  /** soft aniline leather */
  leather: (c = "#8a5a3a") =>
    cached(`leather${c}`, () => {
      const t = pbr("leather_white", 2);
      return std({ color: c, normalMap: t.normalMap, normalScale: new THREE.Vector2(0.6, 0.6), roughnessMap: t.roughnessMap, roughness: 0.75 });
    }),
  /** tinted bronze glass for wardrobe shutters */
  bronzeGlass: () =>
    cached("bronzeGlass", () => new THREE.MeshPhysicalMaterial({ color: "#7a5a3c", roughness: 0.12, metalness: 0.35, transparent: true, opacity: 0.42, depthWrite: false })),
  /** sheer curtain voile */
  sheer: () => cached("sheer", () => std({ color: "#f6f1e8", roughness: 1, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })),
  gypsum: () => cached("gypsum", () => std({ color: "#f7f4ee", roughness: 0.95 })),
  /** backlit panel (inside a wardrobe, behind a mirror) */
  glow: (night: boolean, c = "#f3e2c6") => cached(`glow${c}${night}`, () => std({ color: c, emissive: "#ffd9a0", emissiveIntensity: night ? 0.9 : 0.35, roughness: 0.8 })),
};

/** a texture-mapped material whose texture repeats every `tile` metres over a w×h face */
/**
 * Finishes follow the brochure floor-plan renders (Tower B/C/D/E PDFs): warm light-grey large-format tiles in the
 * living/dining/passage/kitchen and secondary bedrooms, walnut planks in the master bedroom, a timber deck on the
 * balcony, taupe tiles in the toilets with darker wall tiles, beige stone in the utility.
 */
export function tiled(kind: "wood-floor" | "vitrified" | "bath-floor" | "bath-wall" | "kitchen-wall" | "balcony" | "utility-floor" | "carpet" | "office-floor", w: number, h: number) {
  const key = `${kind}|${w.toFixed(2)}|${h.toFixed(2)}`;
  return cached(key, () => {
    // photo-scanned floors (Poly Haven): real grain, grout depth and gloss variation
    const scanned: Partial<Record<typeof kind, { id: PbrId; tile: number; color: string; rough: number; ns: number }>> = {
      // scanned narrow planks, tinted to the brochure's walnut (master bedroom)
      "wood-floor": { id: "plank_flooring_04", tile: 1.6, color: tintFor("#6e5038", VENEER_AVG.plank_flooring_04).getStyle(), rough: 0.55, ns: 0.6 },
    };
    const sc = scanned[kind];
    if (sc) {
      const t = pbr(sc.id, Math.max(1, w / sc.tile), Math.max(1, h / sc.tile));
      const m = std({ ...t, roughness: sc.rough, normalScale: new THREE.Vector2(sc.ns, sc.ns) });
      m.color.copy(kind === "wood-floor" ? tintFor("#6e5038", VENEER_AVG.plank_flooring_04) : new THREE.Color(sc.color));
      return m;
    }
    const spec: Record<string, { tex: () => THREE.Texture; tile: number; rough: number }> = {
      "wood-floor": { tex: () => woodTex("#7a5a42", true), tile: 1.6, rough: 0.45 },
      vitrified: { tex: () => marbleTex("#9e9589", "rgba(100,90,78,0.14)", 2), tile: 2.4, rough: 0.18 },
      "bath-floor": { tex: () => marbleTex("#a39a8c", "rgba(80,72,62,0.22)", 2), tile: 1.2, rough: 0.25 },
      "bath-wall": { tex: () => marbleTex("#7a6a5b", "rgba(50,42,34,0.3)", 1), tile: 1.2, rough: 0.15 },
      "kitchen-wall": { tex: () => tileTex("#d9cdb7", 8, "rgba(140,130,120,0.8)", true), tile: 0.8, rough: 0.2 },
      balcony: { tex: () => woodTex("#9a7d5d", true), tile: 1.4, rough: 0.7 },
      "utility-floor": { tex: () => tileTex("#a8997c", 3, "rgba(110,98,80,0.6)"), tile: 1.2, rough: 0.6 },
      carpet: { tex: () => carpetTex("#5d6670"), tile: 2, rough: 1 },
      "office-floor": { tex: () => marbleTex("#e2ded7", "rgba(120,118,112,0.2)", 2), tile: 2.4, rough: 0.1 },
    };
    const s = spec[kind];
    const t = s.tex().clone();
    t.repeat.set(Math.max(1, w / s.tile), Math.max(1, h / s.tile));
    t.needsUpdate = true;
    return std({ map: t, roughness: s.rough });
  });
}

/* ------------------------------------------------------------------ geometry (cached) */
const geos = new Map<string, THREE.BufferGeometry>();
function geo(key: string, make: () => THREE.BufferGeometry) {
  let g = geos.get(key);
  if (!g) {
    g = make();
    geos.set(key, g);
  }
  return g;
}

const f = (n: number) => n.toFixed(3);

/** box; with `r` it gets rounded edges (cushions, mattresses, appliances) */
export function B({ p, s, m, r = 0, rot }: { p: V3; s: V3; m: THREE.Material; r?: number; rot?: V3 }) {
  if (!r) return <mesh geometry={boxGeo} material={m} position={p} scale={s} rotation={rot} />;
  const rr = Math.min(r, Math.min(...s) / 2 - 0.001);
  const g = geo(`rb${f(s[0])}${f(s[1])}${f(s[2])}${f(rr)}`, () => new RoundedBoxGeometry(s[0], s[1], s[2], 3, rr));
  return <mesh geometry={g} material={m} position={p} rotation={rot} />;
}

export function Cy({ p, rt, rb, h, m, seg = 24, rot, open = false }: { p: V3; rt: number; rb?: number; h: number; m: THREE.Material; seg?: number; rot?: V3; open?: boolean }) {
  const b = rb ?? rt;
  const g = geo(`cy${f(rt)}${f(b)}${f(h)}${seg}${open}`, () => new THREE.CylinderGeometry(rt, b, h, seg, 1, open));
  return <mesh geometry={g} material={m} position={p} rotation={rot} />;
}

export function Sp({ p, r, m, s }: { p: V3; r: number; m: THREE.Material; s?: V3 }) {
  const g = geo(`sp${f(r)}`, () => new THREE.SphereGeometry(r, 18, 12));
  return <mesh geometry={g} material={m} position={p} scale={s} />;
}

export function Tor({ p, R, t, m, rot, arc = Math.PI * 2 }: { p: V3; R: number; t: number; m: THREE.Material; rot?: V3; arc?: number }) {
  const g = geo(`to${f(R)}${f(t)}${f(arc)}`, () => new THREE.TorusGeometry(R, t, 10, 28, arc));
  return <mesh geometry={g} material={m} position={p} rotation={rot} />;
}

export function Plane({ p, w, h, m, rot }: { p: V3; w: number; h: number; m: THREE.Material; rot?: V3 }) {
  const g = geo(`pl${f(w)}${f(h)}`, () => new THREE.PlaneGeometry(w, h));
  return <mesh geometry={g} material={m} position={p} rotation={rot} />;
}

/** gathered curtain: a sine-folded plane */
export function curtainGeo(w: number, h: number) {
  return geo(`cur${f(w)}${f(h)}`, () => {
    const g = new THREE.PlaneGeometry(w, h, 24, 1);
    const p = g.getAttribute("position");
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) / w) * Math.PI * 10) * 0.045);
    g.computeVertexNormals();
    return g;
  });
}

/** an areca-palm frond strip (unit length, droops at the tip) */
export function frondGeo(L: number) {
  return geo(`frond${f(L)}`, () => {
    const SEG = 8, W = L * 0.28;
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG;
      const x = L * t * 0.85, y = L * (0.9 * t - 0.75 * t * t);
      const w = (W / 2) * Math.sin(Math.PI * Math.min(1, t * 1.05 + 0.05));
      pos.push(x, y, -w, x, y, w);
      uv.push(t, 0, t, 1);
      if (i < SEG) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  });
}

/** group helper: place a piece at (x, z) with rotation ry */
export function At({ x, z, y = 0, ry = 0, children }: { x: number; z: number; y?: number; ry?: number; children: React.ReactNode }) {
  return (
    <group position={[x, y, z]} rotation={[0, ry, 0]}>
      {children}
    </group>
  );
}
