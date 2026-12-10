import * as THREE from "three";

const cache = new Map<string, THREE.Material>();

export function mat(color: string, opts: { rough?: number; metal?: number; emissive?: string; ei?: number } = {}) {
  const key = `${color}|${opts.rough ?? 0.8}|${opts.metal ?? 0}|${opts.emissive ?? ""}|${opts.ei ?? 0}`;
  let m = cache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      roughness: opts.rough ?? 0.8,
      metalness: opts.metal ?? 0,
      ...(opts.emissive ? { emissive: new THREE.Color(opts.emissive) } : {}),
      emissiveIntensity: opts.ei ?? 0,
    });
    cache.set(key, m);
  }
  return m;
}

export const glassMat = new THREE.MeshPhysicalMaterial({
  color: "#a9c9dc",
  roughness: 0.05,
  metalness: 0.1,
  transparent: true,
  opacity: 0.22,
  depthWrite: false,
  side: THREE.DoubleSide,
});

export const railGlassMat = new THREE.MeshPhysicalMaterial({
  color: "#cfe3ee",
  roughness: 0.05,
  transparent: true,
  opacity: 0.3,
  depthWrite: false,
  side: THREE.DoubleSide,
});

export const boxGeo = new THREE.BoxGeometry(1, 1, 1);
export const cylGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
export const sphGeo = new THREE.SphereGeometry(0.5, 16, 12);

export const FLOOR_COLORS: Record<string, string> = {
  // brochure plan-render palette
  living: "#ccc4b9",
  bedroom: "#c8c4b9",
  master: "#a78566",
  kitchen: "#ccc4b9",
  bath: "#9e9586",
  foyer: "#ccc4b9",
  balcony: "#9a7d5d",
  utility: "#a19275",
  office: "#bfc3c6",
  cabin: "#b58e66",
  conference: "#c2a07a",
  pantry: "#e2ddd5",
  showroom: "#efece6",
  storage: "#b8b4ad",
  dining: "#ccc4b9",
  passage: "#ccc4b9",
  walkin: "#a78566",
};

/* ------------------------------------------------------------------ photo-scanned ground materials (world-space UVs) */
import { pbr, worldUVAll, type PbrId } from "./pbr";

const realCache = new Map<string, THREE.MeshStandardMaterial>();
/** scanned material whose texture is projected in world XZ, so scaled boxes/planes never stretch it */
export function real(id: PbrId, metresPerTile: number, color = "#ffffff", opts: { normalScale?: number; rough?: number } = {}) {
  const key = `${id}|${metresPerTile}|${color}|${opts.normalScale ?? 1}|${opts.rough ?? 1}`;
  let m = realCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      ...pbr(id),
      color,
      roughness: opts.rough ?? 1,
      normalScale: new THREE.Vector2(opts.normalScale ?? 1, opts.normalScale ?? 1),
    });
    worldUVAll(m, 1 / metresPerTile, id);
    realCache.set(key, m);
  }
  return m;
}

const triCache = new Map<string, THREE.MeshStandardMaterial>();
/**
 * scanned material with box-style triplanar projection in world space (picks the axis the
 * surface faces) — for walls, fins, planters and other scaled/instanced boxes.
 */
export function realTri(id: PbrId, metresPerTile: number, color = "#ffffff", opts: { normalScale?: number; rough?: number; metal?: number; env?: number; only?: ("map" | "normalMap" | "roughnessMap")[] } = {}) {
  const key = `${id}|${metresPerTile}|${color}|${JSON.stringify(opts)}`;
  let m = triCache.get(key);
  if (!m) {
    const all = pbr(id);
    const use = opts.only ?? ["map", "normalMap", "roughnessMap"];
    m = new THREE.MeshStandardMaterial({
      map: use.includes("map") ? all.map : null,
      normalMap: use.includes("normalMap") ? all.normalMap : null,
      roughnessMap: use.includes("roughnessMap") ? all.roughnessMap : null,
      color,
      roughness: opts.rough ?? 1,
      metalness: opts.metal ?? 0,
      envMapIntensity: opts.env ?? 1,
      normalScale: new THREE.Vector2(opts.normalScale ?? 1, opts.normalScale ?? 1),
    });
    const sc = (1 / metresPerTile).toFixed(5);
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        {
          vec4 tp = vec4(transformed, 1.0);
          vec3 tn = objectNormal;
          #ifdef USE_INSTANCING
            tp = instanceMatrix * tp;
            tn = mat3(instanceMatrix) * tn;
          #endif
          vec3 wp = (modelMatrix * tp).xyz;
          vec3 wn = abs(normalize(mat3(modelMatrix) * tn));
          vec2 tuv = wn.y > max(wn.x, wn.z) ? wp.xz : (wn.x > wn.z ? wp.zy : wp.xy);
          tuv *= ${sc};
          #ifdef USE_MAP
            vMapUv = tuv;
          #endif
          #ifdef USE_NORMALMAP
            vNormalMapUv = tuv;
          #endif
          #ifdef USE_ROUGHNESSMAP
            vRoughnessMapUv = tuv;
          #endif
        }`,
      );
    };
    m.customProgramCacheKey = () => `tri${id}${sc}${use.join()}`;
    triCache.set(key, m);
  }
  return m;
}
