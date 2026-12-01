"use client";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Html } from "@react-three/drei";
import { TOWERS, HOTSPOTS, plateSize } from "@/data/project";
import { boxGeo, cylGeo, mat } from "./materials";
import { useExplorer } from "./store";
import { textTexture } from "./textures";

function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

/* plot & road constants (metres) */
const PLOT = { x0: -126, x1: 110, z0: -106, z1: 100 };
const MAIN_ROAD_Z = 113;
const SIDE_ROAD_X = 120;
const GATE_X = 6;

function blocked(x: number, z: number, pad: number) {
  if (TOWERS.some((t) => {
    const { w, d } = plateSize(t);
    return Math.abs(x - t.x) < w / 2 + pad && Math.abs(z - t.z) < d / 2 + pad;
  })) return true;
  return false;
}

/* ------------------------------------------------------------------ instanced vegetation */

function Instanced({ items, geometry, color, flat }: { items: { p: [number, number, number]; s: [number, number, number] }[]; geometry: THREE.BufferGeometry; color: string; flat?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    items.forEach((it, i) => {
      m.compose(new THREE.Vector3(...it.p), q, new THREE.Vector3(...it.s));
      ref.current?.setMatrixAt(i, m);
    });
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
  }, [items]);
  return (
    <instancedMesh ref={ref} args={[geometry, undefined, items.length]} castShadow>
      <meshStandardMaterial color={color} roughness={0.9} flatShading={flat} />
    </instancedMesh>
  );
}

const trunkGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 6);
const crownGeo = new THREE.IcosahedronGeometry(0.5, 1);
/** one palm crown = 8 drooping fronds merged into a single geometry (unit scale) */
const palmCrownGeo = (() => {
  const parts: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 8; k++) {
    const leaf = new THREE.BoxGeometry(0.16, 0.02, 0.5);
    leaf.translate(0, 0, 0.25);
    leaf.rotateX(0.35 + (k % 2) * 0.25);
    leaf.rotateY((k / 8) * Math.PI * 2);
    parts.push(leaf);
  }
  const merged = new THREE.BufferGeometry();
  const pos: number[] = [];
  const nor: number[] = [];
  for (const g of parts) {
    const ng = g.toNonIndexed();
    pos.push(...(ng.getAttribute("position").array as Float32Array));
    nor.push(...(ng.getAttribute("normal").array as Float32Array));
  }
  merged.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  merged.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  return merged;
})();

function Vegetation() {
  const { trees, palms, shrubs } = useMemo(() => {
    const r = rng(7);
    const trees: [number, number, number][] = [];
    const palms: [number, number][] = [];
    const shrubs: [number, number, number][] = [];
    // front lawn trees
    for (let i = 0; i < 26; i++) {
      const x = -122 + r() * 100, z = 48 + r() * 48;
      if (!blocked(x, z, 6)) trees.push([x, z, 0.9 + r() * 0.6]);
    }
    // boundary rows
    for (let x = PLOT.x0 + 4; x < PLOT.x1; x += 8) trees.push([x, PLOT.z0 + 3, 0.9 + r() * 0.4]);
    for (let z = PLOT.z0 + 6; z < 40; z += 8) trees.push([PLOT.x0 + 3, z, 0.9 + r() * 0.4]);
    for (let z = PLOT.z0 + 6; z < 40; z += 9) trees.push([PLOT.x1 - 3, z, 0.8 + r() * 0.4]);
    // driveway palms & planters
    for (let z = 46; z < 96; z += 7) {
      palms.push([GATE_X - 6.5, z]);
      palms.push([GATE_X + 6.5, z + 3.5]);
      shrubs.push([GATE_X - 6.2, z, 1]);
      shrubs.push([GATE_X + 6.2, z + 2, 1]);
    }
    // courtyard palms
    for (const [x, z] of [[-46, -36], [-14, -36], [-46, -54], [-14, -54], [-42, -12], [-18, -12], [-60, -10], [-80, -10], [-60, -46], [-80, -46], [10, -18], [-2, -40]] as [number, number][])
      palms.push([x, z]);
    // road-side palms along front road
    for (let x = -112; x < 20; x += 12) palms.push([x, 45]);
    // shrub beds around towers
    for (const t of TOWERS) {
      if (t.use === "Commercial") continue;
      const { w, d } = plateSize(t);
      for (let i = 0; i < 10; i++) {
        const a = r() * Math.PI * 2;
        shrubs.push([t.x + Math.cos(a) * (w / 2 + 7), t.z + Math.sin(a) * (d / 2 + 7), 0.8 + r() * 0.8]);
      }
    }
    return { trees, palms, shrubs };
  }, []);

  const treeTrunks = trees.map(([x, z, s]) => ({ p: [x, 1.8 * s, z] as [number, number, number], s: [0.4 * s, 3.6 * s, 0.4 * s] as [number, number, number] }));
  const treeCrowns = trees.map(([x, z, s]) => ({ p: [x, 5.2 * s, z] as [number, number, number], s: [4.4 * s, 3.8 * s, 4.4 * s] as [number, number, number] }));
  const palmTrunks = palms.map(([x, z]) => ({ p: [x, 4, z] as [number, number, number], s: [0.3, 8, 0.3] as [number, number, number] }));
  const palmCrowns = palms.map(([x, z]) => ({ p: [x, 8, z] as [number, number, number], s: [9, 9, 9] as [number, number, number] }));
  const shrubItems = shrubs.map(([x, z, s]) => ({ p: [x, 0.5 * s, z] as [number, number, number], s: [1.8 * s, 1.1 * s, 1.8 * s] as [number, number, number] }));

  return (
    <>
      <Instanced items={treeTrunks} geometry={trunkGeo} color="#5d4a3a" />
      <Instanced items={treeCrowns} geometry={crownGeo} color="#4f7a3a" flat />
      <Instanced items={palmTrunks} geometry={trunkGeo} color="#8a7a66" />
      <Instanced items={palmCrowns} geometry={palmCrownGeo} color="#4f8a35" />
      <Instanced items={shrubItems} geometry={crownGeo} color="#6a9a45" flat />
    </>
  );
}

/* ------------------------------------------------------------------ surroundings */

function Surroundings({ night }: { night: boolean }) {
  const bRef = useRef<THREE.InstancedMesh>(null);
  const { buildings, trees } = useMemo(() => {
    const r = rng(42);
    const palette = ["#ece9e2", "#e3dfd6", "#f2efe8", "#d8d3c8", "#e9e2d2", "#cfd3d6"];
    const buildings: { x: number; z: number; w: number; d: number; h: number; c: THREE.Color }[] = [];
    const trees: { p: [number, number, number]; s: [number, number, number] }[] = [];
    let guard = 0;
    while (buildings.length < 520 && guard++ < 30000) {
      const x = (r() - 0.5) * 1800;
      const z = (r() - 0.5) * 1800;
      if (x > PLOT.x0 - 30 && x < PLOT.x1 + 30 && z > PLOT.z0 - 30 && z < PLOT.z1 + 30) continue;
      if (Math.abs(z - MAIN_ROAD_Z) < 22 || Math.abs(x - SIDE_ROAD_X) < 18) continue;
      const lx = (x + 450) / 650, lz = (z + 1250) / 380;
      if (lx * lx + lz * lz < 1.2) continue;
      // keep the hockey-stadium side (south of main road, near site) open & green
      if (z > MAIN_ROAD_Z + 20 && z < MAIN_ROAD_Z + 140 && x > -150 && x < 150) continue;
      const dist = Math.hypot(x, z);
      const tall = r() < 0.06 ? 2.2 : 1;
      buildings.push({ x, z, w: 10 + r() * 16, d: 10 + r() * 14, h: (7 + r() * 14) * tall * (dist < 350 ? 1.1 : 0.9), c: new THREE.Color(palette[Math.floor(r() * palette.length)]) });
    }
    guard = 0;
    while (trees.length < 900 && guard++ < 30000) {
      const x = (r() - 0.5) * 1600;
      const z = (r() - 0.5) * 1600;
      if (x > PLOT.x0 - 6 && x < PLOT.x1 + 6 && z > PLOT.z0 - 6 && z < PLOT.z1 + 6) continue;
      if (Math.abs(z - MAIN_ROAD_Z) < 12 || Math.abs(x - SIDE_ROAD_X) < 10) continue;
      const lx = (x + 450) / 650, lz = (z + 1250) / 380;
      if (lx * lx + lz * lz < 1.05) continue;
      const s = 1 + r() * 1.2;
      trees.push({ p: [x, 4.5 * s, z], s: [6 * s, 5.5 * s, 6 * s] });
    }
    return { buildings, trees };
  }, []);

  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    buildings.forEach((b, i) => {
      m.compose(new THREE.Vector3(b.x, b.h / 2, b.z), q, new THREE.Vector3(b.w, b.h, b.d));
      bRef.current?.setMatrixAt(i, m);
      bRef.current?.setColorAt(i, night ? b.c.clone().multiplyScalar(0.3) : b.c);
    });
    if (bRef.current) {
      bRef.current.instanceMatrix.needsUpdate = true;
      if (bRef.current.instanceColor) bRef.current.instanceColor.needsUpdate = true;
    }
  }, [buildings, night]);

  return (
    <>
      <instancedMesh ref={bRef} args={[boxGeo, undefined, buildings.length]} receiveShadow>
        <meshStandardMaterial roughness={0.9} emissive={night ? "#4a3414" : "#000"} emissiveIntensity={night ? 0.5 : 0} />
      </instancedMesh>
      <Instanced items={trees} geometry={crownGeo} color="#4d6f35" flat />
      {/* hockey stadium grounds across the main road */}
      <mesh geometry={boxGeo} material={mat("#7e9a4c", { rough: 1 })} position={[0, 0.03, MAIN_ROAD_Z + 75]} scale={[240, 0.06, 100]} receiveShadow />
      <mesh geometry={boxGeo} material={mat("#5d8f45", { rough: 1 })} position={[0, 0.05, MAIN_ROAD_Z + 80]} scale={[90, 0.06, 55]} />
    </>
  );
}

/* ------------------------------------------------------------------ roads */

function Roads({ night }: { night: boolean }) {
  const asphalt = mat("#3f4043", { rough: 0.95 });
  const white = mat("#f0eee6");
  const foot = mat("#a29d94", { rough: 0.9 });
  const dashes = useMemo(() => Array.from({ length: 70 }, (_, i) => -700 + i * 20), []);
  const lamps = useMemo(() => Array.from({ length: 14 }, (_, i) => -150 + i * 22), []);
  return (
    <group>
      {/* main road (4 lanes) */}
      <mesh geometry={boxGeo} material={asphalt} position={[0, 0.02, MAIN_ROAD_Z]} scale={[3000, 0.04, 22]} receiveShadow />
      {dashes.map((x) => (
        <group key={x}>
          <mesh geometry={boxGeo} material={white} position={[x, 0.06, MAIN_ROAD_Z - 5.5]} scale={[6, 0.02, 0.2]} />
          <mesh geometry={boxGeo} material={white} position={[x, 0.06, MAIN_ROAD_Z + 5.5]} scale={[6, 0.02, 0.2]} />
        </group>
      ))}
      <mesh geometry={boxGeo} material={mat("#d9d4c6")} position={[0, 0.12, MAIN_ROAD_Z]} scale={[3000, 0.2, 0.6]} />
      <mesh geometry={boxGeo} material={foot} position={[0, 0.1, MAIN_ROAD_Z - 13]} scale={[3000, 0.2, 4]} receiveShadow />
      {/* side road */}
      <mesh geometry={boxGeo} material={asphalt} position={[SIDE_ROAD_X, 0.025, -700 + MAIN_ROAD_Z - 11]} scale={[16, 0.04, 1400]} receiveShadow />
      <mesh geometry={boxGeo} material={foot} position={[SIDE_ROAD_X - 10, 0.1, -700 + MAIN_ROAD_Z - 15]} scale={[4, 0.2, 1400]} />
      {/* zebra crossings at the junction */}
      {Array.from({ length: 9 }).map((_, i) => (
        <mesh key={i} geometry={boxGeo} material={white} position={[SIDE_ROAD_X - 6 + i * 1.5, 0.06, MAIN_ROAD_Z - 8]} scale={[0.8, 0.02, 4]} />
      ))}
      {Array.from({ length: 10 }).map((_, i) => (
        <mesh key={`m${i}`} geometry={boxGeo} material={white} position={[GATE_X + 14 + i * 1.6, 0.06, MAIN_ROAD_Z]} scale={[0.9, 0.02, 20]} />
      ))}
      {/* street lamps */}
      {lamps.map((x) => (
        <group key={x} position={[x, 0, MAIN_ROAD_Z - 11.5]}>
          <mesh geometry={cylGeo} material={mat("#2b2c30")} position={[0, 4.5, 0]} scale={[0.18, 9, 0.18]} />
          <mesh geometry={boxGeo} material={mat("#2b2c30", { emissive: "#ffe2a8", ei: night ? 2 : 0 })} position={[0, 9, 1]} scale={[0.4, 0.15, 2]} />
        </group>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ entrance gate (as in the video) */

function EntranceGate({ night }: { night: boolean }) {
  const steel = mat("#2a2b2e", { metal: 0.5, rough: 0.5 });
  const green = mat("#5b8f3f", { rough: 1 });
  const wall = mat("#5a4636", { rough: 0.9 });
  const sign = useMemo(
    () =>
      textTexture(
        [
          { text: "HIGHSTREET CBD", size: 130, weight: 800 },
          { text: "Elevate Your Dreams", size: 70, weight: 600 },
        ],
        1400,
        360,
      ),
    [],
  );
  const z = PLOT.z1;
  return (
    <group position={[GATE_X, 0, z]}>
      {/* pergola frame */}
      {[-9, -3, 3, 9].map((x) =>
        [-5, 5].map((dz) => <mesh key={`${x}${dz}`} geometry={boxGeo} material={steel} position={[x, 3.5, dz]} scale={[0.35, 7, 0.35]} castShadow />),
      )}
      <mesh geometry={boxGeo} material={steel} position={[0, 7.1, 0]} scale={[20, 0.45, 11]} castShadow />
      {/* hanging green on the pergola */}
      {[-7.5, -2.5, 2.5, 7.5].map((x) => (
        <group key={x}>
          <mesh geometry={boxGeo} material={mat("#3a3330")} position={[x, 7.45, 0]} scale={[4.4, 0.25, 10.8]} />
          <mesh geometry={boxGeo} material={green} position={[x, 7.75, 0]} scale={[4, 0.4, 10.4]} />
          {[-1.6, -0.5, 0.6, 1.6].map((dx, k) => (
            <mesh key={k} geometry={boxGeo} material={mat(k % 2 ? "#4f7f36" : "#6a9a45", { rough: 1 })} position={[x + dx, 6.6 - (k % 2) * 0.3, 5.45]} scale={[0.7, 1.4 + (k % 2) * 0.6, 0.15]} />
          ))}
          {[-1.6, -0.5, 0.6, 1.6].map((dx, k) => (
            <mesh key={`b${k}`} geometry={boxGeo} material={mat(k % 2 ? "#6a9a45" : "#4f7f36", { rough: 1 })} position={[x + dx, 6.7, -5.45]} scale={[0.7, 1.2, 0.15]} />
          ))}
        </group>
      ))}
      {/* central security island + sign tower */}
      <mesh geometry={boxGeo} material={mat("#3a3632")} position={[0, 1.4, 0]} scale={[2.4, 2.8, 3]} castShadow />
      <mesh geometry={boxGeo} material={mat("#1f2226", { emissive: "#ffe9c2", ei: night ? 0.8 : 0.1 })} position={[0, 1.6, 1.52]} scale={[1.8, 1.2, 0.05]} />
      <mesh geometry={boxGeo} material={steel} position={[0, 4.6, 0]} scale={[2.6, 3.4, 1.2]} castShadow />
      <mesh geometry={boxGeo} material={green} position={[0, 0.4, 3.2]} scale={[2.8, 0.8, 2]} />
      {/* boom barriers */}
      <mesh geometry={boxGeo} material={mat("#e8e3da")} position={[-3.6, 1.1, 1.2]} scale={[5, 0.12, 0.12]} />
      <mesh geometry={boxGeo} material={mat("#e8e3da")} position={[3.6, 1.1, -1.2]} scale={[5, 0.12, 0.12]} />
      {/* sign above */}
      <group position={[0, 10.4, 0]}>
        <mesh geometry={boxGeo} material={mat("#3b3430")} scale={[12, 3.2, 0.6]} castShadow />
        <mesh position={[0, 0, 0.31]}>
          <planeGeometry args={[11, 2.8]} />
          <meshBasicMaterial map={sign} transparent toneMapped={false} />
        </mesh>
      </group>
      {/* boundary walls with grass top either side */}
      <mesh geometry={boxGeo} material={wall} position={[-12 - 30, 1.6, 0]} scale={[60, 3.2, 3]} castShadow />
      <mesh geometry={boxGeo} material={mat("#7aa64e", { rough: 1 })} position={[-12 - 30, 3.3, 0]} scale={[60, 0.2, 3]} />
      <mesh geometry={boxGeo} material={wall} position={[-12 - 30 - 59, 1.6, 0]} scale={[58, 3.2, 3]} castShadow />
      <mesh geometry={boxGeo} material={mat("#7aa64e", { rough: 1 })} position={[-12 - 30 - 59, 3.3, 0]} scale={[58, 0.2, 3]} />
      {/* planters at gate */}
      {[-11, 11].map((x) => (
        <mesh key={x} geometry={boxGeo} material={mat("#4a3a2f")} position={[x, 0.6, 4]} scale={[2.5, 1.2, 4]} />
      ))}
      {[-11, 11].map((x) => (
        <mesh key={`g${x}`} geometry={boxGeo} material={green} position={[x, 1.6, 4]} scale={[2.3, 1, 3.8]} />
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ amenities */

function Courtyard({ night }: { night: boolean }) {
  const white = mat("#f4f2ee");
  const water = mat("#3f9cc8", { rough: 0.05, metal: 0.2, emissive: "#1a6a96", ei: night ? 1 : 0.15 });
  return (
    <group>
      {/* podium paving */}
      <mesh geometry={boxGeo} material={mat("#6e6c6a", { rough: 0.85 })} position={[-42, 0.12, -27]} scale={[88, 0.06, 48]} receiveShadow />
      {/* pool */}
      <group position={[-30, 0, -20]}>
        <mesh geometry={boxGeo} material={mat("#7a5a40", { rough: 0.8 })} position={[0, 0.2, 0]} scale={[30, 0.2, 15]} receiveShadow />
        <mesh geometry={boxGeo} material={water} position={[0, 0.32, -1]} scale={[22, 0.06, 8]} />
        {/* waterfall wall */}
        <mesh geometry={boxGeo} material={mat("#2b2a2a")} position={[0, 1.6, -5.6]} scale={[12, 3, 0.8]} castShadow />
        <mesh geometry={boxGeo} material={mat("#d9eef7", { emissive: "#9fd4ee", ei: night ? 1.2 : 0.2 })} position={[0, 1.2, -5.15]} scale={[10, 2.2, 0.06]} />
        {[-9, -6, -3, 3, 6, 9].map((x) => (
          <mesh key={x} geometry={boxGeo} material={white} position={[x, 0.5, 5]} scale={[0.9, 0.3, 2]} />
        ))}
        {/* pergola over the deck */}
        {[-12, -4, 4, 12].map((x) => (
          <mesh key={`p${x}`} geometry={boxGeo} material={mat("#3a3330")} position={[x, 1.6, 6.8]} scale={[0.25, 3.2, 0.25]} />
        ))}
        <mesh geometry={boxGeo} material={mat("#3a3330")} position={[0, 3.25, 6.8]} scale={[24.5, 0.2, 1.6]} />
        <mesh geometry={boxGeo} material={mat("#5d8f45", { rough: 1 })} position={[0, 3.5, 6.8]} scale={[24, 0.4, 1.4]} />
      </group>
      {/* basketball */}
      <group position={[-30, 0, -45]}>
        <mesh geometry={boxGeo} material={mat("#b5533a")} position={[0, 0.16, 0]} scale={[28, 0.06, 16]} receiveShadow />
        <mesh geometry={boxGeo} material={mat("#3f8a7a", { rough: 0.7 })} position={[0, 0.2, 0]} scale={[26, 0.04, 14]} />
        <mesh geometry={boxGeo} material={white} position={[0, 0.23, 0]} scale={[0.15, 0.02, 14]} />
        <mesh position={[0, 0.23, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.7, 1.85, 32]} />
          <meshBasicMaterial color="#f4f2ee" />
        </mesh>
        {[-12.5, 12.5].map((x) => (
          <group key={x}>
            <mesh geometry={boxGeo} material={mat("#2a2b2e")} position={[x + Math.sign(x) * 0.6, 1.7, 0]} scale={[0.15, 3.4, 0.15]} />
            <mesh geometry={boxGeo} material={white} position={[x, 3.2, 0]} scale={[0.06, 1.1, 1.8]} />
          </group>
        ))}
        {/* fence */}
        <mesh geometry={boxGeo} material={mat("#2a2b2e")} position={[0, 2, -8.2]} scale={[28, 4, 0.05]} />
      </group>
      {/* football turf */}
      <group position={[-72, 0, -28]}>
        {Array.from({ length: 8 }).map((_, i) => (
          <mesh key={i} geometry={boxGeo} material={mat(i % 2 ? "#4f9a3f" : "#5aa748", { rough: 1 })} position={[0, 0.17, -14 + i * 4 + 2]} scale={[20, 0.06, 4]} receiveShadow />
        ))}
        {[-15.5, 15.5].map((z) => (
          <group key={z} position={[0, 0, z]}>
            <mesh geometry={boxGeo} material={white} position={[-2.5, 1, 0]} scale={[0.12, 2, 0.12]} />
            <mesh geometry={boxGeo} material={white} position={[2.5, 1, 0]} scale={[0.12, 2, 0.12]} />
            <mesh geometry={boxGeo} material={white} position={[0, 2, 0]} scale={[5.1, 0.12, 0.12]} />
          </group>
        ))}
      </group>
      {/* kids play */}
      <group position={[-5, 0, -28]}>
        <mesh geometry={boxGeo} material={mat("#d9c068", { rough: 0.9 })} position={[0, 0.17, 0]} scale={[14, 0.06, 12]} receiveShadow />
        <mesh geometry={boxGeo} material={mat("#e0b43a")} position={[3, 1.1, 2]} scale={[0.6, 2.2, 3.4]} rotation={[0.5, 0, 0]} />
        <mesh geometry={boxGeo} material={mat("#3b6fd4")} position={[3, 1.3, 0]} scale={[1.6, 2.6, 1.6]} />
        {[-4, -1.5].map((x) => (
          <mesh key={x} geometry={boxGeo} material={mat("#2a2b2e")} position={[x, 1.4, -3]} scale={[0.12, 2.8, 0.12]} />
        ))}
        <mesh geometry={boxGeo} material={mat("#d4483b")} position={[-2.75, 2.8, -3]} scale={[2.6, 0.12, 0.12]} />
        <mesh geometry={cylGeo} material={mat("#3fae5c")} position={[-3, 0.4, 3]} scale={[2.2, 0.25, 2.2]} />
      </group>
      {/* pergola walkway with creepers */}
      <group position={[-30, 0, -6]}>
        {Array.from({ length: 10 }).map((_, i) => (
          <mesh key={i} geometry={boxGeo} material={mat("#3a3330")} position={[-18 + i * 4, 1.8, 0]} scale={[0.25, 3.6, 3.2]} />
        ))}
        <mesh geometry={boxGeo} material={mat("#5d8f45", { rough: 1 })} position={[0, 3.7, 0]} scale={[38, 0.35, 3.4]} />
      </group>
    </group>
  );
}

function Clubhouse({ night }: { night: boolean }) {
  return (
    <group position={[40, 0, 15]}>
      <mesh geometry={boxGeo} material={mat("#3a3330")} position={[0, 1.4, 0]} scale={[22, 2.8, 12]} castShadow receiveShadow />
      <mesh geometry={boxGeo} material={mat("#30363d", { metal: 0.6, rough: 0.1, emissive: "#ffd9a8", ei: night ? 0.9 : 0.03 })} position={[0, 4.8, 0]} scale={[20, 4, 10]} castShadow />
      {Array.from({ length: 9 }).map((_, i) => (
        <mesh key={`mu${i}`} geometry={boxGeo} material={mat("#151517")} position={[-10 + i * 2.5, 4.8, 5.03]} scale={[0.12, 4, 0.08]} />
      ))}
      <mesh geometry={boxGeo} material={mat("#3a3330")} position={[0, 3.3, 5.6]} scale={[20, 1, 0.1]} />
      <mesh geometry={boxGeo} material={mat("#1b1b1d")} position={[0, 4.8, 0]} scale={[3, 4, 10.2]} />
      {/* cantilevered flat roof with timber soffit */}
      <mesh geometry={boxGeo} material={mat("#2e2b29")} position={[0, 7.1, 0]} scale={[28, 0.5, 16]} castShadow />
      <mesh geometry={boxGeo} material={mat("#9a6e4a")} position={[0, 6.83, 0]} scale={[27.6, 0.05, 15.6]} />
      {[-13, 13].map((x) => (
        <mesh key={x} geometry={boxGeo} material={mat("#2e2b29")} position={[x, 3.5, 7]} scale={[0.3, 7, 0.3]} />
      ))}
      {/* stairs either side */}
      {[-1, 1].map((s) =>
        Array.from({ length: 7 }).map((_, i) => (
          <mesh key={`${s}${i}`} geometry={boxGeo} material={mat("#4a3f37")} position={[s * (12 + i * 0.6), 0.2 + i * 0.4, 5]} scale={[0.6, 0.4 + i * 0.8, 3]} />
        )),
      )}
    </group>
  );
}

function Temple() {
  return (
    <group position={[55, 0, -10]}>
      <mesh geometry={boxGeo} material={mat("#3a3632")} position={[0, 0.4, 0]} scale={[9, 0.8, 9]} receiveShadow />
      <mesh geometry={boxGeo} material={mat("#2c2a28")} position={[0, 2.2, 0]} scale={[6.5, 2.8, 6.5]} castShadow />
      <mesh geometry={boxGeo} material={mat("#2c2a28")} position={[0, 3.75, 0]} scale={[8, 0.3, 8]} />
      <mesh geometry={boxGeo} material={mat("#8a5a35")} position={[0, 1.8, 3.27]} scale={[1.6, 2.2, 0.05]} />
      <mesh position={[0, 6.4, 0]} castShadow>
        <coneGeometry args={[2.2, 5, 8]} />
        <meshStandardMaterial color="#5c5853" roughness={0.9} />
      </mesh>
      <mesh geometry={cylGeo} material={mat("#c9a45c", { metal: 0.7, rough: 0.3 })} position={[0, 9.2, 0]} scale={[0.4, 0.8, 0.4]} />
    </group>
  );
}

function LawnCafe() {
  const tables = useMemo(() => {
    const out: [number, number][] = [];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) out.push([-7.5 + i * 5, -5 + j * 5]);
    return out;
  }, []);
  return (
    <group position={[40, 0, -32]}>
      <mesh geometry={boxGeo} material={mat("#6da84a", { rough: 1 })} position={[0, 0.16, 0]} scale={[24, 0.06, 18]} receiveShadow />
      {tables.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh geometry={cylGeo} material={mat("#2b2a29")} position={[0, 0.75, 0]} scale={[1.2, 0.06, 1.2]} />
          <mesh geometry={cylGeo} material={mat("#2b2a29")} position={[0, 0.38, 0]} scale={[0.1, 0.75, 0.1]} />
          {[0, 1, 2, 3].map((k) => (
            <mesh key={k} geometry={boxGeo} material={mat("#3a3836")} position={[Math.cos((k * Math.PI) / 2) * 1, 0.45, Math.sin((k * Math.PI) / 2) * 1]} scale={[0.5, 0.9, 0.5]} />
          ))}
        </group>
      ))}
      <mesh geometry={boxGeo} material={mat("#3a3330")} position={[0, 2.5, -9.5]} scale={[14, 5, 3]} castShadow />
    </group>
  );
}

/* ------------------------------------------------------------------ site */

export function Site({ night }: { night: boolean }) {
  const level = useExplorer((s) => s.level);
  const preset = useExplorer((s) => s.preset);
  const setPhoto = useExplorer((s) => s.setPhoto);
  const pave = mat("#55565a", { rough: 0.95 });
  const lightPave = mat("#8f8b85", { rough: 0.95 });

  return (
    <group>
      {/* land */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]} receiveShadow>
        <planeGeometry args={[6000, 6000]} />
        <meshStandardMaterial color="#8a9a62" roughness={1} />
      </mesh>
      {/* Rankala Lake */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-450, 0.05, -1250]} scale={[650, 380, 1]}>
        <circleGeometry args={[1, 64]} />
        <meshStandardMaterial color="#4b86a3" roughness={0.05} metalness={0.4} />
      </mesh>
      {level === "site" && preset === "aerial" && (
        <>
      <Html position={[-450, 30, -1250]} center zIndexRange={[5, 0]} style={{ pointerEvents: "none" }}>
        <div className="map-tag">Rankala Lake</div>
      </Html>
      <Html position={[-260, 3, MAIN_ROAD_Z]} center zIndexRange={[5, 0]} style={{ pointerEvents: "none" }}>
        <div className="map-tag">Main Road · Hockey Stadium Chowk</div>
      </Html>

        </>
      )}

      <Roads night={night} />

      {/* plot base: lush lawn */}
      <mesh geometry={boxGeo} material={mat("#6f9c44", { rough: 1 })} position={[(PLOT.x0 + PLOT.x1) / 2, 0.05, (PLOT.z0 + PLOT.z1) / 2]} scale={[PLOT.x1 - PLOT.x0, 0.1, PLOT.z1 - PLOT.z0]} receiveShadow />
      {/* commercial forecourt & parking to the road */}
      <mesh geometry={boxGeo} material={lightPave} position={[66, 0.1, 93]} scale={[96, 0.08, 18]} receiveShadow />
      {Array.from({ length: 22 }).map((_, i) => (
        <mesh key={i} geometry={boxGeo} material={mat("#f0eee6")} position={[22 + i * 4, 0.15, 95]} scale={[0.12, 0.02, 5]} />
      ))}
      {/* paved service court behind commercial */}
      <mesh geometry={boxGeo} material={pave} position={[64, 0.1, 42]} scale={[90, 0.08, 16]} receiveShadow />
      {/* internal roads (dark pavers like the video) */}
      <mesh geometry={boxGeo} material={pave} position={[GATE_X, 0.11, 70]} scale={[9, 0.08, 62]} receiveShadow />
      <mesh geometry={boxGeo} material={pave} position={[-50, 0.11, 41]} scale={[150, 0.08, 7]} receiveShadow />
      <mesh geometry={boxGeo} material={pave} position={[-119, 0.11, -28]} scale={[7, 0.08, 145]} receiveShadow />
      <mesh geometry={boxGeo} material={pave} position={[-46, 0.11, -98]} scale={[150, 0.08, 7]} receiveShadow />
      <mesh geometry={boxGeo} material={pave} position={[24, 0.11, -28]} scale={[7, 0.08, 145]} receiveShadow />
      {/* driveway planters */}
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={boxGeo} material={mat("#3a3330")} position={[GATE_X + s * 6.2, 0.5, 70]} scale={[1.4, 1, 56]} castShadow />
      ))}
      {/* tower plazas */}
      {TOWERS.filter((t) => t.use === "Residential").map((t) => {
        const { w, d } = plateSize(t);
        return <mesh key={t.id} geometry={boxGeo} material={mat("#6e6c6a")} position={[t.x, 0.12, t.z]} scale={[w + 10, 0.06, d + 12]} receiveShadow />;
      })}
      {/* compound wall (sides & back) */}
      {[
        [(PLOT.x0 + PLOT.x1) / 2, PLOT.z0, PLOT.x1 - PLOT.x0, 0.6],
        [PLOT.x0, (PLOT.z0 + PLOT.z1) / 2, 0.6, PLOT.z1 - PLOT.z0],
        [PLOT.x1, (PLOT.z0 + 30) / 2, 0.6, 30 - PLOT.z0],
      ].map(([x, z, w, d], i) => (
        <mesh key={i} geometry={boxGeo} material={mat("#5a4636")} position={[x, 1.4, z]} scale={[w, 2.8, d]} castShadow />
      ))}

      <EntranceGate night={night} />
      <Courtyard night={night} />
      <Clubhouse night={night} />
      <Temple />
      <LawnCafe />
      <Vegetation />
      <Surroundings night={night} />

      {level === "site" &&
        preset === "aerial" &&
        HOTSPOTS.map((a) => (
          <Html key={a.name} position={[a.p[0], 7, a.p[1]]} center zIndexRange={[8, 0]}>
            <button className="amenity-pin" onClick={() => setPhoto({ src: a.image, title: a.name })}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={a.image} alt="" />
              <span>{a.name}</span>
            </button>
          </Html>
        ))}
    </group>
  );
}
