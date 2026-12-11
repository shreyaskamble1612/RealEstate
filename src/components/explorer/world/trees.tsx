"use client";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { rng } from "./noise";
import { leafCard, frondCard, bark } from "./maps";
import { pbr } from "../pbr";
import { Scans } from "../interior/models";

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

/** irregular clumps that make up a crown (real canopies are lumpy, never one clean ellipsoid) */
function lobes(s: CrownSpec) {
  const r = rng(s.seed * 7 + 3);
  const n = s.taper ? 5 : 6 + Math.floor(r() * 3);
  const out: { c: THREE.Vector3; rad: number }[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.8;
    const yN = s.taper ? (i / (n - 1)) * 1.6 - 0.8 : (r() - 0.35) * 0.9;
    const taper = s.taper ? 1 - s.taper * (yN * 0.5 + 0.5) : 1;
    const d = s.taper ? 0.25 : 0.35 + r() * 0.35;
    out.push({
      c: new THREE.Vector3(Math.cos(a) * d * s.rx * taper, s.cy + yN * s.ry * 0.7, Math.sin(a) * d * s.rx * taper),
      rad: (0.45 + r() * 0.25) * Math.min(s.rx, s.ry * 1.3) * taper + 0.3,
    });
  }
  // a top clump so the crown has a crest
  out.push({ c: new THREE.Vector3((r() - 0.5) * s.rx * 0.3, s.cy + s.ry * 0.55, (r() - 0.5) * s.rx * 0.3), rad: Math.min(s.rx, s.ry) * 0.55 });
  return out;
}

/** crown of alpha-tested leaf cards gathered around several clumps → broken, natural silhouette with sky gaps */
function cardCrown(s: CrownSpec) {
  const r = rng(s.seed);
  const L = lobes(s);
  const parts: THREE.BufferGeometry[] = [];
  const centre = new THREE.Vector3(0, s.cy, 0);
  const tmp = new THREE.Vector3();
  const cards = s.cards;
  for (let i = 0; i < cards; i++) {
    const lobe = L[Math.floor(r() * L.length)];
    // point on/near the clump shell
    const u = r() * 2 - 1, a = r() * Math.PI * 2;
    const k = Math.sqrt(1 - u * u);
    const d = (0.55 + Math.sqrt(r()) * 0.5) * lobe.rad;
    const pos = new THREE.Vector3(Math.cos(a) * k * d, u * d * 0.85, Math.sin(a) * k * d).add(lobe.c);
    const sz = s.size * (0.55 + r() * 0.5);
    const g = new THREE.PlaneGeometry(sz, sz);
    g.rotateZ(r() * Math.PI * 2);
    g.rotateX((r() - 0.5) * Math.PI);
    g.rotateY(r() * Math.PI * 2);
    g.translate(pos.x, pos.y, pos.z);
    // normals: mostly from the clump centre, a little from the crown centre (soft but lumpy shading)
    const p = g.getAttribute("position");
    const n = g.getAttribute("normal");
    for (let j = 0; j < p.count; j++) {
      tmp.set(p.getX(j), p.getY(j), p.getZ(j));
      const nl = tmp.clone().sub(lobe.c).normalize();
      const nc = tmp.sub(centre).normalize();
      nl.multiplyScalar(0.7).add(nc.multiplyScalar(0.3)).normalize();
      n.setXYZ(j, nl.x, nl.y, nl.z);
    }
    // self-shadowing: darker underneath and deep inside, lighter on the sunny outer top
    paint(g, (x, y, z) => {
      const ny = (y - s.cy) / s.ry;
      const out = Math.min(1, Math.hypot(x, z) / s.rx);
      return Math.min(1, 0.32 + 0.38 * (ny * 0.5 + 0.5) + 0.35 * out);
    });
    parts.push(g);
  }
  return mergeGeometries(parts)!;
}

/** dark inner volume per clump so you never see straight through a dense crown */
function coreBlob(s: CrownSpec) {
  const parts = lobes(s).map((l) => {
    const g = new THREE.IcosahedronGeometry(l.rad * 0.62, 0);
    g.translate(l.c.x, l.c.y, l.c.z);
    return g;
  });
  return paint(mergeGeometries(parts)!, (_x, y) => 0.32 + 0.25 * Math.min(1, Math.max(0, (y - s.cy) / s.ry + 0.5)));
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
let SPECIES_FAR: Record<Species, SpeciesGeo> | null = null;

/** distant trees (hundreds of metres away): ~1/3 of the leaf cards, bigger cards, same silhouette */
function speciesFar(): Record<Species, SpeciesGeo> {
  if (SPECIES_FAR) return SPECIES_FAR;
  const near = species();
  const thin = (c: CrownSpec): CrownSpec => ({ ...c, cards: Math.round(c.cards / 3), size: c.size * 1.45 });
  const rain: CrownSpec = { cy: 7.2, rx: 5.6, ry: 2.8, cards: 80, size: 3.4, seed: 11 };
  const round: CrownSpec = { cy: 5.4, rx: 3.6, ry: 3.1, cards: 60, size: 2.7, seed: 23 };
  const column: CrownSpec = { cy: 6.8, rx: 1.5, ry: 5.6, cards: 50, size: 1.9, taper: 0.7, seed: 37 };
  const gul: CrownSpec = { cy: 6.4, rx: 5, ry: 2.4, cards: 70, size: 3.1, seed: 41 };
  SPECIES_FAR = {
    ...near,
    rain: { ...near.rain, crown: cardCrown(thin(rain)) },
    round: { ...near.round, crown: cardCrown(thin(round)) },
    column: { ...near.column, crown: cardCrown(thin(column)) },
    gulmohar: { ...near.gulmohar, crown: cardCrown(thin(gul)) },
  };
  return SPECIES_FAR;
}

function species(): Record<Species, SpeciesGeo> {
  if (SPECIES) return SPECIES;
  const rain: CrownSpec = { cy: 7.2, rx: 5.6, ry: 2.8, cards: 80, size: 3.4, seed: 11 };
  const round: CrownSpec = { cy: 5.4, rx: 3.6, ry: 3.1, cards: 60, size: 2.7, seed: 23 };
  const column: CrownSpec = { cy: 6.8, rx: 1.5, ry: 5.6, cards: 50, size: 1.9, taper: 0.7, seed: 37 };
  const gul: CrownSpec = { cy: 6.4, rx: 5, ry: 2.4, cards: 70, size: 3.1, seed: 41 };
  const shrub: CrownSpec = { cy: 0.7, rx: 1.1, ry: 0.75, cards: 16, size: 1.1, seed: 53 };
  const palm = palmGeos(61);
  SPECIES = {
    rain: { trunk: trunk(5.2, 0.32, 4, 3.6, 1), crown: cardCrown(rain), core: coreBlob(rain), leaf: leafCard(1), coreColor: "#2c3f1c", trunkColor: "#ffffff" },
    round: { trunk: trunk(3.2, 0.26, 3, 2.2, 2), crown: cardCrown(round), core: coreBlob(round), leaf: leafCard(2), coreColor: "#243619", trunkColor: "#ffffff" },
    column: { trunk: trunk(2, 0.16, 0, 0, 3), crown: cardCrown(column), core: coreBlob(column), leaf: leafCard(2), coreColor: "#223318", trunkColor: "#ffffff" },
    gulmohar: { trunk: trunk(4.4, 0.28, 4, 3.2, 4), crown: cardCrown(gul), core: coreBlob(gul), leaf: leafCard(3), coreColor: "#33401c", trunkColor: "#ffffff" },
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
function coreMat(color: string) {
  let cm = coreMats.get(color);
  if (!cm) {
    cm = new THREE.MeshStandardMaterial({ color, vertexColors: true, roughness: 0.95 });
    coreMats.set(color, cm);
  }
  return cm;
}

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

/**
 * Trees are split into a 3 x 3 grid of chunks: an instanced mesh is culled only as a whole, so one mesh for
 * every tree in town means drawing the trees behind the camera too. Chunked, only the ones in view are drawn.
 */
function chunked(trees: TreeInst[], n = 3): TreeInst[][] {
  if (trees.length < 200) return [trees];
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const t of trees) {
    x0 = Math.min(x0, t.x); x1 = Math.max(x1, t.x);
    z0 = Math.min(z0, t.z); z1 = Math.max(z1, t.z);
  }
  const cells: TreeInst[][] = Array.from({ length: n * n }, () => []);
  for (const t of trees) {
    const i = Math.min(n - 1, Math.floor(((t.x - x0) / (x1 - x0 || 1)) * n));
    const j = Math.min(n - 1, Math.floor(((t.z - z0) / (z1 - z0 || 1)) * n));
    cells[i * n + j].push(t);
  }
  return cells.filter((c) => c.length);
}

export function Forest({ trees, shadow = false, far = false }: { trees: TreeInst[]; shadow?: boolean; far?: boolean }) {
  const parts = useMemo(() => chunked(trees), [trees]);
  return (
    <>
      {parts.map((p, i) => (
        <ForestChunk key={i} trees={p} shadow={shadow} far={far} />
      ))}
    </>
  );
}

function ForestChunk({ trees, shadow = false, far = false }: { trees: TreeInst[]; shadow?: boolean; far?: boolean }) {
  const groups = useMemo(() => {
    const out = new Map<Species, TreeInst[]>();
    for (const t of trees) {
      if (!out.has(t.sp)) out.set(t.sp, []);
      out.get(t.sp)!.push(t);
    }
    // per-tree tint computed once (a fresh array every render would re-upload every instance)
    return [...out.entries()].map(([name, items]) => {
      const colors = items.map((t) => {
        const c = new THREE.Color(1, 1, 1);
        c.offsetHSL(t.tint * 0.03, t.tint * 0.08, t.tint * 0.06);
        return c;
      });
      return [name, items, colors] as const;
    });
  }, [trees]);
  const sp = far ? speciesFar() : species();
  if (!barkMat) {
    const b = pbr("bark_brown_02", 1, 3);
    barkMat = new THREE.MeshStandardMaterial({ ...b, color: "#b8aa98", vertexColors: true, roughness: 1, normalScale: new THREE.Vector2(1.5, 1.5) });
  }

  return (
    <>
      {groups.map(([name, items, colors]) => {
        const g = sp[name];
        if (name === "shrub") {
          // scanned shrubs (27k triangles each) only in the driveway planters, where the camera gets close;
          // the lawn shrubs around the towers stay as light leaf-card bushes
          const planted = items.filter((t) => (t.y ?? 0) > 0.5);
          const lawn = items.filter((t) => (t.y ?? 0) <= 0.5);
          const cards = (list: TreeInst[]) => (
            <group>
              <Part geo={g.core} material={coreMat(g.coreColor)} items={list} shadow={false} />
              <Part geo={g.crown} material={leafMat(g.leaf)} items={list} shadow={false} />
            </group>
          );
          return (
            <group key={name}>
              {cards(lawn)}
              <Scans id="shrub_02" height={1.5} maxDist={140} items={planted.map((t) => ({ x: t.x, z: t.z, y: t.y, ry: t.ry, s: t.s }))} fallback={cards(planted)} />
            </group>
          );
        }
        const cm = coreMat(g.coreColor);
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
