"use client";
import { StaticBatch } from "./batch";
import { useMemo } from "react";
import { Html } from "@react-three/drei";
import { TOWERS, HOTSPOTS, plateSize } from "@/data/project";

import { boxGeo, cylGeo, sphGeo, mat, real } from "./materials";
import { Scans, type Placement } from "./interior/models";
import { useExplorer } from "./store";
import { World } from "./world/World";

import { PLOT, GATE_X } from "./world/layout";
import { ResidentialEntry, CommercialEntry, DRIVE } from "./Access";
import { Amenities } from "./Amenities";

/* ------------------------------------------------------------------ lawn café (east lawn) */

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
      // outer west edge and the tree median (never in the lanes)
      drive.push({ x: GATE_X - DRIVE.median / 2 - DRIVE.lane - 0.6, z, ry: Math.PI / 2 });
      if (z + 5.5 > DRIVE.medianFrom && z + 5.5 < DRIVE.medianTo) drive.push({ x: GATE_X, z: z + 5.5, ry: -Math.PI / 2 });
    }
    for (let x = -116; x < 20; x += 24) if (Math.abs(x - GATE_X) > 9) north.push({ x, z: 45.2, ry: Math.PI });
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


      {/* everything that never moves is merged into a few meshes per 100 m chunk */}
      <StaticBatch cell={100}>
      {/* plot base: lush lawn */}
      <mesh geometry={boxGeo} material={real("leafy_grass", 3, "#b4cc8e")} position={[(PLOT.x0 + PLOT.x1) / 2, 0.05, (PLOT.z0 + PLOT.z1) / 2]} scale={[PLOT.x1 - PLOT.x0, 0.1, PLOT.z1 - PLOT.z0]} receiveShadow />
      {/* commercial forecourt & parking to the road */}
      <mesh geometry={boxGeo} material={lightPave} position={[66, 0.1, 93]} scale={[96, 0.08, 18]} receiveShadow />
      {Array.from({ length: 22 }).map((_, i) => (
        <mesh key={i} geometry={boxGeo} material={mat("#f0eee6")} position={[22 + i * 4, 0.15, 95]} scale={[0.12, 0.02, 5]} />
      ))}
      {/* internal roads (dark pavers like the video) */}
      <mesh geometry={boxGeo} material={pave} position={[-50, 0.11, 41]} scale={[150, 0.08, 7]} receiveShadow />
      <mesh geometry={boxGeo} material={pave} position={[-119, 0.11, -28]} scale={[7, 0.08, 145]} receiveShadow />
      <mesh geometry={boxGeo} material={pave} position={[-46, 0.11, -98]} scale={[150, 0.08, 7]} receiveShadow />
      <mesh geometry={boxGeo} material={pave} position={[24, 0.11, -28]} scale={[7, 0.08, 145]} receiveShadow />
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

      <ResidentialEntry night={night} />
      <CommercialEntry night={night} />
      <Amenities night={night} />
      <LawnCafe />
      <CampusLamps night={night} />
      <World night={night} time={time} />
      </StaticBatch>

      {/* pins stay mounted and are only hidden: unmounting drei <Html> roots mid-render throws React errors */}
      {HOTSPOTS.map((a) => (
          <Html key={a.name} position={[a.p[0], 7, a.p[1]]} center zIndexRange={[8, 0]} style={{ display: level === "site" && preset === "aerial" ? "block" : "none" }}>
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
