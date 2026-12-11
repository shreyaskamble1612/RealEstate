"use client";
/**
 * The Blender-built shell and furniture of a flat, with its lighting baked into the textures, placed in the
 * flat's own frame (so it sits in the real tower, mirrored where the flat is mirrored).
 * Unlit materials: the light is already in the pixels, so this is cheaper to draw than the coded rooms.
 */
import { createContext, useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { useExplorer } from "./store";
import { TOWERS, getUnit } from "@/data/project";
import { bakedFor } from "../tour/tours";
import { boxGeo } from "./materials";
import type { BakedFlat } from "../tour/tours";

/** true inside a baked flat: the coded doors skip their own frames (the Blender walls have them) */
export const BakedShell = createContext(false);

const DRACO = "/draco/";
type Box = [number, number, number, number];

export function useBakedModel(flat: BakedFlat) {
  const time = useExplorer((s) => s.time);
  return `${flat.base}/${flat.models[time]}`;
}

// its own Draco decoder (the local copy in /draco/): drei's shared one is pointed at a CDN by other models
let draco: DRACOLoader | null = null;
const withDraco = (loader: GLTFLoader) => {
  if (!draco) draco = new DRACOLoader().setDecoderPath(DRACO);
  loader.setDRACOLoader(draco);
};

/** one download per model, shared by every mount; a failed download is forgotten so the next attempt retries */
const cache = new Map<string, Promise<THREE.Group>>();
function loadModel(url: string, tries = 3): Promise<THREE.Group> {
  let p = cache.get(url);
  if (!p) {
    const loader = new GLTFLoader();
    withDraco(loader);
    p = loader.loadAsync(url).then(
      (g) => g.scene,
      (e) => {
        cache.delete(url);
        if (tries > 1) return new Promise<THREE.Group>((res) => setTimeout(res, 1500)).then(() => loadModel(url, tries - 1));
        throw e;
      },
    );
    cache.set(url, p);
  }
  return p;
}

export function preloadBaked(flat: BakedFlat) {
  for (const f of Object.values(flat.models)) void loadModel(`${flat.base}/${f}`).catch(() => {});
}

const unlit = new WeakMap<THREE.Material, THREE.Material>();
function bakedMaterial(src: THREE.Material) {
  let m = unlit.get(src);
  if (m) return m;
  const s = src as THREE.MeshStandardMaterial;
  const b = new THREE.MeshBasicMaterial({
    map: s.map ?? null,
    color: s.map ? 0xffffff : s.color,
    transparent: s.transparent,
    opacity: s.opacity,
    depthWrite: !s.transparent,
    toneMapped: false, // the bake was graded in Blender (AgX), show it as rendered
  });
  if (b.map) b.map.anisotropy = 8;
  unlit.set(src, (m = b));
  return m;
}

function prepare(scene: THREE.Group) {
  const g = scene.clone(true);
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.material = bakedMaterial(m.material as THREE.Material);
    m.castShadow = m.receiveShadow = false;
    m.raycast = () => {}; // clicks go to the coded floor/doors (click-to-walk, door taps)
    m.userData.ceiling = /ceiling|roof|plain/i.test(m.name) || /ceiling|roof|plain/i.test(m.parent?.name ?? "");
  });
  return g;
}

/** null until the first model is ready; switching time of day keeps showing the old lighting until the new one loads */
export function BakedInterior({ flat, ceiling }: { flat: BakedFlat; ceiling: boolean }) {
  const url = useBakedModel(flat);
  const [model, setModel] = useState<THREE.Group | null>(null);
  useEffect(() => {
    let live = true;
    loadModel(url)
      .then((sc) => live && setModel(prepare(sc)))
      .catch((e) => console.warn("baked flat failed to load", url, e));
    return () => void (live = false);
  }, [url]);
  // ceilings and roof only in the walkthrough: the dollhouse looks in from above
  useEffect(() => {
    model?.traverse((o) => {
      if (o.userData.ceiling) o.visible = ceiling;
    });
  }, [model, ceiling]);
  if (!model) return null;
  const { sx, ox, sz, oz } = flat.frame;
  // glTF is y-up with z = −(Blender y), so lz = sz·y + oz becomes z·(−sz) + oz
  return <primitive object={model} position={[ox, 0, oz]} scale={[sx, 1, -sz]} />;
}

/** invisible stand-ins for the Blender furniture, so click-to-walk routes go around the sofa and table */
export function BakedObstacles({ flat }: { flat: BakedFlat }) {
  const [boxes, setBoxes] = useState<Box[]>([]);
  useEffect(() => {
    let live = true;
    fetch(`${flat.base}/nav.json`)
      .then((r) => r.json())
      .then((n: { furniture: Box[] }) => live && setBoxes(n.furniture));
    return () => void (live = false);
  }, [flat.base]);
  const { sx, ox, sz, oz } = flat.frame;
  return (
    <>
      {boxes.map(([x0, y0, x1, y1], i) => {
        const ax = sx * x0 + ox, bx = sx * x1 + ox, az = sz * y0 + oz, bz = sz * y1 + oz;
        return (
          <mesh key={i} visible={false} geometry={boxGeo} position={[(ax + bx) / 2, 0.45, (az + bz) / 2]} scale={[Math.abs(bx - ax), 0.7, Math.abs(bz - az)]} />
        );
      })}
    </>
  );
}

/** a soft gold wash over a room picked on the plan (the coded floors are hidden under the baked ones) */
export function RoomHighlight({ r }: { r: { x: number; z: number; w: number; d: number } }) {
  const m = useMemo(() => new THREE.MeshBasicMaterial({ color: "#e8c77a", transparent: true, opacity: 0.45, depthWrite: false }), []);
  return <mesh geometry={boxGeo} material={m} position={[r.x + r.w / 2, 0.012, r.z + r.d / 2]} scale={[r.w - 0.1, 0.004, r.d - 0.1]} />;
}

/** true while the camera is inside a baked flat (walkthrough, balcony or outside view of it) */
export function useInsideBaked() {
  return useExplorer((s) => {
    if (s.level !== "unit" || s.view === "dollhouse" || s.floor === null || s.unitPos === null) return false;
    const t = TOWERS.find((x) => x.id === s.towerId);
    return !!t && !!bakedFor(getUnit(t, s.floor, s.unitPos).type.id);
  });
}
