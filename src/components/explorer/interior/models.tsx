"use client";
/**
 * Photo-scanned furniture & plants (Poly Haven, CC0) in /public/assets/models/<id>/<id>.gltf.
 * Each model is measured on load, centred, dropped onto the floor and scaled to the slot the
 * procedural layout reserved for it, so it can replace a hand-built piece without moving anything.
 */
import { Component, Suspense, useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";

export type ModelId =
  | "sofa_03"
  | "modern_coffee_table_01"
  | "dining_chair_02"
  | "dining_table"
  | "mid_century_lounge_chair"
  | "ArmChair_01"
  | "side_table_01"
  | "potted_plant_02"
  | "potted_plant_04"
  | "pachira_aquatica_01"
  | "calathea_orbifolia_01"
  | "shrub_02"
  | "shrub_03"
  | "shrub_04"
  | "modern_ceiling_lamp_01"
  | "throw_pillows_01"
  | "painted_wooden_nightstand"
  | "modern_wooden_cabinet"
  | "ceiling_fan"
  | "street_lamp_01"
  | "outdoor_table_chair_set_01"
  | "modern_arm_chair_01"
  | "coffee_table_round_01"
  | "Ottoman_01"
  | "ceramic_vase_01"
  | "ceramic_vase_03"
  | "hanging_picture_frame_02"
  | "standing_picture_frame_01"
  // Wayfair furniture from the Khronos glTF sample assets (CC-BY 4.0, credited in the site footer)
  | "GlamVelvetSofa"
  | "SheenChair";

const GLB = new Set<ModelId>(["GlamVelvetSofa", "SheenChair"]);
export const modelUrl = (id: ModelId) => `/assets/models/${id}/${id}.${GLB.has(id) ? "glb" : "gltf"}`;

interface FitProps {
  id: ModelId;
  /** target footprint/height in metres; the model is scaled uniformly to fit inside it */
  w?: number;
  h?: number;
  d?: number;
  /** extra yaw (radians) if a scan's front isn't +z */
  yaw?: number;
  /** "floor" = bottom at y=0 (default), "ceiling" = top at y=0 (hang from a ceiling point) */
  anchor?: "floor" | "ceiling";
  /** stretch to the exact box instead of a uniform fit (good for sofas/tables of varying length) */
  stretch?: boolean;
  shadows?: boolean;
  /** recolour materials whose name contains a key (e.g. { fabric: "#cdbda6" }); the scan's own texture stays */
  tint?: Record<string, string>;
}

function Fitted({ id, w, h, d, yaw = 0, anchor = "floor", stretch = false, shadows = true, tint }: FitProps) {
  const { scene } = useGLTF(modelUrl(id));
  const obj = useMemo(() => {
    const root = scene.clone(true);
    root.rotation.y = yaw;
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const ratios = [w ? w / size.x : Infinity, h ? h / size.y : Infinity, d ? d / size.z : Infinity];
    const u = Math.min(...ratios.filter(Number.isFinite), 100);
    const sx = stretch && w ? w / size.x : u;
    const sy = stretch && h ? h / size.y : u;
    const sz = stretch && d ? d / size.z : u;
    const wrap = new THREE.Group();
    const c = box.getCenter(new THREE.Vector3());
    root.position.set(-c.x, anchor === "floor" ? -box.min.y : -box.max.y, -c.z);
    wrap.add(root);
    wrap.scale.set(sx, sy, sz);
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = shadows;
        m.receiveShadow = true;
        if (tint) {
          const mat = m.material as THREE.MeshStandardMaterial;
          const key = Object.keys(tint).find((k) => mat.name.toLowerCase().includes(k.toLowerCase()));
          if (key) {
            const c = mat.clone();
            c.color.set(tint[key]);
            const pm = c as THREE.MeshPhysicalMaterial;
            if (pm.sheen) pm.sheenColor?.set(tint[key]).lerp(new THREE.Color("#ffffff"), 0.4);
            m.material = c;
          }
        }
      }
    });
    return wrap;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tint is a literal per call site
  }, [scene, w, h, d, yaw, anchor, stretch, shadows, JSON.stringify(tint)]);
  return <primitive object={obj} />;
}

/** falls back to the procedural piece if a model file is missing or fails to parse */
class ModelBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** scanned model in a slot; shows `fallback` (the hand-built version) while loading or on error */
export function Real(props: FitProps & { fallback?: ReactNode }) {
  const { fallback = null, ...fit } = props;
  return (
    <ModelBoundary fallback={fallback}>
      <Suspense fallback={fallback}>
        <Fitted {...fit} />
      </Suspense>
    </ModelBoundary>
  );
}

/* ------------------------------------------------------------------ instanced scans (shrubs, lamps, café sets…) */

export interface Placement {
  x: number;
  z: number;
  y?: number;
  ry?: number;
  s?: number;
}

function ScanInstances({ id, height, items, shadows = false, maxDist = 180 }: { id: ModelId; height: number; items: Placement[]; shadows?: boolean; maxDist?: number }) {
  const { scene } = useGLTF(modelUrl(id));
  const group = useRef<THREE.Group>(null);
  // scans are dense meshes: only draw them when the camera is close enough to see the detail
  const bounds = useMemo(() => {
    const b = new THREE.Box3();
    for (const it of items) b.expandByPoint(new THREE.Vector3(it.x, it.y ?? 0, it.z));
    return b;
  }, [items]);
  useFrame(({ camera }) => {
    if (group.current) group.current.visible = bounds.distanceToPoint(camera.position) < maxDist;
  });
  // bake every mesh of the scan into one normalised geometry per material (bottom at y=0, `height` tall)
  const parts = useMemo(() => {
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scene);
    const size = box.getSize(new THREE.Vector3());
    const c = box.getCenter(new THREE.Vector3());
    const norm = new THREE.Matrix4().makeScale(height / size.y, height / size.y, height / size.y).multiply(new THREE.Matrix4().makeTranslation(-c.x, -box.min.y, -c.z));
    const out: { geo: THREE.BufferGeometry; mat: THREE.Material }[] = [];
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const g = m.geometry.clone();
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(norm, m.matrixWorld));
      out.push({ geo: g, mat: m.material as THREE.Material });
    });
    return out;
  }, [scene, height]);
  return (
    <group ref={group}>
      {parts.map((p, i) => (
        <InstancedPart key={i} geo={p.geo} mat={p.mat} items={items} shadows={shadows} />
      ))}
    </group>
  );
}

function InstancedPart({ geo, mat, items, shadows }: { geo: THREE.BufferGeometry; mat: THREE.Material; items: Placement[]; shadows: boolean }) {
  const ref = (im: THREE.InstancedMesh | null) => {
    if (!im) return;
    const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    items.forEach((it, i) => {
      q.setFromAxisAngle(up, it.ry ?? 0);
      mx.compose(v.set(it.x, it.y ?? 0, it.z), q, s.setScalar(it.s ?? 1));
      im.setMatrixAt(i, mx);
    });
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
  };
  if (!items.length) return null;
  return <instancedMesh ref={ref} args={[geo, mat, items.length]} castShadow={shadows} receiveShadow />;
}

/** many copies of one scanned model, drawn as GPU instances; renders `fallback` while loading */
export function Scans(props: { id: ModelId; height: number; items: Placement[]; shadows?: boolean; maxDist?: number; fallback?: ReactNode }) {
  const { fallback = null, ...rest } = props;
  return (
    <ModelBoundary fallback={fallback}>
      <Suspense fallback={fallback}>
        <ScanInstances {...rest} />
      </Suspense>
    </ModelBoundary>
  );
}
