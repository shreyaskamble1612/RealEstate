"use client";
/**
 * Site access, traced from the A Tower ground-floor plan (amgoc.in):
 *  - Residential entry & exit at the west end of the commercial frontage on the 18 m road (model main road, +z):
 *    security cabin in the middle, IN lane (left) / OUT lane (right), tree-median driveway, basement ramp.
 *  - Commercial entry & exit on the 30 m ring road (model side road, +x), behind the commercial block:
 *    23 ft service driveway, loading/unloading platforms, puzzle parking, commercial basement ramp, STP.
 * The driveway look (dark interlocking pavers, ramp into the basement under a stone water-feature wall,
 * raised hedge planters) follows the driveway render in the brochure (CBD-Dual-Page-web.pdf, p14).
 */
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { boxGeo, mat, real } from "./materials";
import { textTexture } from "./textures";
import { vehicleGeo, V_COLORS } from "./world/World";
import { PLOT, GATE_X } from "./world/layout";

/* ------------------------------------------------------------------ shared layout numbers */

/** residential driveway: two lanes either side of a tree median, running from the gate (z = PLOT.z1) to the campus road */
export const DRIVE = { median: 2.4, lane: 5.6, z0: 41, z1: PLOT.z1, medianFrom: 46, medianTo: 79 };
const HALF = DRIVE.median / 2 + DRIVE.lane; // 6.8 m from the centre line to the driveway edge
/** residential basement ramp, between the OUT lane and the commercial block */
export const RES_RAMP = { x: GATE_X + HALF + 2.7, z: 82, w: 4.4, len: 22 };
/** commercial service court behind the commercial block (z 34..50) */
export const SERVICE = { x0: 19, x1: PLOT.x1, z0: 34, z1: 50 };
export const COM_GATE_Z = 44;

/* ------------------------------------------------------------------ helpers */

function useSign(lines: { text: string; size: number; weight?: number; color?: string }[], w: number, h: number) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => textTexture(lines, w, h), [JSON.stringify(lines), w, h]);
}

/** a hedge planter: dark box with a clipped green top */
function Planter({ x, z, w, d, h = 0.9, ry = 0 }: { x: number; z: number; w: number; d: number; h?: number; ry?: number }) {
  return (
    <group position={[x, 0, z]} rotation={[0, ry, 0]}>
      <mesh geometry={boxGeo} material={mat("#3a3330", { rough: 0.85 })} position={[0, h / 2, 0]} scale={[w, h, d]} castShadow receiveShadow />
      <mesh geometry={boxGeo} material={mat("#4f7a34", { rough: 1 })} position={[0, h + 0.3, 0]} scale={[w - 0.25, 0.6, d - 0.25]} castShadow />
      <mesh geometry={boxGeo} material={mat("#5f8c3c", { rough: 1 })} position={[0, h + 0.62, 0]} scale={[w - 0.55, 0.14, d - 0.55]} />
    </group>
  );
}

/** parked cars as one instanced mesh (same low-poly cars as the street traffic) */
function Cars({ items }: { items: { x: number; y?: number; z: number; ry: number }[] }) {
  const geo = useMemo(() => vehicleGeo("car"), []);
  const material = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.4 }), []);
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new THREE.Object3D();
    const c = new THREE.Color();
    const cols = V_COLORS.car;
    items.forEach((p, i) => {
      o.position.set(p.x, p.y ?? 0, p.z);
      o.rotation.set(0, p.ry, 0);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, c.set(cols[(i * 7 + 3) % cols.length]));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [items]);
  return <instancedMesh ref={ref} args={[geo, material, items.length]} castShadow />;
}

/* ------------------------------------------------------------------ basement ramp cut into the ground */

/**
 * A ramp that dives under the ground into a basement portal.
 * The ground is one solid surface, so the cut is faked with draw order: the ramp's interior is drawn first,
 * then an invisible "lid" over the opening writes depth only, so the lawn / pavers drawn afterwards fail the
 * depth test there and the interior shows through.
 * Local frame: the ramp starts at ground level at z = 0 and descends towards -z, `len` metres long.
 */
export function BasementRamp({ x, z, ry = 0, w, len, depth = 3.3, night, waterWall = true }: { x: number; z: number; ry?: number; w: number; len: number; depth?: number; night: boolean; waterWall?: boolean }) {
  const lid = useMemo(() => new THREE.MeshBasicMaterial({ colorWrite: false }), []);
  const concrete = real("concrete_floor", 3, "#b4b2ae");
  const wall = mat("#4a4440", { rough: 0.9 });
  const slope = Math.atan2(depth, len);
  const hyp = Math.hypot(depth, len);
  const RO = -3; // interior first
  const portalH = 2.7;
  return (
    <group position={[x, 0, z]} rotation={[0, ry, 0]}>
      {/* sloped floor with anti-skid grooves */}
      <mesh renderOrder={RO} geometry={boxGeo} material={concrete} position={[0, -depth / 2 - 0.15, -len / 2]} rotation={[-slope, 0, 0]} scale={[w, 0.3, hyp]} receiveShadow />
      {Array.from({ length: Math.floor(len / 1.2) }).map((_, i) => {
        const t = (i + 0.5) / Math.floor(len / 1.2);
        return <mesh key={i} renderOrder={RO} geometry={boxGeo} material={mat("#6e6b67")} position={[0, -depth * t + 0.02, -len * t]} rotation={[-slope, 0, 0]} scale={[w - 0.4, 0.04, 0.12]} />;
      })}
      {/* side walls (below ground) + parapets (above ground) */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh renderOrder={RO} geometry={boxGeo} material={wall} position={[s * (w / 2 + 0.15), (-depth + 0.45) / 2, -len / 2 - 1]} scale={[0.3, depth + 0.45, len + 2]} castShadow receiveShadow />
          <mesh geometry={boxGeo} material={mat("#2f2b29", { metal: 0.3, rough: 0.5 })} position={[s * (w / 2 + 0.15), 1.05, -len / 2]} scale={[0.08, 0.08, len]} />
          {Array.from({ length: Math.floor(len / 2) + 1 }).map((_, i) => (
            <mesh key={i} geometry={boxGeo} material={mat("#2f2b29", { metal: 0.3, rough: 0.5 })} position={[s * (w / 2 + 0.15), 0.75, -i * 2]} scale={[0.06, 0.6, 0.06]} />
          ))}
        </group>
      ))}
      {/* yellow-black kerb paint along the walls */}
      {[-1, 1].map((s) => (
        <mesh key={`k${s}`} renderOrder={RO} geometry={boxGeo} material={mat("#d8b22a", { rough: 0.6 })} position={[s * (w / 2 - 0.08), -depth / 2 + 0.12, -len / 2]} rotation={[-slope, 0, 0]} scale={[0.16, 0.25, hyp]} />
      ))}
      {/* basement mouth: flat floor + black void beyond a lintel */}
      <mesh renderOrder={RO} geometry={boxGeo} material={concrete} position={[0, -depth - 0.15, -len - 3]} scale={[w + 0.6, 0.3, 6]} />
      <mesh renderOrder={RO} geometry={boxGeo} material={mat("#0b0b0c", { rough: 1 })} position={[0, -depth + portalH / 2, -len - 3.4]} scale={[w + 0.6, portalH, 5]} />
      <mesh renderOrder={RO} geometry={boxGeo} material={mat("#3b3633")} position={[0, (-depth + portalH + 0.2) / 2, -len - 0.6]} scale={[w + 0.9, depth - portalH + 0.2, 1.2]} />
      {/* height-limit sign on the lintel */}
      <mesh renderOrder={RO} geometry={boxGeo} material={mat("#d8b22a", { rough: 0.6 })} position={[0, -depth + portalH + 0.25, -len + 0.01]} scale={[w * 0.6, 0.3, 0.05]} />
      {/* soffit lights inside the mouth */}
      {[-1, 1].map((s) => (
        <mesh key={`l${s}`} renderOrder={RO} geometry={boxGeo} material={mat("#fff4dc", { emissive: "#ffe8b8", ei: night ? 2.5 : 1.2 })} position={[s * w * 0.25, -depth + portalH - 0.05, -len - 1.6]} scale={[0.9, 0.05, 0.25]} />
      ))}
      {/* depth-only lid over the opening (after the interior, before the ground) */}
      <mesh renderOrder={-2} material={lid} position={[0, 0.22, -len / 2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[w, len]} />
      </mesh>
      {/* podium over the basement mouth with a stone water-feature wall facing the ramp (brochure p14) */}
      {waterWall && (
        <group position={[0, 0, -len - 1.6]}>
          <mesh geometry={boxGeo} material={real("white_sandstone_blocks_02", 1.4, "#6a625a")} position={[0, 1.4, 0]} scale={[w + 1.2, 2.8, 2.2]} castShadow receiveShadow />
          <mesh geometry={boxGeo} material={mat("#5d7c88", { rough: 0.04, metal: 0.2, emissive: "#7fb6cc", ei: night ? 0.7 : 0.02 })} position={[0, 1.45, 1.12]} scale={[w - 0.2, 2.2, 0.04]} />
          <mesh geometry={boxGeo} material={mat("#2a2624")} position={[0, 0.25, 1.5]} scale={[w + 0.6, 0.5, 0.8]} />
          <mesh geometry={boxGeo} material={mat("#7fb0c4", { rough: 0.05, emissive: "#6aa2b8", ei: night ? 0.6 : 0.05 })} position={[0, 0.48, 1.5]} scale={[w + 0.4, 0.04, 0.6]} />
          <Planter x={0} z={0} w={w + 1.2} d={2.2} h={2.85} />
        </group>
      )}
    </group>
  );
}

/* ------------------------------------------------------------------ residential entry & driveway */

export function ResidentialEntry({ night }: { night: boolean }) {
  const steel = mat("#2a2b2e", { metal: 0.5, rough: 0.5 });
  const green = mat("#4d6b35", { rough: 1 });
  const wall = mat("#5a4636", { rough: 0.9 });
  // dark interlocking pavers of the brochure driveway
  const pavers = real("herringbone_pavement", 1.4, "#9aa3aa");
  const sign = useSign([{ text: "HIGHSTREET CBD", size: 130, weight: 800 }, { text: "Elevate Your Dreams", size: 70, weight: 600 }], 1400, 360);
  const lanes = useSign([{ text: "IN  ←          → OUT", size: 120, weight: 800, color: "#f4f2ee" }], 1400, 220);
  const zg = PLOT.z1;
  const len = DRIVE.z1 - DRIVE.z0;
  const mlen = DRIVE.medianTo - DRIVE.medianFrom;
  const pillarsX = [-HALF - 0.6, -DRIVE.median / 2 - 0.2, DRIVE.median / 2 + 0.2, HALF + 0.6];
  return (
    <group>
      {/* ---------- driveway: two lanes + kerbs, dark pavers */}
      <mesh geometry={boxGeo} material={pavers} position={[GATE_X, 0.11, (DRIVE.z0 + DRIVE.z1) / 2 + 4]} scale={[HALF * 2, 0.08, len + 8]} receiveShadow />
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={boxGeo} material={mat("#d9d4ca")} position={[GATE_X + s * (HALF + 0.12), 0.2, (DRIVE.z0 + DRIVE.z1) / 2]} scale={[0.24, 0.22, len]} />
      ))}
      {/* lane arrows painted at the mouth */}
      <mesh position={[GATE_X, 0.16, zg - 3]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[HALF * 2 - 1, 1.6]} />
        <meshBasicMaterial map={lanes} transparent toneMapped={false} opacity={0.85} />
      </mesh>
      {/* tree median (trees themselves are placed in world/layout.ts) */}
      <mesh geometry={boxGeo} material={mat("#d9d4ca")} position={[GATE_X, 0.25, (DRIVE.medianFrom + DRIVE.medianTo) / 2]} scale={[DRIVE.median, 0.3, mlen]} castShadow receiveShadow />
      <mesh geometry={boxGeo} material={real("leafy_grass", 2, "#7fa058")} position={[GATE_X, 0.41, (DRIVE.medianFrom + DRIVE.medianTo) / 2]} scale={[DRIVE.median - 0.3, 0.04, mlen - 0.3]} />
      {/* raised retaining planters along the outer edges, like the walkthrough & brochure */}
      <Planter x={GATE_X - HALF - 1.2} z={(DRIVE.z0 + 4 + zg - 7) / 2} w={1.8} d={zg - 7 - DRIVE.z0 - 4} h={1.1} />
      <Planter x={GATE_X + HALF + 0.6} z={(DRIVE.z0 + 4 + RES_RAMP.z - RES_RAMP.len - 4) / 2} w={0.9} d={RES_RAMP.z - RES_RAMP.len - 4 - DRIVE.z0 - 4} h={0.8} />

      {/* ---------- basement ramp beside the OUT lane, diving under the water-feature podium */}
      <BasementRamp x={RES_RAMP.x} z={RES_RAMP.z} w={RES_RAMP.w} len={RES_RAMP.len} night={night} />
      <mesh geometry={boxGeo} material={pavers} position={[RES_RAMP.x, 0.11, RES_RAMP.z + 4]} scale={[RES_RAMP.w + 0.6, 0.08, 8]} receiveShadow />

      {/* ---------- gate: green pergola over IN / OUT lanes with the security cabin in the middle */}
      <group position={[GATE_X, 0, zg]}>
        {pillarsX.map((x) => [-5, 5].map((dz) => <mesh key={`${x}${dz}`} geometry={boxGeo} material={steel} position={[x, 3.5, dz]} scale={[0.35, 7, 0.35]} castShadow />))}
        <mesh geometry={boxGeo} material={steel} position={[0, 7.1, 0]} scale={[HALF * 2 + 2.4, 0.45, 11]} castShadow />
        {[-1, 1].map((s) => (
          <group key={s} position={[s * (DRIVE.median / 2 + DRIVE.lane / 2), 0, 0]}>
            <mesh geometry={boxGeo} material={mat("#3a3330")} position={[0, 7.45, 0]} scale={[DRIVE.lane + 1, 0.25, 10.8]} />
            <mesh geometry={boxGeo} material={green} position={[0, 7.75, 0]} scale={[DRIVE.lane + 0.6, 0.4, 10.4]} />
            {[-2.2, -1, 0.2, 1.4, 2.5].map((dx, k) => (
              <mesh key={k} geometry={boxGeo} material={mat(k % 2 ? "#4f7f36" : "#6a9a45", { rough: 1 })} position={[dx, 6.6 - (k % 2) * 0.3, 5.45]} scale={[0.7, 1.4 + (k % 2) * 0.6, 0.15]} />
            ))}
            {[-2.2, -1, 0.2, 1.4, 2.5].map((dx, k) => (
              <mesh key={`b${k}`} geometry={boxGeo} material={mat(k % 2 ? "#6a9a45" : "#4f7f36", { rough: 1 })} position={[dx, 6.7, -5.45]} scale={[0.7, 1.2, 0.15]} />
            ))}
          </group>
        ))}
        {/* security cabin on the central island */}
        <mesh geometry={boxGeo} material={mat("#d9d4ca")} position={[0, 0.15, 0]} scale={[DRIVE.median, 0.3, 11]} />
        <mesh geometry={boxGeo} material={mat("#3a3632")} position={[0, 1.55, -1]} scale={[DRIVE.median - 0.3, 2.8, 3.2]} castShadow />
        <mesh geometry={boxGeo} material={mat("#1f2226", { emissive: "#ffe9c2", ei: night ? 0.8 : 0.1 })} position={[0, 1.8, 0.62]} scale={[1.7, 1.1, 0.05]} />
        <mesh geometry={boxGeo} material={mat("#2e2b29")} position={[0, 3.05, -1]} scale={[DRIVE.median + 0.2, 0.2, 3.8]} />
        <mesh geometry={boxGeo} material={steel} position={[0, 4.9, -1]} scale={[DRIVE.median - 0.2, 3.4, 1.2]} castShadow />
        <mesh geometry={boxGeo} material={green} position={[0, 0.6, 3]} scale={[DRIVE.median - 0.3, 0.6, 3]} />
        {/* boom barriers across each lane */}
        {[-1, 1].map((s) => (
          <group key={s}>
            <mesh geometry={boxGeo} material={mat("#2a2b2e")} position={[s * (DRIVE.median / 2 + 0.25), 0.55, s * 1.6]} scale={[0.35, 1.1, 0.35]} />
            <mesh geometry={boxGeo} material={mat("#e8e3da")} position={[s * (DRIVE.median / 2 + DRIVE.lane / 2 + 0.2), 1.1, s * 1.6]} scale={[DRIVE.lane - 0.2, 0.12, 0.12]} />
            {[0, 1, 2].map((k) => (
              <mesh key={k} geometry={boxGeo} material={mat("#c8312b")} position={[s * (DRIVE.median / 2 + 1.4 + k * 1.6), 1.1, s * 1.6]} scale={[0.5, 0.13, 0.13]} />
            ))}
          </group>
        ))}
        {/* sign above */}
        <group position={[0, 10.4, 0]}>
          <mesh geometry={boxGeo} material={mat("#3b3430")} scale={[12, 3.2, 0.6]} castShadow />
          <mesh position={[0, 0, 0.31]}>
            <planeGeometry args={[11, 2.8]} />
            <meshBasicMaterial map={sign} transparent toneMapped={false} />
          </mesh>
        </group>
        {/* "RESIDENTIAL ENTRY & EXIT" board on the cabin */}
        <ResidentialBoard />
        {/* boundary walls with grass top to the west */}
        <mesh geometry={boxGeo} material={wall} position={[-HALF - 2 - 30, 1.6, 0]} scale={[60, 3.2, 3]} castShadow />
        <mesh geometry={boxGeo} material={real("leafy_grass", 3, "#b4cc8e")} position={[-HALF - 2 - 30, 3.3, 0]} scale={[60, 0.2, 3]} />
        <mesh geometry={boxGeo} material={wall} position={[-HALF - 2 - 60 - 33.6, 1.6, 0]} scale={[67.2, 3.2, 3]} castShadow />
        <mesh geometry={boxGeo} material={real("leafy_grass", 3, "#b4cc8e")} position={[-HALF - 2 - 60 - 33.6, 3.3, 0]} scale={[67.2, 0.2, 3]} />
        {/* planters flanking the mouth */}
        <Planter x={-HALF - 2.2} z={4} w={2.4} d={4} h={1.2} />
        <Planter x={HALF + 2.6} z={4} w={2.4} d={4} h={1.2} />
      </group>
    </group>
  );
}

function ResidentialBoard() {
  const t = useSign([{ text: "RESIDENTIAL", size: 90, weight: 800 }, { text: "ENTRY & EXIT", size: 70, weight: 700 }], 700, 260);
  return (
    <mesh position={[0, 2.55, 0.66]}>
      <planeGeometry args={[2, 0.75]} />
      <meshBasicMaterial map={t} transparent toneMapped={false} />
    </mesh>
  );
}

/* ------------------------------------------------------------------ commercial entry & service court */

export function CommercialEntry({ night }: { night: boolean }) {
  const steel = mat("#2a2b2e", { metal: 0.5, rough: 0.5 });
  const pave = real("herringbone_pavement", 1.6, "#a0a6aa");
  const signTex = useSign(
    [
      { text: "HIGHSTREET CBD", size: 110, weight: 800 },
      { text: "COMMERCIAL ENTRY & EXIT", size: 70, weight: 700, color: "#d9b46a" },
    ],
    1400,
    300,
  );
  const stp = useSign([{ text: "STP", size: 150, weight: 800 }], 400, 200);
  const dock = useSign([{ text: "LOADING / UNLOADING", size: 80, weight: 800 }], 1000, 140);
  const gx = PLOT.x1;
  const gz = COM_GATE_Z;
  const gw = 9; // gate opening (23 ft driveway + margins)

  // puzzle parking: two-level steel racks along the back of the service court (plan: puzzle small-car covered parking)
  const RACK = { x0: 62, z: 29.6, bays: 11, bay: 2.7 };
  const cars = useMemo(() => {
    const out: { x: number; y: number; z: number; ry: number }[] = [];
    for (let i = 0; i < RACK.bays; i++) {
      const x = RACK.x0 + (i + 0.5) * RACK.bay;
      if (i !== 4) out.push({ x, y: 0.12, z: RACK.z, ry: Math.PI / 2 }); // one empty slot at ground level for shuffling
      if (i % 3 !== 1) out.push({ x, y: 2.2, z: RACK.z, ry: Math.PI / 2 });
    }
    // open parking (plan: 3 open slots + bays for 24/25) and loading vans
    out.push({ x: 96, y: 0.12, z: 38, ry: 0 }, { x: 101, y: 0.12, z: 38, ry: 0 });
    return out;
  }, [RACK.x0, RACK.bays, RACK.bay, RACK.z]);

  return (
    <group>
      {/* ---------- service court: 23 ft driveway behind the commercial block, linked to the ring road */}
      <mesh geometry={boxGeo} material={pave} position={[(SERVICE.x0 + SERVICE.x1) / 2, 0.1, (SERVICE.z0 + SERVICE.z1) / 2]} scale={[SERVICE.x1 - SERVICE.x0, 0.08, SERVICE.z1 - SERVICE.z0]} receiveShadow />
      <mesh geometry={boxGeo} material={pave} position={[(SERVICE.x1 + 120) / 2, 0.09, gz]} scale={[120 - SERVICE.x1 + 0.5, 0.08, gw + 2]} receiveShadow />
      {/* yellow lane edge + centre dashes */}
      {Array.from({ length: 16 }).map((_, i) => (
        <mesh key={i} geometry={boxGeo} material={mat("#e6c34a", { rough: 0.6 })} position={[SERVICE.x0 + 6 + i * 5.5, 0.15, 44.5]} scale={[2.5, 0.02, 0.14]} />
      ))}
      {/* open parking bays (plan: open parking) */}
      {[0, 1, 2].map((i) => (
        <mesh key={`ob${i}`} geometry={boxGeo} material={mat("#f0eee6")} position={[93.5 + i * 5, 0.15, 38]} scale={[0.12, 0.02, 5]} />
      ))}

      {/* ---------- commercial basement ramp (plan: ramp from the 25 ft driveway), heading west */}
      <BasementRamp x={64} z={36.6} ry={Math.PI / 2} w={4.2} len={20} night={night} waterWall={false} />

      {/* ---------- loading / unloading platforms against the back of the commercial block */}
      {[28, 40].map((x) => (
        <group key={x} position={[x, 0, 47.6]}>
          <mesh geometry={boxGeo} material={real("concrete_floor", 3, "#a7a39c")} position={[0, 0.55, 0]} scale={[10, 1.1, 2.8]} castShadow receiveShadow />
          <mesh geometry={boxGeo} material={mat("#1b1b1c")} position={[0, 0.55, -1.42]} scale={[9.6, 0.9, 0.05]} />
          {[-3.5, 0, 3.5].map((dx) => (
            <mesh key={dx} geometry={boxGeo} material={mat("#1c1c1d", { rough: 0.9 })} position={[dx, 0.6, -1.45]} scale={[0.5, 0.5, 0.2]} />
          ))}
          {/* canopy */}
          <mesh geometry={boxGeo} material={mat("#2e2b29")} position={[0, 4.6, -0.4]} scale={[10.6, 0.25, 4]} castShadow />
          <mesh geometry={boxGeo} material={mat("#9a6e4a")} position={[0, 4.46, -0.4]} scale={[10.4, 0.04, 3.8]} />
          {/* roller shutters */}
          {[-2.5, 2.5].map((dx) => (
            <mesh key={`s${dx}`} geometry={boxGeo} material={mat("#8a8d91", { metal: 0.6, rough: 0.4 })} position={[dx, 2.6, 1.35]} scale={[4, 3, 0.08]} />
          ))}
          <mesh position={[0, 4.15, -2.42]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[6, 0.8]} />
            <meshBasicMaterial map={dock} transparent toneMapped={false} />
          </mesh>
        </group>
      ))}

      {/* ---------- puzzle parking racks */}
      <group>
        <mesh geometry={boxGeo} material={real("concrete_floor", 3, "#9a968f")} position={[RACK.x0 + (RACK.bays * RACK.bay) / 2, 0.1, RACK.z]} scale={[RACK.bays * RACK.bay + 1, 0.1, 6]} receiveShadow />
        {Array.from({ length: RACK.bays + 1 }).map((_, i) =>
          [-2.7, 2.7].map((dz) => <mesh key={`${i}${dz}`} geometry={boxGeo} material={mat("#c9a227", { metal: 0.4, rough: 0.5 })} position={[RACK.x0 + i * RACK.bay, 2.4, RACK.z + dz]} scale={[0.22, 4.8, 0.22]} castShadow />),
        )}
        {/* upper pallets */}
        {Array.from({ length: RACK.bays }).map((_, i) => (
          <mesh key={`p${i}`} geometry={boxGeo} material={mat("#7d8084", { metal: 0.6, rough: 0.45 })} position={[RACK.x0 + (i + 0.5) * RACK.bay, 2.1, RACK.z]} scale={[RACK.bay - 0.2, 0.12, 5.2]} castShadow receiveShadow />
        ))}
        {/* roof (plan: covered puzzle parking) */}
        <mesh geometry={boxGeo} material={mat("#3c3a38", { metal: 0.4, rough: 0.6 })} position={[RACK.x0 + (RACK.bays * RACK.bay) / 2, 4.9, RACK.z]} scale={[RACK.bays * RACK.bay + 0.6, 0.15, 6.2]} castShadow />
        {[-2.7, 2.7].map((dz) => (
          <mesh key={dz} geometry={boxGeo} material={mat("#c9a227", { metal: 0.4, rough: 0.5 })} position={[RACK.x0 + (RACK.bays * RACK.bay) / 2, 4.7, RACK.z + dz]} scale={[RACK.bays * RACK.bay, 0.3, 0.2]} />
        ))}
      </group>
      <Cars items={cars} />

      {/* ---------- STP enclosure near the gate (plan: STP position) */}
      <group position={[100, 0, 29]}>
        <mesh geometry={boxGeo} material={mat("#6d6660", { rough: 0.9 })} position={[0, 1.3, 0]} scale={[14, 2.6, 7]} castShadow receiveShadow />
        <mesh geometry={boxGeo} material={mat("#4f7a34", { rough: 1 })} position={[0, 2.75, 0]} scale={[13.6, 0.3, 6.6]} />
        <mesh position={[0, 1.6, 3.52]}>
          <planeGeometry args={[2.4, 1.2]} />
          <meshBasicMaterial map={stp} transparent toneMapped={false} />
        </mesh>
      </group>

      {/* ---------- gate on the ring road */}
      <group position={[gx, 0, gz]}>
        {[-1, 1].map((s) => (
          <group key={s} position={[0, 0, s * (gw / 2 + 0.8)]}>
            <mesh geometry={boxGeo} material={real("white_sandstone_blocks_02", 1.4, "#5c554e")} position={[0, 2.6, 0]} scale={[1.6, 5.2, 1.6]} castShadow />
            <mesh geometry={boxGeo} material={mat("#fff2d6", { emissive: "#ffd9a0", ei: night ? 2.2 : 0.2 })} position={[0.82, 4.6, 0]} scale={[0.05, 0.25, 1.1]} />
          </group>
        ))}
        {/* sign beam */}
        <mesh geometry={boxGeo} material={steel} position={[0, 6, 0]} scale={[1, 1.6, gw + 3.2]} castShadow />
        <mesh position={[0.51, 6, 0]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[gw + 2.6, 1.4]} />
          <meshBasicMaterial map={signTex} transparent toneMapped={false} />
        </mesh>
        {/* sliding gate (open) and boom barrier */}
        <mesh geometry={boxGeo} material={mat("#2a2b2e", { metal: 0.6, rough: 0.4 })} position={[-0.6, 1, gw / 2 + 4.5]} scale={[0.12, 2, 7]} />
        {Array.from({ length: 14 }).map((_, i) => (
          <mesh key={i} geometry={boxGeo} material={mat("#2a2b2e", { metal: 0.6, rough: 0.4 })} position={[-0.6, 1, gw / 2 + 1.3 + i * 0.5]} scale={[0.06, 1.9, 0.06]} />
        ))}
        <mesh geometry={boxGeo} material={mat("#2a2b2e")} position={[-2.5, 0.55, -gw / 2 + 0.3]} scale={[0.4, 1.1, 0.4]} />
        <mesh geometry={boxGeo} material={mat("#e8e3da")} position={[-2.5, 1.1, -0.2]} scale={[0.12, 0.12, gw - 1]} />
        {[-2.5, 0, 2.5].map((dz) => (
          <mesh key={dz} geometry={boxGeo} material={mat("#c8312b")} position={[-2.5, 1.1, dz]} scale={[0.13, 0.13, 0.6]} />
        ))}
        {/* security cabin just inside, north of the lane */}
        <group position={[-4.5, 0, -gw / 2 - 3]}>
          <mesh geometry={boxGeo} material={mat("#3a3632")} position={[0, 1.4, 0]} scale={[3, 2.8, 2.6]} castShadow />
          <mesh geometry={boxGeo} material={mat("#1f2226", { emissive: "#ffe9c2", ei: night ? 0.8 : 0.1 })} position={[0, 1.7, 1.32]} scale={[2.2, 1.1, 0.05]} />
          <mesh geometry={boxGeo} material={mat("#2e2b29")} position={[0, 2.95, 0.2]} scale={[3.6, 0.2, 3.4]} />
        </group>
        {/* compound wall stubs either side of the gate along the ring road */}
        <mesh geometry={boxGeo} material={mat("#5a4636")} position={[0, 1.4, -(gw / 2 + 1.6 + (gz - 30 - gw / 2 - 1.6) / 2)]} scale={[0.6, 2.8, gz - 30 - gw / 2 - 1.6]} castShadow />
        <Planter x={1.6} z={gw / 2 + 3} w={1.6} d={3} h={0.8} />
        <Planter x={1.6} z={-gw / 2 - 3} w={1.6} d={3} h={0.8} />
      </group>
    </group>
  );
}
