import * as THREE from "three";

/**
 * Photo-scanned PBR texture sets (Poly Haven, CC0) stored in /public/assets/textures/<id>/{diff,nor,rough}.jpg
 */
export type PbrId =
  | "painted_plaster_wall"
  | "white_sandstone_blocks_02"
  | "marble_tiles"
  | "wood_floor"
  | "laminate_floor_02"
  | "floor_tiles_06"
  | "leafy_grass"
  | "asphalt_02"
  | "herringbone_pavement"
  | "bark_brown_02"
  | "concrete_floor"
  | "granite_tile"
  | "fabric_pattern_07"
  | "velour_velvet"
  | "wool_boucle"
  | "rough_linen"
  | "leather_white"
  | "white_oak_veneer"
  | "smoked_walnut_veneer"
  | "plank_flooring_04";

export interface PbrSet {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
}

const loader = typeof window !== "undefined" ? new THREE.TextureLoader() : null;
const cache = new Map<string, PbrSet>();

function load(url: string, srgb: boolean, rx: number, ry: number) {
  const t = loader ? loader.load(url) : new THREE.Texture();
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.anisotropy = 8;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return t;
}

/** textures for one set; repeat = tiles per UV unit */
export function pbr(id: PbrId, rx = 1, ry = rx): PbrSet {
  const key = `${id}|${rx}|${ry}`;
  let s = cache.get(key);
  if (!s) {
    const base = `/assets/textures/${id}/`;
    s = {
      map: load(base + "diff.jpg", true, rx, ry),
      normalMap: load(base + "nor.jpg", false, rx, ry),
      roughnessMap: load(base + "rough.jpg", false, rx, ry),
    };
    cache.set(key, s);
  }
  return s;
}

const matCache = new Map<string, THREE.MeshStandardMaterial>();
/** cached MeshStandardMaterial using a scanned texture set */
export function pbrMat(
  id: PbrId,
  rx = 1,
  ry = rx,
  opts: { color?: string; normalScale?: number; roughness?: number; metalness?: number; envMapIntensity?: number } = {},
) {
  const key = `${id}|${rx}|${ry}|${JSON.stringify(opts)}`;
  let m = matCache.get(key);
  if (!m) {
    const s = pbr(id, rx, ry);
    m = new THREE.MeshStandardMaterial({
      ...s,
      color: opts.color ?? "#ffffff",
      roughness: opts.roughness ?? 1,
      metalness: opts.metalness ?? 0,
      normalScale: new THREE.Vector2(opts.normalScale ?? 1, opts.normalScale ?? 1),
      envMapIntensity: opts.envMapIntensity ?? 1,
    });
    matCache.set(key, m);
  }
  return m;
}

/**
 * Re-maps every texture lookup of a standard material to world XZ (seamless on large merged
 * ground/road meshes whose own UVs are meaningless). `scale` = texture repeats per metre.
 */
export function worldUVAll(m: THREE.MeshStandardMaterial, scale: number, tag = "") {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    prev?.call(m, s, r);
    s.vertexShader = s.vertexShader.replace(
      "#include <project_vertex>",
      `#include <project_vertex>
      {
        vec4 wxzAll = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wxzAll = instanceMatrix * wxzAll;
        #endif
        vec2 wuv = (modelMatrix * wxzAll).xz * ${scale.toFixed(5)};
        #ifdef USE_MAP
          vMapUv = wuv;
        #endif
        #ifdef USE_NORMALMAP
          vNormalMapUv = wuv;
        #endif
        #ifdef USE_ROUGHNESSMAP
          vRoughnessMapUv = wuv;
        #endif
      }`,
    );
  };
  m.customProgramCacheKey = () => `wuvAll${scale}${tag}`;
  return m;
}
