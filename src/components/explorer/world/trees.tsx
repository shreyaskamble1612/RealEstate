"use client";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { rng } from "./noise";
import { leafCard, frondCard, bark } from "./maps";

/* ------------------------------------------------------------------ geometry builders */

function paint(g: THREE.BufferGeometry, fn: (x: number, y: number, z: number) => number) {
  const p = g.getAttribute("position");
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const v = fn(p.getX(i), p.getY(i), p.getZ(i));
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = v;
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

interface CrownSpec {
  cy: number; // crown centre height
  rx: number;
  ry: number;
  cards: number;
  size: number;
  taper?: number; // narrow towards the top (columnar trees)
  seed: number;
}

/** crown made of alpha-tested leaf cards with spherical normals → soft, fluffy silhouette */
function cardCrown(s: CrownSpec) {
  const r = rng(s.seed);
  const parts: THREE.BufferGeometry[] = [];
  const centre = new THREE.Vector3(0, s.cy, 0);
  for (let i = 0; i < s.cards; i++) {
    // point inside ellipsoid, biased to the shell
    const u = r() * 2 - 1, a = r() * Math.PI * 2;
    const k = Math.sqrt(1 - u * u);
    const d = 0.45 + Math.sqrt(r()) * 0.55;
    const yN = u * d;
    const taper = s.taper ? 1 - s.taper * (yN * 0.5 + 0.5) : 1;
    const pos = new THREE.Vector3(Math.cos(a) * k * d * s.rx * taper, yN * s.ry, Math.sin(a) * k * d * s.rx * taper);
    const sz = s.size * (0.7 + r() * 0.6);
    const g = new THREE.PlaneGeometry(sz, sz);
    g.rotateZ(r() * Math.PI * 2);
    g.rotateX((r() - 0.5) * Math.PI);
    g.rotateY(r() * Math.PI * 2);
    g.translate(pos.x, pos.y + s.cy, pos.z);
    // spherical normals relative to crown centre
    const p = g.getAttribute("position");
    const n = g.getAttribute("normal");
    const tmp = new THREE.Vector3();
    for (let j = 0; j < p.count; j++) {
      tmp.set(p.getX(j), p.getY(j), p.getZ(j)).sub(centre);
      tmp.x /= s.rx;
      tmp.y /= s.ry;
      tmp.z /= s.rx;
      tmp.normalize();
      n.setXYZ(j, tmp.x, tmp.y, tmp.z);
    }
    paint(g, (x, y, z) => {
      const ny = (y - s.cy) / s.ry; // -1..1
      const nr = Math.hypot(x, z) / s.rx;
      return Math.min(1, 0.42 + 0.38 * (ny * 0.5 + 0.5) + 0.3 * nr);
    });
    parts.push(g);
  }
  return mergeGeometries(parts)!;
}

function coreBlob(s: CrownSpec) {
  const g = new THREE.IcosahedronGeometry(1, 1);
  g.scale(s.rx * 0.72 * (s.taper ? 1 - s.taper * 0.4 : 1), s.ry * 0.72, s.rx * 0.72 * (s.taper ? 1 - s.taper * 0.4 : 1));
  g.translate(0, s.cy, 0);
  return paint(g, (_x, y) => 0.45 + 0.35 * ((y - s.cy) / s.ry + 1) * 0.5);
}

function trunk(h: number, rad: number, branches: number, spread: number, seed: number) {
  const r = rng(seed);
  const parts: THREE.BufferGeometry[] = [];
  const t = new THREE.CylinderGeometry(rad * 0.75, rad * 1.15, h, 7, 1, true);
  t.translate(0, h / 2, 0);
  parts.push(t);
  for (let i = 0; i < branches; i++) {
    const len = spread * (0.7 + r() * 0.5);
    const b = new THREE.CylinderGeometry(rad * 0.25, rad * 0.55, len, 5, 1, true);
    b.translate(0, len / 2, 0);
    b.rotateZ(0.6 + r() * 0.5);
    b.rotateY((i / branches) * Math.PI * 2 + r());
    b.translate(0, h * (0.8 + r() * 0.2), 0);
    parts.push(b);
  }
  return paint(mergeGeometries(parts)!, (_x, y) => Math.min(1, 0.55 + y * 0.08));
}

function palmGeos(seed: number) {
  const r = rng(seed);
  const H = 10;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.35, H * 0.35, 0),
    new THREE.Vector3(0.9, H * 0.7, 0.1),
    new THREE.Vector3(1.4, H, 0.15),
  ]);
  const trunkGeo = paint(new THREE.TubeGeometry(curve, 12, 0.2, 6, false), (_x, y) => 0.65 + (Math.sin(y * 9) > 0.6 ? -0.15 : 0.1));
  const top = curve.getPoint(1);
  const fronds: THREE.BufferGeometry[] = [];
  const N = 15;
  for (let k = 0; k < N; k++) {
    const L = 4.6 + r() * 1.4;
    const W = 1.5;
    const SEG = 9;
    const lift = 1.2 + r() * 1.2;
    const droop = 2.2 + r() * 1.8 + (k % 3 === 0 ? 1.4 : 0);
    const pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [];
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG;
      const x = L * t;
      const y = lift * t - droop * t * t;
      const w = W * 0.5 * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, t * 1.1 + 0.05)));
      // leaflets fold into a slight V
      pos.push(x, y + w * 0.25, -w, x, y + w * 0.25, w);
      uv.push(t, 0, t, 1);
      nor.push(0, 1, 0, 0, 1, 0);
      if (i < SEG) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.rotateY((k / N) * Math.PI * 2 + r() * 0.3);
    g.translate(top.x, top.y, top.z);
    paint(g, (x, y, z) => (k % 5 === 0 ? 0.75 : 0.95) * (0.75 + 0.25 * Math.min(1, Math.hypot(x - top.x, z - top.z) / 4)) * (y > top.y - 0.5 ? 1 : 0.85));
    fronds.push(g);
  }
  const nuts = new THREE.IcosahedronGeometry(0.55, 1);
  nuts.translate(top.x, top.y - 0.4, top.z);
  paint(nuts, () => 0.5);
  return { trunk: trunkGeo, crown: mergeGeometries(fronds)!, core: nuts };
}

/* ------------------------------------------------------------------ species */

export type Species = "rain" | "round" | "column" | "gulmohar" | "palm" | "shrub";

interface SpeciesGeo {
  trunk: THREE.BufferGeometry | null;
  crown: THREE.BufferGeometry;
  core: THREE.BufferGeometry;
  leaf: THREE.Texture;
  coreColor: string;
  trunkColor: string;
}

let SPECIES: Record<Species, SpeciesGeo> | null = null;

function species(): Record<Species, SpeciesGeo> {
  if (SPECIES) return SPECIES;
  const rain: CrownSpec = { cy: 7.2, rx: 5.6, ry: 2.8, cards: 80, size: 3.4, seed: 11 };
  const round: CrownSpec = { cy: 5.4, rx: 3.6, ry: 3.1, cards: 60, size: 2.7, seed: 23 };
  const column: CrownSpec = { cy: 6.8, rx: 1.5, ry: 5.6, cards: 50, size: 1.9, taper: 0.7, seed: 37 };
  const gul: CrownSpec = { cy: 6.4, rx: 5, ry: 2.4, cards: 70, size: 3.1, seed: 41 };
  const shrub: CrownSpec = { cy: 0.7, rx: 1.1, ry: 0.75, cards: 16, size: 1.1, seed: 53 };
  const palm = palmGeos(61);
  SPECIES = {
    rain: { trunk: trunk(5.2, 0.32, 4, 3.6, 1), crown: cardCrown(rain), core: coreBlob(rain), leaf: leafCard(1), coreColor: "#3d5a26", trunkColor: "#ffffff" },
    round: { trunk: trunk(3.2, 0.26, 3, 2.2, 2), crown: cardCrown(round), core: coreBlob(round), leaf: leafCard(2), coreColor: "#2f4a22", trunkColor: "#ffffff" },
    column: { trunk: trunk(2, 0.16, 0, 0, 3), crown: cardCrown(column), core: coreBlob(column), leaf: leafCard(2), coreColor: "#2b4420", trunkColor: "#ffffff" },
    gulmohar: { trunk: trunk(4.4, 0.28, 4, 3.2, 4), crown: cardCrown(gul), core: coreBlob(gul), leaf: leafCard(3), coreColor: "#4a5a28", trunkColor: "#ffffff" },
    palm: { trunk: palm.trunk, crown: palm.crown, core: palm.core, leaf: frondCard(), coreColor: "#5b6a2a", trunkColor: "#d8cbb4" },
    shrub: { trunk: null, crown: cardCrown(shrub), core: coreBlob(shrub), leaf: leafCard(0), coreColor: "#3e5d27", trunkColor: "#ffffff" },
  };
  return SPECIES;
}

/* ------------------------------------------------------------------ instanced forest */

export interface TreeInst {
  sp: Species;
  x: number;
  z: number;
  y?: number;
  s: number;
  ry: number;
  tint: number; // -1..1 colour variation
}

const leafMats = new Map<THREE.Texture, THREE.Material>();
function leafMat(tex: THREE.Texture) {
  let m = leafMats.get(tex);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true, roughness: 0.82 });
    leafMats.set(tex, m);
  }
  return m;
}
let barkMat: THREE.Material | null = null;
let palmMat: THREE.Material | null = null;
const palmTrunkMat = () => (palmMat ??= new THREE.MeshStandardMaterial({ color: "#d8cbb4", map: bark(), vertexColors: true, roughness: 0.95 }));
const coreMats = new Map<string, THREE.Material>();

function Part({ geo, material, items, colors, shadow }: { geo: THREE.BufferGeometry; material: THREE.Material; items: TreeInst[]; colors?: THREE.Color[]; shadow: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const mx = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const sc = new THREE.Vector3();
    items.forEach((it, i) => {
      e.set(it.sp === "palm" ? it.tint * 0.06 : 0, it.ry, 0);
      q.setFromEuler(e);
      mx.compose(v.set(it.x, it.y ?? 0, it.z), q, sc.setScalar(it.s));
      m.setMatrixAt(i, mx);
      if (colors) m.setColorAt(i, colors[i]);
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [items, colors]);
  if (!items.length) return null;
  return <instancedMesh ref={ref} args={[geo, material, items.length]} castShadow={shadow} receiveShadow />;
}

export function Forest({ trees, shadow = false }: { trees: TreeInst[]; shadow?: boolean }) {
  const groups = useMemo(() => {
    const out = new Map<Species, TreeInst[]>();
    for (const t of trees) {
      if (!out.has(t.sp)) out.set(t.sp, []);
      out.get(t.sp)!.push(t);
    }
    return [...out.entries()];
  }, [trees]);
  const sp = species();
  if (!barkMat) barkMat = new THREE.MeshStandardMaterial({ map: bark(), vertexColors: true, roughness: 0.95 });

  return (
    <>
      {groups.map(([name, items]) => {
        const g = sp[name];
        const colors = items.map((t) => {
          const c = new THREE.Color(1, 1, 1);
          c.offsetHSL(t.tint * 0.03, t.tint * 0.08, t.tint * 0.06);
          return c;
        });
        let cm = coreMats.get(g.coreColor);
        if (!cm) {
          cm = new THREE.MeshStandardMaterial({ color: g.coreColor, vertexColors: true, roughness: 0.95 });
          coreMats.set(g.coreColor, cm);
        }
        return (
          <group key={name}>
            {g.trunk && <Part geo={g.trunk} material={name === "palm" ? palmTrunkMat() : barkMat!} items={items} shadow={shadow} />}
            <Part geo={g.core} material={cm} items={items} colors={colors} shadow={false} />
            <Part geo={g.crown} material={leafMat(g.leaf)} items={items} colors={colors} shadow={shadow} />
          </group>
        );
      })}
    </>
  );
}
