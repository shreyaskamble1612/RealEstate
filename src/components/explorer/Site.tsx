"use client";
import { useMemo } from "react";
import { Html } from "@react-three/drei";
import { TOWERS, HOTSPOTS, plateSize } from "@/data/project";
import * as THREE from "three";
import { boxGeo, cylGeo, sphGeo, mat, real, realTri } from "./materials";
import { waterNormals } from "./world/maps";
import { Scans, type Placement } from "./interior/models";
import { useExplorer } from "./store";
import { textTexture } from "./textures";
import { World } from "./world/World";

import { PLOT, GATE_X } from "./world/layout";

/* ------------------------------------------------------------------ entrance gate (as in the video) */

function EntranceGate({ night }: { night: boolean }) {
  const steel = mat("#2a2b2e", { metal: 0.5, rough: 0.5 });
  const green = mat("#4d6b35", { rough: 1 });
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
      <mesh geometry={boxGeo} material={real("leafy_grass", 3, "#b4cc8e")} position={[-12 - 30, 3.3, 0]} scale={[60, 0.2, 3]} />
      <mesh geometry={boxGeo} material={wall} position={[-12 - 30 - 59, 1.6, 0]} scale={[58, 3.2, 3]} castShadow />
      <mesh geometry={boxGeo} material={real("leafy_grass", 3, "#b4cc8e")} position={[-12 - 30 - 59, 3.3, 0]} scale={[58, 0.2, 3]} />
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
  const water = useMemo(() => {
    const n = waterNormals().clone();
    n.wrapS = n.wrapT = THREE.RepeatWrapping;
    n.repeat.set(4, 2);
    n.needsUpdate = true;
    // clear pool water: sky reflections on a rippled surface over pale aqua tiles
    return new THREE.MeshPhysicalMaterial({ color: "#2a8fae", roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, normalMap: n, normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 0.75, emissive: "#1a6a96", emissiveIntensity: night ? 0.9 : 0.05 });
  }, [night]);
  return (
    <group>
      {/* podium paving */}
      <mesh geometry={boxGeo} material={real("herringbone_pavement", 2.5, "#d8d2c8")} position={[-42, 0.12, -27]} scale={[88, 0.06, 48]} receiveShadow />
      {/* pool */}
      <group position={[-30, 0, -20]}>
        <mesh geometry={boxGeo} material={real("wood_floor", 2, "#c8a888", { rough: 0.9 })} position={[0, 0.2, 0]} scale={[30, 0.2, 15]} receiveShadow />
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
        <mesh geometry={boxGeo} material={realTri("leafy_grass", 0.8, "#7d9a62", { normalScale: 2.5 })} position={[0, 3.5, 6.8]} scale={[24, 0.4, 1.4]} />
      </group>
      {/* basketball */}
      <group position={[-30, 0, -45]}>
        <mesh geometry={boxGeo} material={mat("#8e4a36", { rough: 0.75 })} position={[0, 0.16, 0]} scale={[28, 0.06, 16]} receiveShadow />
        <mesh geometry={boxGeo} material={mat("#3d6a5e", { rough: 0.7 })} position={[0, 0.2, 0]} scale={[26, 0.04, 14]} />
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
          <mesh key={i} geometry={boxGeo} material={real("leafy_grass", 2.5, i % 2 ? "#94b86a" : "#a9c87e")} position={[0, 0.17, -14 + i * 4 + 2]} scale={[20, 0.06, 4]} receiveShadow />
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
        <mesh geometry={boxGeo} material={realTri("leafy_grass", 0.8, "#7d9a62", { normalScale: 2.5 })} position={[0, 3.7, 0]} scale={[38, 0.35, 3.4]} />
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
    const out: Placement[] = [];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) out.push({ x: 40 - 7.5 + i * 5, z: -32 - 5 + j * 5, ry: ((i + j) % 2) * 0.6 });
    return out;
  }, []);
  const proceduralTables = (
    <group>
      {tables.map((t, i) => (
        <group key={i} position={[t.x, 0, t.z]}>
          <mesh geometry={cylGeo} material={mat("#2b2a29")} position={[0, 0.75, 0]} scale={[1.2, 0.06, 1.2]} />
          <mesh geometry={cylGeo} material={mat("#2b2a29")} position={[0, 0.38, 0]} scale={[0.1, 0.75, 0.1]} />
        </group>
      ))}
    </group>
  );
  return (
    <group>
      <mesh geometry={boxGeo} material={real("leafy_grass", 3, "#b4cc8e")} position={[40, 0.16, -32]} scale={[24, 0.06, 18]} receiveShadow />
      {/* scanned outdoor table-and-chair sets */}
      <Scans id="outdoor_table_chair_set_01" height={0.9} maxDist={120} items={tables.map((t) => ({ ...t, y: 0.19 }))} fallback={proceduralTables} />
      <mesh geometry={boxGeo} material={mat("#3a3330")} position={[40, 2.5, -41.5]} scale={[14, 5, 3]} castShadow />
    </group>
  );
}

/** classic scanned lamp posts along the entrance driveway and the internal campus loop */
function CampusLamps({ night }: { night: boolean }) {
  // split into stretches so each one is only drawn when the camera is near it
  const stretches = useMemo(() => {
    const drive: Placement[] = [], north: Placement[] = [], west: Placement[] = [], east: Placement[] = [], south: Placement[] = [];
    for (let z = 50; z < 96; z += 11) {
      drive.push({ x: GATE_X - 4.9, z, ry: Math.PI / 2 });
      drive.push({ x: GATE_X + 4.9, z: z + 5.5, ry: -Math.PI / 2 });
    }
    for (let x = -116; x < 20; x += 24) if (Math.abs(x - GATE_X) > 6) north.push({ x, z: 45.2, ry: Math.PI });
    for (let z = -90; z < 40; z += 24) {
      west.push({ x: -123.2, z, ry: Math.PI / 2 });
      east.push({ x: 27.8, z, ry: -Math.PI / 2 });
    }
    for (let x = -108; x < 20; x += 24) south.push({ x, z: -101.8, ry: 0 });
    return [drive, north, west, east, south];
  }, []);
  return (
    <group>
      {stretches.map((items, i) => (
        <Scans key={i} id="street_lamp_01" height={3.9} items={items} maxDist={150} />
      ))}
      {/* warm glow at the lamp heads after dark (cheap spheres, always drawn) */}
      {night &&
        stretches.flat().map((p, i) => (
          <mesh key={i} geometry={sphGeo} material={mat("#ffd9a0", { emissive: "#ffcc80", ei: 3 })} position={[p.x, 3.55, p.z]} scale={[0.32, 0.32, 0.32]} />
        ))}
    </group>
  );
}

/* ------------------------------------------------------------------ site */

export function Site({ night, time }: { night: boolean; time: "day" | "sunset" | "night" }) {
  const level = useExplorer((s) => s.level);
  const preset = useExplorer((s) => s.preset);
  const setPhoto = useExplorer((s) => s.setPhoto);
  const pave = real("herringbone_pavement", 2.5, "#8f8a84");
  const lightPave = real("herringbone_pavement", 2.5, "#efe9e0");

  return (
    <group>


      {/* plot base: lush lawn */}
      <mesh geometry={boxGeo} material={real("leafy_grass", 3, "#b4cc8e")} position={[(PLOT.x0 + PLOT.x1) / 2, 0.05, (PLOT.z0 + PLOT.z1) / 2]} scale={[PLOT.x1 - PLOT.x0, 0.1, PLOT.z1 - PLOT.z0]} receiveShadow />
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
        return <mesh key={t.id} geometry={boxGeo} material={real("herringbone_pavement", 2.5, "#d6cfc4")} position={[t.x, 0.12, t.z]} scale={[w + 10, 0.06, d + 12]} receiveShadow />;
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
      <CampusLamps night={night} />
      <World night={night} time={time} />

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
