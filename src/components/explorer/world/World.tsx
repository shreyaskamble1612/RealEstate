"use client";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { boxGeo, cylGeo, mat, real } from "../materials";
import { pbr } from "../pbr";
import { rng, fbm, smoothstep } from "./noise";
import { waterNormals, cloudSprite } from "./maps";
import { Forest } from "./trees";
import { Html } from "@react-three/drei";
import { world, hillsReal, lakePoint, STADIUM, STEP, type Run } from "./layout";
import { LAKES, LANDMARKS, NALA, toModel, toReal, zoneAt, realBearingOfModelDir } from "./geo";
import { TOWERS, getUnit, unitToWorld } from "@/data/project";
import { useExplorer } from "../store";

/* ------------------------------------------------------------------ material helpers */

/** sample the material's map in world XZ instead of mesh UVs (seamless roads/paving) */
export function worldUV(m: THREE.MeshStandardMaterial, scale: number) {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vWXZ;")
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        vec4 wxz = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wxz = instanceMatrix * wxz;
        #endif
        vWXZ = (modelMatrix * wxz).xz;`,
      );
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vWXZ;")
      .replace("#include <map_fragment>", `#ifdef USE_MAP\n diffuseColor *= texture2D(map, vWXZ * ${scale.toFixed(4)});\n#endif`);
  };
  m.customProgramCacheKey = () => `wuv${scale}`;
  return m;
}

const roadMats = {
  asphalt: real("asphalt_02", 4, "#a4a4a4"),
  paving: real("herringbone_pavement", 2.5, "#cfc8bd"),
  curb: new THREE.MeshStandardMaterial({ color: "#c9c4ba", roughness: 0.9 }),
  mark: new THREE.MeshStandardMaterial({ color: "#eeeeea", roughness: 0.7 }),
  yellow: new THREE.MeshStandardMaterial({ color: "#e1b83a", roughness: 0.7 }),
  median: new THREE.MeshStandardMaterial({ color: "#5f7d3a", roughness: 1 }),
  lane: real("asphalt_02", 4, "#b0aca4"),
};

const cityMatCache = new Map<boolean, THREE.MeshStandardMaterial>();
/** building facades: procedural windows, floor slabs, shop shutters & weathering (world-space shader) */
function cityMaterial(night: boolean) {
  const hit = cityMatCache.get(night);
  if (hit) return hit;
  const m = new THREE.MeshStandardMaterial({ roughness: 0.88 });
  m.onBeforeCompile = (s) => {
    const decl = "varying vec3 vHsPos; varying vec3 vHsN; varying float vHsTop; varying float vHsId;";
    s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>\n${decl}`).replace(
      "#include <project_vertex>",
      `#include <project_vertex>
      vec4 hsW = vec4(transformed, 1.0);
      vec3 hsNo = objectNormal;
      vHsTop = 1000.0; vHsId = 0.0;
      #ifdef USE_INSTANCING
        hsW = instanceMatrix * hsW;
        hsNo = mat3(instanceMatrix) * hsNo;
        vHsTop = instanceMatrix[3].y + length(instanceMatrix[1].xyz) * 0.5;
        vHsId = float(gl_InstanceID);
      #endif
      vHsPos = (modelMatrix * hsW).xyz;
      vHsN = normalize(mat3(modelMatrix) * hsNo);`,
    );
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        ${decl}
        float hsHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float hsNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hsHash(i), hsHash(i + vec2(1.0, 0.0)), f.x), mix(hsHash(i + vec2(0.0, 1.0)), hsHash(i + vec2(1.0, 1.0)), f.x), f.y);
        }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float hsWin = 0.0, hsLit = 0.0;
        vec3 hsn = normalize(vHsN);
        float id = vHsId;
        // real paint albedo is far from white; then patchy repainting, damp stains and dust
        diffuseColor.rgb *= 0.84;
        {
          vec2 wp = abs(hsn.x) > abs(hsn.z) ? vHsPos.zy : vHsPos.xy;
          if (abs(hsn.y) > 0.5) wp = vHsPos.xz;
          float blot = hsNoise(wp / 3.5 + id * 3.7) * 0.6 + hsNoise(wp / 0.9 + id) * 0.4;
          diffuseColor.rgb *= 0.86 + 0.2 * blot;
          // vertical rain streaks from the parapet down
          float rain = hsNoise(vec2(wp.x * 1.7 + id * 5.0, vHsPos.y * 0.08)) * smoothstep(vHsTop - 6.0, vHsTop - 0.5, vHsPos.y);
          diffuseColor.rgb *= 1.0 - 0.18 * rain * step(abs(hsn.y), 0.5);
          // dark parapet coping
          diffuseColor.rgb *= 1.0 - 0.35 * step(vHsTop - 0.35, vHsPos.y) * step(abs(hsn.y), 0.5);
        }
        if (abs(hsn.y) < 0.5) {
          vec3 tng = normalize(vec3(-hsn.z, 0.0, hsn.x));
          float u = dot(vHsPos, tng);
          float bay = 2.8 + hsHash(vec2(id, 1.0)) * 1.6;
          vec2 g = vec2((u + hsHash(vec2(id, 2.0)) * 9.0) / bay, (vHsPos.y + 0.06) / 3.1);
          vec2 cell = floor(g), f = fract(g);
          float ww = 0.18 + hsHash(vec2(id, 3.0)) * 0.14;
          float win = step(ww, f.x) * step(f.x, 1.0 - ww) * step(0.26, f.y) * step(f.y, 0.84);
          float frame = step(ww - 0.05, f.x) * step(f.x, 1.05 - ww) * step(0.22, f.y) * step(f.y, 0.88) * (1.0 - win);
          win *= step(0.14, hsHash(cell + id * 7.13));
          float below = step(vHsPos.y, vHsTop - 1.2);
          win *= below;
          float ground = 1.0 - step(1.0, cell.y);
          vec3 shutter = vec3(0.2, 0.21, 0.22) * (0.7 + 0.6 * hsHash(vec2(cell.x, id)));
          float hasShop = step(0.35, hsHash(vec2(id, 5.0)));
          diffuseColor.rgb = mix(diffuseColor.rgb, shutter, ground * hasShop * step(0.06, f.x) * step(f.x, 0.94) * step(f.y, 0.78));
          win *= 1.0 - ground;
          // slab edge / chajja shadow line above each window row
          float slab = (1.0 - smoothstep(0.0, 0.07, f.y)) * below;
          float chajja = smoothstep(0.8, 0.84, f.y) * (1.0 - smoothstep(0.86, 0.9, f.y)) * below * step(0.5, hsHash(vec2(id, 6.0)));
          diffuseColor.rgb *= 1.0 - 0.22 * slab - 0.3 * chajja;
          // monsoon weathering: dark at the base, streaks below sills
          diffuseColor.rgb *= (0.7 + 0.22 * smoothstep(0.0, 4.0, vHsPos.y)) * (0.85 + 0.15 * hsHash(vec2(id, 11.0)));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.53, 0.5), frame * below * (1.0 - ground) * step(0.14, hsHash(cell + id * 7.13)));
          float streak = step(ww, f.x) * step(f.x, 1.0 - ww) * (1.0 - smoothstep(0.0, 0.3, f.y)) * step(0.6, hsHash(cell * 2.3 + id));
          diffuseColor.rgb *= 1.0 - 0.12 * streak;
          vec3 glass = mix(vec3(0.025, 0.03, 0.04), vec3(0.14, 0.17, 0.21), hsHash(cell * 1.7 + id));
          // window grills on some buildings
          float grill = step(0.55, hsHash(vec2(id, 9.0))) * step(0.85, fract(f.x * 9.0));
          glass = mix(glass, vec3(0.35), grill * 0.6);
          diffuseColor.rgb = mix(diffuseColor.rgb, glass, win);
          hsWin = win;
          hsLit = win * step(0.55, hsHash(cell * 3.1 + id * 1.3));
        } else if (hsn.y > 0.5) {
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.26, 0.25, 0.23), 0.7);
        }`,
      )
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.12, hsWin);")
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        ${night ? "totalEmissiveRadiance += mix(vec3(1.0, 0.72, 0.42), vec3(0.85, 0.92, 1.0), step(0.7, hsHash(vec2(id, 4.0)))) * hsLit * 1.4;" : ""}`,
      );
  };
  m.customProgramCacheKey = () => `city-${night}`;
  cityMatCache.set(night, m);
  return m;
}

/* ------------------------------------------------------------------ instanced box helper */

interface BoxI {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  ry?: number;
  c?: string;
}

function Boxes({ items, material, geo = boxGeo, shadow = false, receive = true }: { items: BoxI[]; material: THREE.Material; geo?: THREE.BufferGeometry; shadow?: boolean; receive?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
    const col = new THREE.Color();
    items.forEach((b, i) => {
      e.set(0, b.ry ?? 0, 0);
      mx.compose(v.set(b.x, b.y, b.z), q.setFromEuler(e), s.set(b.sx, b.sy, b.sz));
      m.setMatrixAt(i, mx);
      if (b.c) m.setColorAt(i, col.set(b.c));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [items]);
  if (!items.length) return null;
  return <instancedMesh ref={ref} args={[geo, material, items.length]} castShadow={shadow} receiveShadow={receive} />;
}

/* ------------------------------------------------------------------ terrain & distant hills */

function Terrain() {
  const geo = useMemo(() => {
    const R = 75000, NR = 300, NA = 320;
    const pos: number[] = [], col: number[] = [], idx: number[] = [];
    const c = new THREE.Color();
    const C = {
      green: new THREE.Color("#6f8a45"), dry: new THREE.Color("#a09a68"), soil: new THREE.Color("#9c8a6a"), urban: new THREE.Color("#928b7c"),
      forest: new THREE.Color("#4c6532"), rock: new THREE.Color("#8a7d63"), field1: new THREE.Color("#7f9548"), field2: new THREE.Color("#a89a64"),
      field3: new THREE.Color("#8c7a58"), cane: new THREE.Color("#5f8a3a"), barren: new THREE.Color("#a38d6a"),
    };
    for (let i = 0; i <= NR; i++) {
      const rr = R * Math.pow(i / NR, 3);
      for (let j = 0; j < NA; j++) {
        const a = (j / NA) * Math.PI * 2;
        const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
        const [e, n] = toReal(x, z);
        const h = hillsReal(e, n) - 0.06;
        pos.push(x, h, z);
        const zone = zoneAt(e, n);
        const n1 = fbm(e / 180, n / 180, 3), n2 = fbm(e / 60 + 7, n / 60 + 3, 2);
        c.copy(C.green).lerp(C.dry, smoothstep(0.42, 0.62, n1)).lerp(C.soil, smoothstep(0.6, 0.75, n2) * 0.6);
        if (zone === "urban" || zone === "oldcity") c.lerp(C.urban, 0.55);
        else if (zone === "open") c.lerp(C.barren, 0.65);
        else if (zone === "farm" || zone === "village") {
          // patchwork of sugarcane, ploughed and dry fields
          const k = Math.abs(Math.sin(Math.floor(e / 140) * 12.9898 + Math.floor(n / 110) * 78.233) * 43758.5453) % 1;
          c.copy(k < 0.35 ? C.cane : k < 0.6 ? C.field1 : k < 0.82 ? C.field2 : C.field3);
        } else if (zone === "green" || zone === "campus") c.lerp(C.green, 0.6);
        if (h > 15) {
          c.lerp(C.forest, smoothstep(15, 140, h) * smoothstep(0.42, 0.6, fbm(e / 700, n / 700, 3)));
          c.lerp(C.rock, smoothstep(180, 420, h) * 0.45);
        }
        col.push(c.r, c.g, c.b);
      }
    }
    for (let i = 0; i < NR; i++)
      for (let j = 0; j < NA; j++) {
        const a = i * NA + j, b = i * NA + ((j + 1) % NA), c2 = (i + 1) * NA + j, d = (i + 1) * NA + ((j + 1) % NA);
        idx.push(a, b, c2, b, d, c2);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }, []);
  const material = useMemo(() => {
    const g = pbr("leafy_grass");
    const m = new THREE.MeshStandardMaterial({ map: g.map, normalMap: g.normalMap, vertexColors: true, roughness: 1 });
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec2 vWXZ; varying float vCamD;")
        .replace(
          "#include <project_vertex>",
          `#include <project_vertex>
          vec4 wpT = modelMatrix * vec4(transformed, 1.0);
          vWXZ = wpT.xz;
          vCamD = length(wpT.xyz - cameraPosition);
          #ifdef USE_NORMALMAP
            vNormalMapUv = wpT.xz / 3.0;
          #endif`,
        );
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec2 vWXZ; varying float vCamD;")
        .replace(
          "#include <map_fragment>",
          `// real grass scan as luminance detail (two scales to hide tiling), faded out with distance
          vec3 g1 = texture2D(map, vWXZ / 3.0).rgb;
          vec3 g2 = texture2D(map, vWXZ / 37.0 + 0.31).rgb;
          float l = dot(g1, vec3(0.3, 0.59, 0.11)) * 0.6 + dot(g2, vec3(0.3, 0.59, 0.11)) * 0.4;
          float fade = smoothstep(2500.0, 300.0, vCamD);
          diffuseColor.rgb *= mix(vec3(1.0), vec3(l / 0.33), 0.85 * fade) * mix(1.0, 0.92, fade);`,
        );
    };
    m.customProgramCacheKey = () => "terrainReal";
    return m;
  }, []);
  return <mesh geometry={geo} material={material} receiveShadow />;
}

/* ------------------------------------------------------------------ Rankala lake */

function Lakes({ night }: { night: boolean }) {
  const shapes = useMemo(
    () =>
      LAKES.map((l) => {
        const shape = (grow: number) => {
          const sh = new THREE.Shape();
          for (let i = 0; i <= 256; i++) {
            const [x, z] = lakePoint(l, (i / 256) * Math.PI * 2, grow);
            // shape lives in XY; rotating -90deg about X maps shape-Y to world -Z
            if (i === 0) sh.moveTo(x, -z);
            else sh.lineTo(x, -z);
          }
          return sh;
        };
        const w = new THREE.ShapeGeometry(shape(1), 1);
        w.rotateX(-Math.PI / 2);
        const bank = new THREE.ShapeGeometry(shape(1.03), 1);
        bank.rotateX(-Math.PI / 2);
        return { l, water: w, shore: bank };
      }),
    [],
  );
  const material = useMemo(() => {
    const n = waterNormals().clone();
    n.repeat.set(1 / 45, 1 / 45);
    n.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ color: "#1f4652", roughness: 0.12, metalness: 0.1, normalMap: n, normalScale: new THREE.Vector2(0.18, 0.18), envMapIntensity: 1.2 });
  }, []);
  useFrame((_, dt) => {
    const n = material.normalMap!;
    n.offset.x += dt * 0.006;
    n.offset.y += dt * 0.0035;
  });
  const rankala = LAKES[0];
  // Sandhya Math - the small shrine standing in Rankala lake
  const [ix, iz] = toModel(rankala.e - 130, rankala.n - 160);
  const [tx, tz] = toModel(-1080, 1664); // Rankala Tower on the north-east bank
  return (
    <group>
      {shapes.map(({ l, water, shore }) => (
        <group key={l.name}>
          <mesh geometry={shore} material={mat("#8b8172", { rough: 1 })} position={[0, -0.02, 0]} receiveShadow />
          <mesh geometry={water} material={material} position={[0, 0.06, 0]} receiveShadow />
        </group>
      ))}
      <group position={[ix, 0, iz]}>
        <mesh geometry={cylGeo} material={mat("#7b7166")} position={[0, 0.6, 0]} scale={[16, 1.2, 16]} />
        <mesh geometry={boxGeo} material={mat("#9a8f80")} position={[0, 3, 0]} scale={[7, 4.5, 7]} castShadow />
        <mesh position={[0, 8, 0]}>
          <coneGeometry args={[3.6, 6.5, 8]} />
          <meshStandardMaterial color="#a59885" roughness={0.9} />
        </mesh>
        <mesh geometry={cylGeo} material={mat("#c9a45c", { metal: 0.7, rough: 0.3, emissive: "#ffcc66", ei: night ? 1 : 0 })} position={[0, 11.8, 0]} scale={[0.5, 1.2, 0.5]} />
      </group>
      <group position={[tx, 0, tz]}>
        <mesh geometry={boxGeo} material={mat("#b9ad97")} position={[0, 9, 0]} scale={[6, 18, 6]} castShadow />
        <mesh geometry={boxGeo} material={mat("#a39780")} position={[0, 19, 0]} scale={[7.5, 2, 7.5]} />
        <mesh position={[0, 22, 0]}>
          <coneGeometry args={[3.2, 4, 4]} />
          <meshStandardMaterial color="#8f846f" roughness={0.9} />
        </mesh>
      </group>
      {/* ghats: stepped stone embankment on Rankala's east bank */}
      {Array.from({ length: 5 }).map((_, k) => {
        const [x, z] = lakePoint(rankala, 0.15, 1.0 + k * 0.006);
        return <mesh key={k} geometry={boxGeo} material={mat(k % 2 ? "#8d8374" : "#9e9484")} position={[x, 0.15 + k * 0.25, z]} scale={[6, 0.5, 90]} rotation={[0, -0.25 - (59 * Math.PI) / 180, 0]} receiveShadow />;
      })}
    </group>
  );
}

/* ------------------------------------------------------------------ Jayanti Nala stream */

function Nala() {
  const items = useMemo(() => {
    const out: BoxI[] = [];
    const pts = NALA.map(([e, n]) => toModel(e, n));
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
      const L = Math.hypot(bx - ax, bz - az);
      const k = Math.ceil(L / 12);
      for (let j = 0; j < k; j++) {
        const t = (j + 0.5) / k;
        const wob = Math.sin((i * k + j) * 0.7) * 3;
        out.push({ x: ax + (bx - ax) * t + ((bz - az) / L) * wob, y: 0.01, z: az + (bz - az) * t - ((bx - ax) / L) * wob, sx: L / k + 4, sy: 0.08, sz: 7 + Math.sin(j) * 2, ry: Math.atan2(-(bz - az), bx - ax) });
      }
    }
    return out;
  }, []);
  const banks = useMemo(() => items.map((b) => ({ ...b, y: 0, sz: b.sz + 8, sy: 0.06 })), [items]);
  return (
    <>
      <Boxes items={banks} material={mat("#7a6e55", { rough: 1 })} />
      <Boxes items={items} material={mat("#3b5448", { rough: 0.2, metal: 0.1 })} />
    </>
  );
}

/* ------------------------------------------------------------------ Ambabai temple in the old city */

function AmbabaiTemple() {
  const [x, z] = toModel(-387, 1700);
  return (
    <group position={[x, 0, z]} rotation={[0, (-59 * Math.PI) / 180, 0]}>
      <mesh geometry={boxGeo} material={mat("#6d6355")} position={[0, 2, 0]} scale={[60, 4, 45]} castShadow />
      <mesh geometry={boxGeo} material={mat("#5c5246")} position={[0, 7, 0]} scale={[16, 10, 16]} castShadow />
      {[0, 1, 2, 3, 4].map((k) => (
        <mesh key={k} geometry={boxGeo} material={mat(k % 2 ? "#7a6f5f" : "#6b6153")} position={[0, 12.5 + k * 3, 0]} scale={[13 - k * 2.4, 3, 13 - k * 2.4]} />
      ))}
      <mesh position={[0, 29, 0]}>
        <coneGeometry args={[1.6, 4, 8]} />
        <meshStandardMaterial color="#c9a45c" metalness={0.6} roughness={0.35} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ road network */

function pieces(run: Run) {
  const out: { x: number; z: number; len: number; ry: number; hx: number; hz: number }[] = [];
  for (let i = 0; i < run.pts.length - 1; i++) {
    const [ax, az] = run.pts[i], [bx, bz] = run.pts[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    out.push({ x: (ax + bx) / 2, z: (az + bz) / 2, len, ry: Math.atan2(-(bz - az), bx - ax), hx: (bx - ax) / len, hz: (bz - az) / len });
  }
  return out;
}

function RoadNet({ night }: { night: boolean }) {
  const { runs } = world();
  const data = useMemo(() => {
    const lanes: BoxI[] = [], asph: BoxI[] = [], walk: BoxI[] = [], curb: BoxI[] = [], marks: BoxI[] = [], median: BoxI[] = [], prom: BoxI[] = [];
    const poles: BoxI[] = [], heads: BoxI[] = [], arms: BoxI[] = [];
    const r = rng(5);
    for (const run of runs) {
      const ps = pieces(run);
      ps.forEach((p, i) => {
        const L = p.len + 0.8;
        const nx = p.hz, nz = -p.hx; // left normal
        const off = (d: number) => ({ x: p.x + nx * d, z: p.z + nz * d });
        if (run.kind === "prom") {
          prom.push({ x: p.x, y: 0.02, z: p.z, sx: L, sy: 0.16, sz: run.width, ry: p.ry });
          if (i % 2 === 0) {
            const o = off(run.width / 2 - 0.4);
            poles.push({ x: o.x, y: 2, z: o.z, sx: 0.12, sy: 4, sz: 0.12 });
            heads.push({ x: o.x, y: 4.1, z: o.z, sx: 0.45, sy: 0.45, sz: 0.45 });
          }
          return;
        }
        if (run.kind === "lane") {
          lanes.push({ x: p.x, y: -0.01, z: p.z, sx: L, sy: 0.1, sz: run.width, ry: p.ry });
          return;
        }
        asph.push({ x: p.x, y: 0, z: p.z, sx: L, sy: 0.1, sz: run.width, ry: p.ry });
        if (Math.hypot(p.x, p.z) > 2500) return;
        const wk = run.kind === "main" ? 4.5 : run.kind === "artery" ? 3.5 : 2.5;
        for (const s of [-1, 1]) {
          const o = off(s * (run.width / 2 + wk / 2));
          walk.push({ x: o.x, y: 0.05, z: o.z, sx: L, sy: 0.2, sz: wk, ry: p.ry });
          const k = off(s * (run.width / 2 + 0.12));
          curb.push({ x: k.x, y: 0.08, z: k.z, sx: L, sy: 0.26, sz: 0.25, ry: p.ry });
        }
        if (run.kind === "main") {
          median.push({ x: p.x, y: 0.2, z: p.z, sx: L, sy: 0.4, sz: 1.6, ry: p.ry });
          for (const s of [-1, 1]) {
            for (const d of [4.4]) {
              const o = off(s * d);
              marks.push({ x: o.x - p.hx * 5, y: 0.056, z: o.z - p.hz * 5, sx: 4, sy: 0.012, sz: 0.15, ry: p.ry });
              marks.push({ x: o.x + p.hx * 5, y: 0.056, z: o.z + p.hz * 5, sx: 4, sy: 0.012, sz: 0.15, ry: p.ry });
            }
            const e = off(s * (run.width / 2 - 0.5));
            marks.push({ x: e.x, y: 0.056, z: e.z, sx: L, sy: 0.012, sz: 0.15, ry: p.ry });
          }
          if (i % 2 === 0) {
            poles.push({ x: p.x, y: 5, z: p.z, sx: 0.2, sy: 10, sz: 0.2 });
            for (const s of [-1, 1]) {
              const a = off(s * 1.6);
              arms.push({ x: a.x, y: 9.8, z: a.z, sx: 0.12, sy: 0.12, sz: 3.2, ry: p.ry });
              const h = off(s * 3.1);
              heads.push({ x: h.x, y: 9.7, z: h.z, sx: 0.5, sy: 0.18, sz: 1.1, ry: p.ry });
            }
          }
        } else {
          marks.push({ x: p.x - p.hx * 5, y: 0.056, z: p.z - p.hz * 5, sx: 4, sy: 0.012, sz: 0.14, ry: p.ry });
          marks.push({ x: p.x + p.hx * 5, y: 0.056, z: p.z + p.hz * 5, sx: 4, sy: 0.012, sz: 0.14, ry: p.ry });
          if (i % 2 === 0) {
            const s = r() < 0.5 ? -1 : 1;
            const o = off(s * (run.width / 2 + 0.8));
            poles.push({ x: o.x, y: 4, z: o.z, sx: 0.16, sy: 8, sz: 0.16 });
            const a = off(s * (run.width / 2 - 0.4));
            arms.push({ x: a.x, y: 7.9, z: a.z, sx: 0.1, sy: 0.1, sz: 2.4, ry: p.ry });
            const h = off(s * (run.width / 2 - 1.5));
            heads.push({ x: h.x, y: 7.8, z: h.z, sx: 0.45, sy: 0.16, sz: 0.9, ry: p.ry });
          }
        }
      });
    }
    return { lanes, asph, walk, curb, marks, median, prom, poles, heads, arms };
  }, [runs]);
  const lampHead = useMemo(() => new THREE.MeshStandardMaterial({ color: "#e8e4da", emissive: "#ffd394", emissiveIntensity: 0 }), []);
  lampHead.emissiveIntensity = night ? 3.2 : 0;
  const steel = mat("#4a4d52", { metal: 0.6, rough: 0.5 });
  return (
    <group>
      <Boxes items={data.lanes} material={roadMats.lane} />
      <Boxes items={data.asph} material={roadMats.asphalt} />
      <Boxes items={data.walk} material={roadMats.paving} />
      <Boxes items={data.prom} material={roadMats.paving} />
      <Boxes items={data.curb} material={roadMats.curb} />
      <Boxes items={data.marks} material={roadMats.mark} receive={false} />
      <Boxes items={data.median} material={roadMats.median} />
      <Boxes items={data.poles} material={steel} geo={cylGeo} shadow />
      <Boxes items={data.arms} material={steel} />
      <Boxes items={data.heads} material={lampHead} receive={false} />
    </group>
  );
}

/* ------------------------------------------------------------------ city */

function City({ night }: { night: boolean }) {
  const { buildings } = world();
  const { bodies, tanks, cabins, parapets } = useMemo(() => {
    const r = rng(77);
    const bodies: BoxI[] = [], tanks: BoxI[] = [], cabins: BoxI[] = [], parapets: BoxI[] = [];
    for (const b of buildings) {
      const cs = Math.cos(b.ry), sn = Math.sin(b.ry);
      const at = (u: number, t: number) => ({ x: b.x + u * cs + t * sn, z: b.z - u * sn + t * cs });
      bodies.push({ x: b.x, y: b.h / 2 - 0.06, z: b.z, sx: b.w, sy: b.h, sz: b.d, ry: b.ry, c: b.color });
      if (b.tank) {
        const n = b.w * b.d > 260 ? 2 : 1;
        for (let k = 0; k < n; k++) {
          const p = at((r() - 0.5) * b.w * 0.5, (r() - 0.5) * b.d * 0.5);
          tanks.push({ ...p, y: b.h + 0.9, sx: 1.3, sy: 1.6, sz: 1.3, c: r() < 0.8 ? "#1d1f22" : "#e6e1d4" });
        }
      }
      if (b.h > 8 && r() < 0.7) cabins.push({ ...at(b.w * 0.25, -b.d * 0.2), y: b.h + 1.2, sx: 3, sy: 2.6, sz: 3.2, ry: b.ry, c: b.color });
      if (r() < 0.25) parapets.push({ x: b.x, y: b.h + 0.6, z: b.z, sx: b.w * 0.6, sy: 0.15, sz: b.d * 0.6, ry: b.ry, c: r() < 0.5 ? "#4f6b8a" : "#7a6a55" }); // sheet shades
    }
    return { bodies, tanks, cabins, parapets };
  }, [buildings]);
  const plain = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.85 }), []);
  return (
    <group>
      <Boxes items={bodies} material={cityMaterial(night)} shadow />
      <Boxes items={cabins} material={cityMaterial(night)} />
      <Boxes items={tanks} material={plain} geo={cylGeo} />
      <Boxes items={parapets} material={plain} />
    </group>
  );
}

/* ------------------------------------------------------------------ traffic */

type VType = "car" | "auto" | "bus" | "bike";

export function vehicleGeo(type: VType) {
  const parts: THREE.BufferGeometry[] = [];
  const box = (w: number, h: number, d: number, x: number, y: number, shade: number) => {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    g.translate(x, y, 0);
    const c = new Float32Array(g.getAttribute("position").count * 3).fill(shade);
    g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    g.deleteAttribute("uv");
    parts.push(g);
  };
  if (type === "car") {
    box(4.2, 0.75, 1.8, 0, 0.6, 1);
    box(2.3, 0.6, 1.62, -0.2, 1.25, 0.18);
    box(0.5, 0.5, 1.81, 1.4, 0.35, 0.12);
    box(0.5, 0.5, 1.81, -1.4, 0.35, 0.12);
  } else if (type === "auto") {
    box(2.6, 0.7, 1.35, 0, 0.6, 1);
    box(1.9, 0.75, 1.4, -0.2, 1.3, 0.12);
    box(0.6, 0.15, 1.45, -0.2, 1.75, 0.15);
  } else if (type === "bus") {
    box(11, 2.2, 2.5, 0, 1.6, 1);
    box(10.6, 0.8, 2.52, 0, 2.1, 0.15);
    box(11, 0.3, 2.5, 0, 0.45, 0.3);
  } else {
    box(1.8, 0.5, 0.25, 0, 0.55, 0.25);
    box(0.5, 0.9, 0.4, -0.1, 1.25, 1);
  }
  return mergeGeometries(parts)!;
}

export const V_COLORS: Record<VType, string[]> = {
  car: ["#f2f2f0", "#f2f2f0", "#c9cbcd", "#8a8d91", "#1d1e20", "#a81e1e", "#1f3f7a", "#e9e4d6", "#4a5a3c", "#7a2b2b"],
  auto: ["#e2c62c", "#2f6d35", "#e2c62c"],
  bus: ["#b8352c", "#d8d3c4", "#3b6aa8"],
  bike: ["#2b2c30", "#a32424", "#3a3f6a", "#d4d4d4"],
};

interface Vehicle {
  type: VType;
  path: number;
  s: number;
  speed: number;
  dir: 1 | -1;
  off: number;
  slot: number;
}

function Traffic() {
  const { runs } = world();
  const geos = useMemo(() => ({ car: vehicleGeo("car"), auto: vehicleGeo("auto"), bus: vehicleGeo("bus"), bike: vehicleGeo("bike") }), []);
  const material = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.4 }), []);
  const { vehicles, paths, counts } = useMemo(() => {
    const r = rng(91);
    const paths: { pts: [number, number][]; len: number; kind: Run["kind"] }[] = [];
    for (const run of runs) {
      if (run.kind === "prom" || run.kind === "lane") continue;
      const pts = run.pts.filter((p) => Math.hypot(p[0], p[1]) < 2400);
      if (pts.length < 3) continue;
      paths.push({ pts, len: (pts.length - 1) * STEP, kind: run.kind });
    }
    const vehicles: Vehicle[] = [];
    const counts: Record<VType, number> = { car: 0, auto: 0, bus: 0, bike: 0 };
    paths.forEach((p, pi) => {
      const main = p.kind === "main";
      const lanes: [number, 1 | -1, number][] = main
        ? [[2.6, 1, 11], [6.2, 1, 8], [2.6, -1, 12], [6.2, -1, 8.5]]
        : [[2.3, 1, 7 + r() * 2], [2.3, -1, 6.5 + r() * 2]];
      for (const [off, dir, speed] of lanes) {
        const gap = main ? 34 : 110;
        for (let s = r() * gap; s < p.len; s += gap * (0.6 + r() * 0.9)) {
          const roll = r();
          const type: VType = roll < 0.58 ? "car" : roll < 0.8 ? "bike" : roll < 0.94 ? "auto" : "bus";
          vehicles.push({ type, path: pi, s, speed: type === "bike" ? speed * 1.05 : speed, dir, off: type === "bike" ? off + (dir > 0 ? 1 : -1) * 0 : off, slot: counts[type]++ });
        }
      }
    });
    return { vehicles, paths, counts };
  }, [runs]);

  const refs = { car: useRef<THREE.InstancedMesh>(null), auto: useRef<THREE.InstancedMesh>(null), bus: useRef<THREE.InstancedMesh>(null), bike: useRef<THREE.InstancedMesh>(null) };

  useLayoutEffect(() => {
    const r = rng(4);
    const c = new THREE.Color();
    for (const v of vehicles) {
      const m = refs[v.type].current;
      if (!m) continue;
      const pal = V_COLORS[v.type];
      m.setColorAt(v.slot, c.set(pal[Math.floor(r() * pal.length)]));
    }
    (Object.keys(refs) as VType[]).forEach((k) => {
      const m = refs[k].current;
      if (m?.instanceColor) m.instanceColor.needsUpdate = true;
    });
  }, [vehicles]); // eslint-disable-line react-hooks/exhaustive-deps

  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), v: new THREE.Vector3(), one: new THREE.Vector3(1, 1, 1) }), []);
  useFrame((_, dt) => {
    const d = Math.min(dt, 0.1);
    for (const v of vehicles) {
      const p = paths[v.path];
      v.s = (v.s + v.speed * d * v.dir + p.len) % p.len;
      const f = v.s / STEP;
      const i = Math.min(p.pts.length - 2, Math.floor(f));
      const t = f - i;
      const [ax, az] = p.pts[i], [bx, bz] = p.pts[i + 1];
      let hx = bx - ax, hz = bz - az;
      const L = Math.hypot(hx, hz) || 1;
      hx = (hx / L) * v.dir;
      hz = (hz / L) * v.dir;
      // India drives on the left
      const x = ax + (bx - ax) * t + hz * v.off;
      const z = az + (bz - az) * t - hx * v.off;
      tmp.e.set(0, Math.atan2(-hz, hx), 0);
      tmp.m.compose(tmp.v.set(x, 0.05, z), tmp.q.setFromEuler(tmp.e), tmp.one);
      refs[v.type].current?.setMatrixAt(v.slot, tmp.m);
    }
    (Object.keys(refs) as VType[]).forEach((k) => {
      const m = refs[k].current;
      if (m) m.instanceMatrix.needsUpdate = true;
    });
  });

  return (
    <>
      {(Object.keys(geos) as VType[]).map((k) =>
        counts[k] ? <instancedMesh key={k} ref={refs[k]} args={[geos[k], material, counts[k]]} frustumCulled={false} castShadow /> : null,
      )}
    </>
  );
}

/* ------------------------------------------------------------------ hockey stadium across the main road */

function Stadium() {
  const { x, z, ry } = STADIUM;
  const w = 140, d = 100;
  return (
    <group position={[x, 0, z]} rotation={[0, ry, 0]}>
      <mesh geometry={boxGeo} material={mat("#7d9550", { rough: 1 })} position={[0, 0.02, 0]} scale={[w, 0.08, d]} receiveShadow />
      <mesh geometry={boxGeo} material={mat("#a4553e", { rough: 0.95 })} position={[0, 0.06, 0]} scale={[w * 0.62, 0.06, d * 0.72]} receiveShadow />
      <mesh geometry={boxGeo} material={mat("#3f7fb0", { rough: 0.8 })} position={[0, 0.1, 0]} scale={[w * 0.5, 0.04, d * 0.55]} receiveShadow />
      <mesh geometry={boxGeo} material={mat("#f2f2f2")} position={[0, 0.125, 0]} scale={[0.25, 0.01, d * 0.55]} />
      {/* stepped stands on the far side */}
      {Array.from({ length: 6 }).map((_, k) => (
        <mesh key={k} geometry={boxGeo} material={mat(k % 2 ? "#c8c2b6" : "#b5ae9f")} position={[0, 0.5 + k * 0.7, d / 2 - 10 + k * 1.4]} scale={[w * 0.7, 1 + k * 1.4, 1.6]} castShadow />
      ))}
      <mesh geometry={boxGeo} material={mat("#e4e1da")} position={[0, 8.5, d / 2 - 4]} scale={[w * 0.72, 0.3, 9]} castShadow />
      {[-1, 1].map((s) => (
        <group key={s} position={[s * w * 0.36, 0, -d * 0.4]}>
          <mesh geometry={cylGeo} material={mat("#5a5d61")} position={[0, 14, 0]} scale={[0.6, 28, 0.6]} />
          <mesh geometry={boxGeo} material={mat("#d9d9d2")} position={[0, 28.5, 0]} scale={[5, 3, 0.6]} />
        </group>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ clouds */

function Clouds() {
  const sprites = useMemo(() => {
    const r = rng(13);
    return Array.from({ length: 70 }, (_, i) => {
      const a = r() * Math.PI * 2, d = 1500 + r() * 9000;
      const w = 700 + r() * 1100;
      return { p: [Math.cos(a) * d, 1300 + r() * 900, Math.sin(a) * d] as [number, number, number], s: [w, w * 0.38, 1] as [number, number, number], v: i % 4, o: 0.55 + r() * 0.4 };
    });
  }, []);
  const mats = useMemo(() => [0, 1, 2, 3].map((v) => new THREE.SpriteMaterial({ map: cloudSprite(v), transparent: true, depthWrite: false, fog: false, toneMapped: false, opacity: 0.85 })), []);
  return (
    <>
      {sprites.map((c, i) => (
        <sprite key={i} position={c.p} scale={c.s} material={mats[c.v]} />
      ))}
    </>
  );
}

/* ------------------------------------------------------------------ street & landmark labels */

function Labels() {
  const level = useExplorer((st) => st.level);
  const preset = useExplorer((st) => st.preset);
  const view = useExplorer((st) => st.view);
  const towerId = useExplorer((st) => st.towerId);
  const floor = useExplorer((st) => st.floor);
  const unitPos = useExplorer((st) => st.unitPos);
  const { labels } = world();
  const aerial = level === "site" && preset === "aerial";
  const facing = useMemo(() => {
    const t = TOWERS.find((x) => x.id === towerId);
    if (!t || floor === null || unitPos === null) return null;
    const u = getUnit(t, floor, unitPos);
    const c0 = unitToWorld(u, u.type.width / 2, 0, u.type.depth / 2);
    const c1 = unitToWorld(u, u.type.width / 2, 0, u.type.depth / 2 + 1);
    return { deg: realBearingOfModelDir(c1[0] - c0[0], c1[2] - c0[2]), at: toReal(c0[0], c0[2]) };
  }, [towerId, floor, unitPos]);
  const firstPerson = level === "unit" && view === "balcony";
  const marks = useMemo(
    () =>
      LANDMARKS.map((l) => {
        const [x, z] = toModel(l.e, l.n);
        const y = l.far ? hillsReal(l.e, l.n) + 120 : 40;
        return { ...l, x, z, y };
      }),
    [],
  );
  if (!aerial && !firstPerson) return null;
  return (
    <>
      {aerial &&
        labels.map((l) => (
          <Html key={l.text} position={[l.x, 4, l.z]} center zIndexRange={[5, 0]} style={{ pointerEvents: "none" }}>
            <div className="map-tag road-tag">{l.text}</div>
          </Html>
        ))}
      {marks
        .filter((m) => {
          if (aerial) return Math.hypot(m.x, m.z) < 3500 && !m.name.includes("Chowk");
          if (!facing) return true;
          const b = ((Math.atan2(m.e - facing.at[0], m.n - facing.at[1]) * 180) / Math.PI + 360) % 360;
          return Math.abs(((b - facing.deg + 540) % 360) - 180) < 80;
        })
        .map((m) => (
          <Html key={m.name} position={[m.x, m.y, m.z]} center zIndexRange={[5, 0]} style={{ pointerEvents: "none" }}>
            <div className={`map-tag ${firstPerson ? "view-tag" : ""}`}>{m.name}</div>
          </Html>
        ))}
    </>
  );
}

/* ------------------------------------------------------------------ world root */

export function World({ night, time }: { night: boolean; time: "day" | "sunset" | "night" }) {
  const w = world();
  return (
    <group>
      <Terrain />
      <Lakes night={night} />
      <AmbabaiTemple />
      <Nala />
      <RoadNet night={night} />
      <City night={night} />
      <Stadium />
      <Traffic />
      <Forest trees={w.nearTrees} shadow />
      <Forest trees={w.trees} far />
      {time !== "night" && <Clouds />}
      <Labels />
    </group>
  );
}
