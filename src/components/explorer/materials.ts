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
      emissive: opts.emissive ? new THREE.Color(opts.emissive) : undefined,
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
  living: "#c9a77f",
  bedroom: "#d6bc98",
  master: "#cfae86",
  kitchen: "#e4e0d8",
  bath: "#d7dde0",
  foyer: "#ded3c2",
  balcony: "#b9b2a6",
  utility: "#d0ccc4",
  office: "#bfc3c6",
  cabin: "#b58e66",
  conference: "#c2a07a",
  pantry: "#e2ddd5",
  showroom: "#efece6",
  storage: "#b8b4ad",
};
