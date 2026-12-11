"use client";
/**
 * Static batching. A furnished flat is ~1,500 separate meshes (every skirting run, drawer front, tile and
 * cushion), and each one costs a draw call in every render pass. Inside `<StaticBatch>` every mesh that never
 * moves is merged, per material, into a single mesh, so the GPU draws a whole flat in a few dozen calls.
 *
 * The original meshes stay in the scene, hidden: React still owns them, clicks still hit them, and the
 * walkthrough still measures furniture from them. Anything that animates (door leaves, wardrobe shutters,
 * curtains, the balcony slider) is marked `userData.dynamic` and is left alone.
 * Whenever the subtree changes (a scanned model streams in, day turns to night, a room is highlighted),
 * the batch is rebuilt.
 */
import { useRef, type ReactNode } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** put on a group/mesh that moves (`userData={DYNAMIC}`): it and everything under it stays unbatched */
export const DYNAMIC = { dynamic: true } as const;

const ATTRS = ["position", "normal", "uv"] as const;
const MAX_VERTS = 6000;

interface State {
  sig: string;
  pending: number;
  merged: THREE.Mesh[];
  hidden: THREE.Mesh[];
  check: number;
}

const mats = (m: THREE.Mesh) => (Array.isArray(m.material) ? m.material : [m.material]);

function collect(root: THREE.Object3D, merged: Set<THREE.Object3D>, out: THREE.Mesh[]) {
  for (const c of root.children) {
    // nested batches look after themselves
    if (merged.has(c) || !c.visible || c.userData.dynamic || c.userData.batchRoot) continue;
    const m = c as THREE.Mesh;
    if (m.isMesh) {
      const g = m.geometry;
      const ok =
        !(m as THREE.InstancedMesh).isInstancedMesh &&
        !(m as THREE.SkinnedMesh).isSkinnedMesh &&
        mats(m).every((x) => x && !x.transparent) &&
        !(m.morphTargetInfluences && m.morphTargetInfluences.length) &&
        g.attributes.position &&
        g.attributes.normal &&
        // a dense scan is already one draw call: copying it would only cost memory and time
        (g.index ? g.index.count : g.attributes.position.count) <= MAX_VERTS &&
        (!Array.isArray(m.material) || g.groups.length > 0);
      if (ok) out.push(m);
    }
    collect(c, merged, out);
  }
}

function signature(list: THREE.Mesh[]) {
  let a = 0, b = 0, c = 0;
  for (const m of list) {
    a = (a + m.id * 31 + mats(m).reduce((t, x) => t + x.id, 0) * 7) % 1e9;
    b = (b + m.geometry.id + m.id * (m.castShadow ? 3 : 5)) % 1e9;
    // moved or resized by React (e.g. the tower frame growing to a new height)
    const e = m.matrixWorld.elements;
    c += e[0] + e[5] * 3 + e[10] * 5 + e[12] * 7 + e[13] * 11 + e[14] * 13;
  }
  return `${list.length}:${a}:${b}:${c.toFixed(2)}`;
}

function release(s: State, root: THREE.Object3D) {
  for (const m of s.merged) {
    root.remove(m);
    m.geometry.dispose();
  }
  for (const m of s.hidden) m.visible = true;
  s.merged = [];
  s.hidden = [];
}

function build(root: THREE.Group, list: THREE.Mesh[], s: State, cell: number) {
  root.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const rel = new THREE.Matrix4();
  const groups = new Map<string, { mat: THREE.Material; cast: boolean; geos: THREE.BufferGeometry[] }>();
  for (const m of list) {
    const src = m.geometry;
    const hasUv = !!src.attributes.uv;
    // spread-out content is merged per grid cell, so parts off screen are still culled
    let ck = "";
    if (cell > 0) {
      if (!src.boundingSphere) src.computeBoundingSphere();
      const c = src.boundingSphere!.center.clone().applyMatrix4(m.matrixWorld);
      ck = `${Math.floor(c.x / cell)},${Math.floor(c.z / cell)}`;
    }
    rel.multiplyMatrices(inv, m.matrixWorld);
    const flip = rel.determinant() < 0;
    // copy only the shared attributes, de-indexed, so any two pieces can be merged
    const g0 = src.index ? src.toNonIndexed() : src;
    const full: Record<string, Float32Array> = {};
    for (const a of ATTRS) {
      const at = g0.attributes[a] as THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined;
      if (!at || (a === "uv" && !hasUv)) continue;
      // interleaved (glTF) data is copied out into a plain array
      const plain = !(at as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute && !at.normalized && at.array instanceof Float32Array;
      const arr = plain ? new Float32Array(at.array as Float32Array) : new Float32Array(at.count * at.itemSize);
      if (!plain) for (let i = 0; i < at.count; i++) for (let k = 0; k < at.itemSize; k++) arr[i * at.itemSize + k] = at.getComponent(i, k);
      full[a] = arr;
    }
    if (g0 !== src) g0.dispose();
    const total = full.position.length / 3;
    // one material: the whole draw range. Several (a box with a material per face): one part per group.
    const parts: { mat: THREE.Material; start: number; count: number }[] = Array.isArray(m.material)
      ? src.groups.map((gr) => ({ mat: (m.material as THREE.Material[])[gr.materialIndex ?? 0], start: gr.start, count: Math.min(gr.count, total - gr.start) }))
      : [{ mat: m.material as THREE.Material, start: 0, count: total }];
    for (const part of parts) {
      if (!part.mat || part.count <= 0) continue;
      const g = new THREE.BufferGeometry();
      for (const a of Object.keys(full)) {
        const n = a === "uv" ? 2 : 3;
        g.setAttribute(a, new THREE.BufferAttribute(full[a].slice(part.start * n, (part.start + part.count) * n), n));
      }
      g.applyMatrix4(rel);
      // a mirrored transform (flats are mirrored with scale x = -1) turns triangles inside out: flip them back
      if (flip) {
        for (const a of Object.keys(g.attributes)) {
          const at = g.attributes[a] as THREE.BufferAttribute;
          const arr = at.array, n = at.itemSize;
          for (let t = 0; t + 2 < at.count; t += 3)
            for (let k = 0; k < n; k++) {
              const i1 = (t + 1) * n + k, i2 = (t + 2) * n + k;
              const tmp = arr[i1];
              arr[i1] = arr[i2];
              arr[i2] = tmp;
            }
        }
      }
      const key = `${part.mat.uuid}|${m.castShadow ? 1 : 0}|${hasUv ? 1 : 0}|${ck}`;
      let e = groups.get(key);
      if (!e) groups.set(key, (e = { mat: part.mat, cast: m.castShadow, geos: [] }));
      e.geos.push(g);
    }
    m.visible = false;
    s.hidden.push(m);
  }
  for (const e of groups.values()) {
    const geo = mergeGeometries(e.geos, false);
    e.geos.forEach((g) => g.dispose());
    if (!geo) continue;
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    const mesh = new THREE.Mesh(geo, e.mat);
    mesh.name = "static-batch";
    mesh.castShadow = e.cast;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.raycast = () => {}; // clicks go to the hidden originals
    root.add(mesh);
    s.merged.push(mesh);
  }
}

/**
 * Merges the static meshes of its children. `enabled` = false renders them as they are.
 * The subtree is compared every `every` seconds. When it changes, the batch is dropped at once (so a hover
 * highlight or a new model shows immediately) and rebuilt after it has been quiet for `quiet` seconds.
 * `cell` (metres) splits large areas into chunks that can still be culled off screen.
 */
export function StaticBatch({ children, enabled = true, every = 0.5, quiet = 0.4, cell = 0 }: { children: ReactNode; enabled?: boolean; every?: number; quiet?: number; cell?: number }) {
  const root = useRef<THREE.Group>(null);
  const st = useRef<State>({ sig: "", pending: 0, merged: [], hidden: [], check: 0 });
  useFrame((state) => {
    const g = root.current;
    if (!g) return;
    const s = st.current;
    if (!enabled) {
      if (s.merged.length) release(s, g);
      s.sig = "";
      return;
    }
    const now = state.clock.elapsedTime;
    if (now < s.check) return;
    s.check = now + every;
    // look at the live subtree as React left it (originals shown again only for the comparison)
    const mergedSet = new Set<THREE.Object3D>(s.merged);
    for (const m of s.hidden) m.visible = true;
    const list: THREE.Mesh[] = [];
    collect(g, mergedSet, list);
    for (const m of s.hidden) m.visible = false;
    const sig = signature(list);
    if (sig !== s.sig) {
      if (process.env.NODE_ENV !== "production") {
        const w = window as unknown as { __batchLog?: string[] };
        (w.__batchLog ??= []).push(`${g.parent?.name || g.id} n=${list.length} ${s.sig} -> ${sig}`);
      }
      // changed: show the live meshes right away, and merge again once things settle
      if (s.merged.length) release(s, g);
      s.sig = sig;
      s.pending = now + quiet;
      return;
    }
    if (s.pending && now >= s.pending) {
      s.pending = 0;
      const t0 = performance.now();
      build(g, list, s, cell);
      if (process.env.NODE_ENV !== "production") (window as unknown as { __batchLog: string[] }).__batchLog?.push(`built ${list.length} in ${Math.round(performance.now() - t0)} ms`);
    }
  });
  return (
    <group ref={root} userData={{ batchRoot: true }}>
      {children}
    </group>
  );
}
