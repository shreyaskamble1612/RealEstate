"use client";
/**
 * Amenities in the central L-shaped green of the master layout plan (between towers C, E, F and G),
 * modelled on the brochure renders in public/media/brochure/*.jpg.
 *
 *   north row (z −62..−40):  cricket/football turf · pool deck (main + kids pool, cascade wall) · multipurpose play court
 *   south row (z −36..−8):   kids' play + trampoline · party lawn · clubhouse over the amphitheatre deck · gazebo / senior citizens' corner
 *   all round:               jogging track
 *   east lawn:               Ganpati mandir · pets park
 */
import { useMemo, type ReactNode } from "react";
import * as THREE from "three";
import { boxGeo, cylGeo, sphGeo, mat, real, realTri, glassMat } from "./materials";
import { waterNormals } from "./world/maps";
import { Scans, type Placement } from "./interior/models";

/** central green & its amenity zones (model metres, +z = main road / south) */
export const GREEN = { x0: -91, x1: 15, z0: -65, z1: -6 };
export const AMENITY = {
  turf: { x: -76, z: -51, w: 26, d: 20 },
  pool: { x: -38, z: -51, w: 32, d: 20 },
  court: { x: 0, z: -51, w: 28, d: 16 },
  kids: { x: -78, z: -22, w: 18, d: 18 },
  party: { x: -56, z: -22, w: 18, d: 20 },
  club: { x: -30, z: -22, w: 22, d: 14 },
  gazebo: { x: -4, z: -23 },
  temple: { x: 55, z: -10 },
  pets: { x: 52, z: -74, w: 22, d: 14 },
};

type V3 = [number, number, number];
function Bx({ m, p, s, r, cast = true }: { m: THREE.Material; p: V3; s: V3; r?: V3; cast?: boolean }) {
  return <mesh geometry={boxGeo} material={m} position={p} scale={s} rotation={r} castShadow={cast} receiveShadow />;
}
function Cy({ m, p, s, cast = true }: { m: THREE.Material; p: V3; s: V3; cast?: boolean }) {
  return <mesh geometry={cylGeo} material={m} position={p} scale={s} castShadow={cast} receiveShadow />;
}

/* ------------------------------------------------------------------ shared materials */

const steel = () => mat("#26282b", { metal: 0.6, rough: 0.45 });
const white = () => mat("#f2f0eb", { rough: 0.6 });
const coping = () => realTri("white_sandstone_blocks_02", 1.2, "#ece6da");
const deckMat = () => real("wood_floor", 2, "#6e655e", { rough: 0.85 });

let meshMat: THREE.MeshStandardMaterial | null = null;
/** chain-link fencing: a diamond wire pattern with alpha cut-out */
function chainLink() {
  if (meshMat) return meshMat;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  g.strokeStyle = "#ffffff";
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(0, 32); g.lineTo(32, 0); g.lineTo(64, 32); g.lineTo(32, 64); g.closePath();
  g.moveTo(0, 0); g.lineTo(4, 0); g.moveTo(60, 64); g.lineTo(64, 64);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  meshMat = new THREE.MeshStandardMaterial({ color: "#2c2f31", metalness: 0.5, roughness: 0.5, alphaMap: t, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, depthWrite: false });
  return meshMat;
}
/** fence panel whose wire texture repeats every 0.12 m regardless of size */
function Wire({ p, w, h, ry = 0 }: { p: V3; w: number; h: number; ry?: number }) {
  const m = useMemo(() => {
    const base = chainLink();
    const mm = base.clone();
    mm.alphaMap = base.alphaMap!.clone();
    mm.alphaMap.repeat.set(w / 0.12, h / 0.12);
    mm.alphaMap.needsUpdate = true;
    return mm;
  }, [w, h]);
  return (
    <mesh position={p} rotation={[0, ry, 0]} material={m}>
      <planeGeometry args={[w, h]} />
    </mesh>
  );
}
/** rectangular fenced enclosure: posts every ~3 m, top rail, wire infill */
function Enclosure({ x, z, w, d, h, gap = 0 }: { x: number; z: number; w: number; d: number; h: number; gap?: number }) {
  const posts: [number, number][] = [];
  const nx = Math.max(1, Math.round(w / 3)), nz = Math.max(1, Math.round(d / 3));
  for (let i = 0; i <= nx; i++) posts.push([-w / 2 + (i * w) / nx, -d / 2], [-w / 2 + (i * w) / nx, d / 2]);
  for (let k = 1; k < nz; k++) posts.push([-w / 2, -d / 2 + (k * d) / nz], [w / 2, -d / 2 + (k * d) / nz]);
  const sw = (w - gap) / 2;
  return (
    <group position={[x, 0.15, z]}>
      {posts.map(([px, pz], i) => (
        <Bx key={i} m={steel()} p={[px, h / 2, pz]} s={[0.08, h, 0.08]} cast={false} />
      ))}
      <Wire p={[0, h / 2, -d / 2]} w={w} h={h} />
      <Wire p={[-w / 2, h / 2, 0]} w={d} h={h} ry={Math.PI / 2} />
      <Wire p={[w / 2, h / 2, 0]} w={d} h={h} ry={Math.PI / 2} />
      {gap > 0 ? (
        <>
          <Wire p={[-w / 2 + sw / 2, h / 2, d / 2]} w={sw} h={h} />
          <Wire p={[w / 2 - sw / 2, h / 2, d / 2]} w={sw} h={h} />
        </>
      ) : (
        <Wire p={[0, h / 2, d / 2]} w={w} h={h} />
      )}
      {[-d / 2, d / 2].map((pz) => (
        <Bx key={pz} m={steel()} p={[0, h, pz]} s={[w, 0.06, 0.06]} cast={false} />
      ))}
      {[-w / 2, w / 2].map((px) => (
        <Bx key={px} m={steel()} p={[px, h, 0]} s={[0.06, 0.06, d]} cast={false} />
      ))}
    </group>
  );
}

/** slim modern pole lamp with a disc head (glows after dark) */
function PoleLamp({ x, z, h = 4.2, night }: { x: number; z: number; h?: number; night: boolean }) {
  return (
    <group position={[x, 0, z]}>
      <Cy m={steel()} p={[0, h / 2, 0]} s={[0.1, h, 0.1]} cast={false} />
      <Cy m={mat("#2a2b2e", { metal: 0.5, rough: 0.4 })} p={[0, h, 0]} s={[0.9, 0.08, 0.9]} cast={false} />
      <Cy m={mat("#fff3dc", { emissive: "#ffd9a0", ei: night ? 3 : 0 })} p={[0, h - 0.05, 0]} s={[0.7, 0.03, 0.7]} cast={false} />
    </group>
  );
}

/* ------------------------------------------------------------------ jogging track */

function JoggingTrack() {
  const g = GREEN, w = 2.2;
  const m = mat("#a5543f", { rough: 0.95 });
  const edge = mat("#e9e4da", { rough: 0.7 });
  const cx = (g.x0 + g.x1) / 2, cz = (g.z0 + g.z1) / 2, W = g.x1 - g.x0, D = g.z1 - g.z0;
  return (
    <group>
      <Bx m={m} p={[cx, 0.13, g.z0]} s={[W + w, 0.04, w]} cast={false} />
      <Bx m={m} p={[cx, 0.13, g.z1]} s={[W + w, 0.04, w]} cast={false} />
      <Bx m={m} p={[g.x0, 0.13, cz]} s={[w, 0.04, D]} cast={false} />
      <Bx m={m} p={[g.x1, 0.13, cz]} s={[w, 0.04, D]} cast={false} />
      {/* lane line */}
      <Bx m={edge} p={[cx, 0.155, g.z0]} s={[W, 0.01, 0.08]} cast={false} />
      <Bx m={edge} p={[cx, 0.155, g.z1]} s={[W, 0.01, 0.08]} cast={false} />
      <Bx m={edge} p={[g.x0, 0.155, cz]} s={[0.08, 0.01, D]} cast={false} />
      <Bx m={edge} p={[g.x1, 0.155, cz]} s={[0.08, 0.01, D]} cast={false} />
      {/* cross paths linking the amenities (pale pavers) */}
      <Bx m={real("herringbone_pavement", 2.5, "#e2dbd0")} p={[cx, 0.125, -38]} s={[W, 0.04, 3]} cast={false} />
      {[-64, -44, -16].map((x) => (
        <Bx key={x} m={real("herringbone_pavement", 2.5, "#e2dbd0")} p={[x, 0.125, cz]} s={[2.4, 0.04, D]} cast={false} />
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ cricket / football turf */

function Turf({ night }: { night: boolean }) {
  const { x, z, w, d } = AMENITY.turf;
  const line = mat("#f4f4ee", { rough: 0.7 });
  return (
    <group>
      {Array.from({ length: 7 }).map((_, i) => (
        <Bx key={i} m={real("leafy_grass", 2.5, i % 2 ? "#7fae55" : "#93bf66")} p={[x - w / 2 + (i + 0.5) * (w / 7), 0.15, z]} s={[w / 7, 0.06, d]} cast={false} />
      ))}
      {/* markings */}
      <Bx m={line} p={[x, 0.185, z]} s={[0.1, 0.01, d - 1]} cast={false} />
      <mesh position={[x, 0.19, z]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.6, 2.72, 40]} />
        <meshBasicMaterial color="#f4f4ee" />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s} position={[x + s * (w / 2 - 0.8), 0.15, z]}>
          {/* five-a-side goal */}
          <Bx m={white()} p={[0, 1, -1.6]} s={[0.1, 2, 0.1]} />
          <Bx m={white()} p={[0, 1, 1.6]} s={[0.1, 2, 0.1]} />
          <Bx m={white()} p={[0, 2, 0]} s={[0.1, 0.1, 3.3]} />
          <Wire p={[s * 0.8, 1, 0]} w={3.2} h={2} ry={Math.PI / 2} />
        </group>
      ))}
      {/* cricket practice pitch along the north side */}
      <Bx m={mat("#c9b48c", { rough: 1 })} p={[x, 0.19, z - d / 2 + 2.2]} s={[18, 0.02, 2.2]} cast={false} />
      {[-1, 1].map((s) => (
        <group key={`st${s}`} position={[x + s * 8.6, 0.2, z - d / 2 + 2.2]}>
          {[-0.12, 0, 0.12].map((dz) => (
            <Bx key={dz} m={mat("#e7d2a6")} p={[0, 0.36, dz]} s={[0.04, 0.72, 0.04]} cast={false} />
          ))}
        </group>
      ))}
      <Enclosure x={x} z={z} w={w} d={d} h={6} gap={3} />
      {[-1, 1].map((s) => [-1, 1].map((t) => <PoleLamp key={`${s}${t}`} x={x + s * (w / 2 + 0.6)} z={z + t * (d / 2 + 0.6)} h={7.5} night={night} />))}
    </group>
  );
}

/* ------------------------------------------------------------------ pool deck */

function Lounger({ x, z, ry = 0 }: { x: number; z: number; ry?: number }) {
  const frame = mat("#3b302a", { rough: 0.8 });
  const cushion = mat("#eeebe4", { rough: 0.95 });
  return (
    <group position={[x, 0.36, z]} rotation={[0, ry, 0]}>
      <Bx m={frame} p={[0, 0.18, 0.2]} s={[0.75, 0.12, 1.4]} />
      <Bx m={cushion} p={[0, 0.28, 0.2]} s={[0.68, 0.1, 1.35]} />
      <Bx m={frame} p={[0, 0.52, -0.82]} s={[0.75, 0.1, 0.8]} r={[0.9, 0, 0]} />
      <Bx m={cushion} p={[0, 0.58, -0.78]} s={[0.68, 0.08, 0.75]} r={[0.9, 0, 0]} />
      {[-0.3, 0.3].map((dx) => [-0.6, 0.8].map((dz) => <Bx key={`${dx}${dz}`} m={frame} p={[dx, 0.06, dz]} s={[0.06, 0.12, 0.06]} cast={false} />))}
    </group>
  );
}

function PoolDeck({ night }: { night: boolean }) {
  const { x, z, w, d } = AMENITY.pool;
  const water = useMemo(() => {
    const n = waterNormals().clone();
    n.wrapS = n.wrapT = THREE.RepeatWrapping;
    n.repeat.set(4, 2);
    n.needsUpdate = true;
    return new THREE.MeshPhysicalMaterial({ color: "#3aa6c4", roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, normalMap: n, normalScale: new THREE.Vector2(0.3, 0.3), envMapIntensity: 0.8, emissive: "#2a8cc0", emissiveIntensity: night ? 1.1 : 0.12 });
  }, [night]);
  const cascade = mat("#e6f6ff", { emissive: "#b8e4ff", ei: night ? 1.6 : 0.35, rough: 0.2 });
  const wallStone = realTri("concrete_floor", 1.5, "#4a4744");
  // main pool 22 × 9, kids' pool 6 × 5 (separate, shallow), both set into the dark timber deck
  const main = { x: x - 3, z: z - 2, w: 22, d: 9 };
  const kid = { x: x + 12, z: z - 2.5, w: 5.5, d: 5 };
  return (
    <group>
      {/* raised deck */}
      <Bx m={deckMat()} p={[x, 0.22, z]} s={[w, 0.24, d]} cast={false} />
      {[main, kid].map((p, i) => (
        <group key={i}>
          {/* stone coping & the basin */}
          <Bx m={coping()} p={[p.x, 0.36, p.z]} s={[p.w + 0.8, 0.05, p.d + 0.8]} cast={false} />
          <Bx m={mat("#bfe3ee", { rough: 0.4 })} p={[p.x, 0.375, p.z]} s={[p.w, 0.02, p.d]} cast={false} />
          <Bx m={water} p={[p.x, 0.39, p.z]} s={[p.w, 0.02, p.d]} cast={false} />
        </group>
      ))}
      {/* cascade wall on the north edge with three spouts (pool-night render) */}
      <Bx m={wallStone} p={[main.x, 1.5, main.z - main.d / 2 - 0.9]} s={[main.w, 2.8, 1]} />
      {[-6, 0, 6].map((dx) => (
        <group key={dx}>
          <Bx m={mat("#2a2a2a")} p={[main.x + dx, 2.5, main.z - main.d / 2 - 0.25]} s={[1.4, 0.12, 0.5]} cast={false} />
          <mesh position={[main.x + dx, 1.4, main.z - main.d / 2 + 0.05]} rotation={[0.18, 0, 0]} material={cascade}>
            <planeGeometry args={[1.2, 2.2]} />
          </mesh>
        </group>
      ))}
      {/* palms in planters behind the cascade wall */}
      <Bx m={mat("#3a3632")} p={[main.x, 3.05, main.z - main.d / 2 - 0.9]} s={[main.w, 0.3, 1.1]} cast={false} />
      <Bx m={realTri("leafy_grass", 0.8, "#6f8f55", { normalScale: 2.5 })} p={[main.x, 3.3, main.z - main.d / 2 - 0.9]} s={[main.w - 0.4, 0.35, 0.9]} cast={false} />
      {/* steel pool ladders */}
      {[-6, 6].map((dx) => (
        <group key={`l${dx}`} position={[main.x + dx, 0.4, main.z + main.d / 2 - 0.15]}>
          {[-0.25, 0.25].map((ox) => (
            <mesh key={ox} position={[ox, 0.45, 0.15]} rotation={[0.25, 0, 0]}>
              <cylinderGeometry args={[0.025, 0.025, 1.1, 8]} />
              <meshStandardMaterial color="#cfd3d6" metalness={0.9} roughness={0.2} />
            </mesh>
          ))}
        </group>
      ))}
      {/* loungers facing the water */}
      {[-12, -9, -6, -3, 0, 3, 6].map((dx) => (
        <Lounger key={dx} x={main.x + dx} z={z + d / 2 - 2.4} ry={Math.PI} />
      ))}
      {/* pergola over the south edge of the deck */}
      {[-14, -7, 0, 7, 14].map((dx) => [-1, 1].map((s) => <Bx key={`${dx}${s}`} m={mat("#3a3330")} p={[x + dx, 1.75, z + d / 2 - 2.4 + s * 1.8]} s={[0.22, 3.1, 0.22]} />))}
      {Array.from({ length: 15 }).map((_, i) => (
        <Bx key={`r${i}`} m={mat("#3a3330")} p={[x - 14 + i * 2, 3.35, z + d / 2 - 2.4]} s={[0.12, 0.25, 4.2]} />
      ))}
      <Bx m={mat("#3a3330")} p={[x, 3.15, z + d / 2 - 4.2]} s={[28.5, 0.18, 0.18]} />
      <Bx m={mat("#3a3330")} p={[x, 3.15, z + d / 2 - 0.6]} s={[28.5, 0.18, 0.18]} />
      {/* bollard lights round the deck */}
      {[-15, -5, 5, 15].map((dx) => (
        <Cy key={`b${dx}`} m={mat("#2a2b2e", { emissive: "#ffd9a0", ei: night ? 1.4 : 0 })} p={[x + dx, 0.75, z - d / 2 + 0.6]} s={[0.18, 0.8, 0.18]} cast={false} />
      ))}
      {/* shower & changing booth at the east end of the deck */}
      <Bx m={mat("#3d3833")} p={[x + w / 2 - 1.6, 1.5, z - d / 2 + 2]} s={[2.6, 2.6, 3]} />
    </group>
  );
}

/* ------------------------------------------------------------------ multipurpose play court */

function PlayCourt({ night }: { night: boolean }) {
  const { x, z, w, d } = AMENITY.court;
  const line = mat("#f2f0ea", { rough: 0.6 });
  return (
    <group>
      <Bx m={mat("#9c4a35", { rough: 0.8 })} p={[x, 0.15, z]} s={[w, 0.06, d]} cast={false} />
      <Bx m={mat("#3f7a66", { rough: 0.7 })} p={[x, 0.19, z]} s={[w - 3, 0.02, d - 2.4]} cast={false} />
      <Bx m={line} p={[x, 0.205, z]} s={[0.1, 0.01, d - 2.4]} cast={false} />
      <mesh position={[x, 0.21, z]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.75, 1.85, 40]} />
        <meshBasicMaterial color="#f2f0ea" />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          {/* three-point arcs */}
          <mesh position={[x + s * (w / 2 - 1.5), 0.21, z]} rotation={[-Math.PI / 2, 0, s > 0 ? Math.PI / 2 : -Math.PI / 2]}>
            <ringGeometry args={[5.6, 5.7, 40, 1, 0, Math.PI]} />
            <meshBasicMaterial color="#f2f0ea" />
          </mesh>
          <Bx m={mat("#b8574a", { rough: 0.8 })} p={[x + s * (w / 2 - 4.4), 0.2, z]} s={[5.8, 0.012, 4.9]} cast={false} />
          {/* hoop on a cranked post */}
          <Bx m={steel()} p={[x + s * (w / 2 - 0.2), 1.75, z]} s={[0.18, 3.5, 0.18]} />
          <Bx m={steel()} p={[x + s * (w / 2 - 0.7), 3.45, z]} s={[1.1, 0.12, 0.12]} />
          <Bx m={white()} p={[x + s * (w / 2 - 1.25), 3.4, z]} s={[0.05, 1.05, 1.8]} />
          <mesh position={[x + s * (w / 2 - 1.55), 3.05, z]} rotation={[-Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.23, 0.02, 6, 20]} />
            <meshStandardMaterial color="#e0582c" />
          </mesh>
        </group>
      ))}
      <Enclosure x={x} z={z} w={w + 1} d={d + 1} h={4.5} gap={2.5} />
      {[-1, 1].map((s) => <PoleLamp key={s} x={x + s * (w / 2 + 1.2)} z={z + d / 2 + 1} h={7} night={night} />)}
    </group>
  );
}

/* ------------------------------------------------------------------ kids' play */

function KidsPlay() {
  const { x, z, w } = AMENITY.kids;
  const pad = mat("#e3cfa0", { rough: 0.95 });
  return (
    <group position={[x, 0, z]}>
      {/* soft-fall rubber floor with a rounded edge */}
      <mesh position={[0, 0.15, 0]} receiveShadow>
        <cylinderGeometry args={[w / 2, w / 2, 0.06, 40]} />
        <primitive object={pad} attach="material" />
      </mesh>
      <mesh position={[0, 0.14, 0]} receiveShadow>
        <cylinderGeometry args={[w / 2 + 0.35, w / 2 + 0.35, 0.05, 40]} />
        <primitive object={mat("#d8d2c6")} attach="material" />
      </mesh>
      {/* slide tower */}
      <group position={[3.5, 0.18, -2.5]}>
        {[-0.8, 0.8].map((ox) => [-0.8, 0.8].map((oz) => <Bx key={`${ox}${oz}`} m={mat("#2c6cc4")} p={[ox, 1.3, oz]} s={[0.12, 2.6, 0.12]} />))}
        <Bx m={mat("#e8e2d4")} p={[0, 1.5, 0]} s={[1.8, 0.1, 1.8]} />
        <mesh position={[0, 2.95, 0]} castShadow>
          <coneGeometry args={[1.4, 1.1, 4]} />
          <meshStandardMaterial color="#d6483a" roughness={0.7} />
        </mesh>
        <Bx m={mat("#f2c12e", { rough: 0.5 })} p={[0, 0.85, 2.3]} s={[0.8, 0.08, 3.2]} r={[0.42, 0, 0]} />
        <Bx m={mat("#7d6a55")} p={[-1.6, 0.75, 0]} s={[1.4, 0.08, 0.8]} r={[0, 0, -0.75]} />
      </group>
      {/* A-frame swings */}
      <group position={[-3.5, 0.18, -3]}>
        {[-2, 2].map((ox) => [-0.7, 0.7].map((oz) => <Bx key={`${ox}${oz}`} m={steel()} p={[ox, 1.25, oz * 0.6]} s={[0.08, 2.6, 0.08]} r={[oz > 0 ? -0.25 : 0.25, 0, 0]} />))}
        <Bx m={steel()} p={[0, 2.45, 0]} s={[4.2, 0.08, 0.08]} cast={false} />
        {[-1, 1].map((ox) => (
          <group key={ox}>
            <Bx m={mat("#555")} p={[ox - 0.25, 1.55, 0]} s={[0.02, 1.8, 0.02]} cast={false} />
            <Bx m={mat("#555")} p={[ox + 0.25, 1.55, 0]} s={[0.02, 1.8, 0.02]} cast={false} />
            <Bx m={mat("#e0582c")} p={[ox, 0.62, 0]} s={[0.6, 0.05, 0.25]} />
          </group>
        ))}
      </group>
      {/* spring riders, see-saw and merry-go-round */}
      {[[-1, 3, "#f2c12e"], [0.8, 4.2, "#4caf6a"], [-2.6, 4.6, "#2c6cc4"]].map(([ox, oz, c]) => (
        <group key={String(c)} position={[ox as number, 0.18, oz as number]}>
          <Cy m={mat("#999", { metal: 0.6 })} p={[0, 0.25, 0]} s={[0.12, 0.5, 0.12]} cast={false} />
          <mesh geometry={sphGeo} position={[0, 0.65, 0]} scale={[0.4, 0.35, 0.7]} castShadow>
            <meshStandardMaterial color={c as string} roughness={0.5} />
          </mesh>
        </group>
      ))}
      <group position={[4.2, 0.18, 3.6]}>
        <Cy m={mat("#5b6a74", { metal: 0.6 })} p={[0, 0.35, 0]} s={[0.2, 0.7, 0.2]} cast={false} />
        <Cy m={mat("#3d8bd4", { rough: 0.5 })} p={[0, 0.5, 0]} s={[2.2, 0.08, 2.2]} />
        <Cy m={mat("#f2c12e", { rough: 0.5 })} p={[0, 0.55, 0]} s={[1.4, 0.04, 1.4]} cast={false} />
      </group>
      <group position={[-5.2, 0.18, 1]} rotation={[0, 0.4, 0]}>
        <Bx m={mat("#555")} p={[0, 0.3, 0]} s={[0.2, 0.6, 0.3]} />
        <Bx m={mat("#e0582c")} p={[0, 0.6, 0]} s={[3.2, 0.08, 0.3]} r={[0, 0, 0.12]} />
      </group>
      {/* trampoline (sunk, with blue safety padding) */}
      <group position={[0.5, 0.15, -0.2]}>
        <Cy m={mat("#2f74c0", { rough: 0.7 })} p={[0, 0.07, 0]} s={[3.4, 0.1, 3.4]} cast={false} />
        <Cy m={mat("#1b1c1e", { rough: 0.9 })} p={[0, 0.09, 0]} s={[2.8, 0.1, 2.8]} cast={false} />
      </group>
      {/* benches for parents */}
      {[0, 1, 2].map((i) => {
        const a = Math.PI * (0.75 + i * 0.25);
        return <Bx key={i} m={mat("#7a5c44")} p={[Math.cos(a) * (w / 2 + 1.2), 0.45, Math.sin(a) * (w / 2 + 1.2)]} s={[1.8, 0.08, 0.5]} r={[0, -a + Math.PI / 2, 0]} />;
      })}
    </group>
  );
}

/* ------------------------------------------------------------------ party lawn */

function PartyLawn({ night }: { night: boolean }) {
  const { x, z, w, d } = AMENITY.party;
  const tables = useMemo(() => {
    const out: Placement[] = [];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) out.push({ x: x - 5.5 + i * 5.5, z: z - 4 + j * 5, ry: ((i + j) % 2) * 0.7, y: 0.19 });
    return out;
  }, [x, z]);
  const fallback = (
    <group>
      {tables.map((t, i) => (
        <Cy key={i} m={mat("#2b2a29")} p={[t.x, 0.75, t.z]} s={[1.2, 0.06, 1.2]} />
      ))}
    </group>
  );
  return (
    <group>
      <Bx m={real("leafy_grass", 3, "#a6c681")} p={[x, 0.14, z]} s={[w, 0.05, d]} cast={false} />
      <Scans id="outdoor_table_chair_set_01" height={0.9} maxDist={130} items={tables} fallback={fallback} />
      {/* low planter wall with festoon posts */}
      <Bx m={mat("#3a3632")} p={[x, 0.45, z - d / 2]} s={[w, 0.7, 0.6]} />
      <Bx m={realTri("leafy_grass", 0.8, "#6f8f55", { normalScale: 2.5 })} p={[x, 0.9, z - d / 2]} s={[w - 0.3, 0.3, 0.5]} cast={false} />
      {[-1, 1].map((sx) => [-1, 1].map((sz) => <Bx key={`${sx}${sz}`} m={steel()} p={[x + sx * (w / 2 - 0.3), 1.8, z + sz * (d / 2 - 0.3)]} s={[0.08, 3.6, 0.08]} cast={false} />))}
      {[-1, 1].map((sz) =>
        Array.from({ length: 9 }).map((_, i) => (
          <mesh key={`${sz}${i}`} geometry={sphGeo} material={mat("#fff1cf", { emissive: "#ffcf87", ei: night ? 2.5 : 0.1 })} position={[x - w / 2 + 0.3 + (i * (w - 0.6)) / 8, 3.45 - Math.sin((i / 8) * Math.PI) * 0.5, z + sz * (d / 2 - 0.3)]} scale={[0.14, 0.14, 0.14]} />
        )),
      )}
    </group>
  );
}

/* ------------------------------------------------------------------ clubhouse over the amphitheatre */

function Clubhouse({ night }: { night: boolean }) {
  const { x, z, w, d } = AMENITY.club;
  const dark = mat("#2d2a28", { rough: 0.7 });
  const timber = real("wood_floor", 1.5, "#9a6a45", { rough: 0.7 });
  const hall = mat("#2a2f35", { metal: 0.5, rough: 0.08, emissive: "#ffd9a8", ei: night ? 0.85 : 0.04 });
  const H0 = 4.2, H1 = 4.2; // clear height under, hall height
  return (
    <group position={[x, 0, z]}>
      {/* undercroft deck = amphitheatre (amphitheatre-deck render): dark composite boards, stage, screen wall */}
      <Bx m={deckMat()} p={[0, 0.2, 0]} s={[w + 4, 0.16, d + 4]} cast={false} />
      <Bx m={real("wood_floor", 2, "#a88a6a")} p={[-w / 2 + 4, 0.42, -d / 2 + 3.2]} s={[7, 0.3, 4.4]} />
      <Bx m={mat("#3b3631")} p={[-w / 2 + 4, H0 / 2, -d / 2 + 0.3]} s={[8, H0 - 0.4, 0.4]} />
      <Bx m={mat("#f6f4ef", { emissive: "#ffffff", ei: night ? 0.6 : 0.05 })} p={[-w / 2 + 4, 2.2, -d / 2 + 0.52]} s={[6, 2.6, 0.04]} cast={false} />
      {/* gym / indoor games enclosure under the east half */}
      <Bx m={mat("#3d3833")} p={[w / 4 + 1, H0 / 2 + 0.2, -d / 4]} s={[w / 2 - 2, H0 - 0.2, d / 2]} />
      <Bx m={glassMat} p={[w / 4 + 1, H0 / 2 + 0.2, 0.02]} s={[w / 2 - 2.4, H0 - 0.6, 0.05]} cast={false} />
      {/* stilts */}
      {[-1, 0, 1].map((ix) => [-1, 1].map((iz) => <Bx key={`${ix}${iz}`} m={dark} p={[ix * (w / 2 - 1), H0 / 2, iz * (d / 2 - 1)]} s={[0.5, H0, 0.5]} />))}
      {/* first-floor slab with a timber soffit and recessed downlights */}
      <Bx m={dark} p={[0, H0 + 0.2, 0]} s={[w, 0.4, d]} />
      <Bx m={timber} p={[0, H0 - 0.02, 0]} s={[w - 0.2, 0.04, d - 0.2]} cast={false} />
      {Array.from({ length: 12 }).map((_, i) => (
        <Cy key={`dl${i}`} m={mat("#fff6e0", { emissive: "#ffe2b0", ei: night ? 3 : 0.4 })} p={[-w / 2 + 2 + (i % 6) * ((w - 4) / 5), H0 - 0.05, i < 6 ? -d / 4 : d / 4]} s={[0.25, 0.02, 0.25]} cast={false} />
      ))}
      {/* glazed multipurpose hall with black mullions */}
      <Bx m={hall} p={[0, H0 + 0.4 + H1 / 2, 0]} s={[w - 1.4, H1, d - 1.4]} />
      {Array.from({ length: 10 }).map((_, i) => (
        <group key={`m${i}`}>
          <Bx m={mat("#141416")} p={[-(w - 1.4) / 2 + (i * (w - 1.4)) / 9, H0 + 0.4 + H1 / 2, (d - 1.4) / 2 + 0.03]} s={[0.1, H1, 0.08]} cast={false} />
          <Bx m={mat("#141416")} p={[-(w - 1.4) / 2 + (i * (w - 1.4)) / 9, H0 + 0.4 + H1 / 2, -(d - 1.4) / 2 - 0.03]} s={[0.1, H1, 0.08]} cast={false} />
        </group>
      ))}
      {/* timber-clad wall panel and balcony rail on the lawn side */}
      <Bx m={timber} p={[-w / 2 + 3, H0 + 0.4 + H1 / 2, (d - 1.4) / 2 + 0.1]} s={[4.6, H1, 0.12]} />
      <Bx m={glassMat} p={[0, H0 + 0.95, d / 2 - 0.05]} s={[w, 1.1, 0.04]} cast={false} />
      <Bx m={steel()} p={[0, H0 + 1.5, d / 2 - 0.05]} s={[w, 0.06, 0.08]} cast={false} />
      {/* cantilevered roof with timber soffit, deeper over the pool side */}
      <Bx m={mat("#7d7873", { rough: 0.9 })} p={[0, H0 + H1 + 0.62, -0.4]} s={[w + 3, 0.32, d + 3]} />
      <Bx m={timber} p={[0, H0 + H1 + 0.45, -0.4]} s={[w + 2.8, 0.04, d + 2.8]} cast={false} />
      {/* rooftop plant room & parapet */}
      <Bx m={mat("#4a4540")} p={[w / 4, H0 + H1 + 1.3, -d / 4]} s={[3.5, 1.1, 2.5]} />
      {/* green roof strip over the lawn side */}
      <Bx m={realTri("leafy_grass", 0.8, "#6f8f55", { normalScale: 2.5 })} p={[-w / 4, H0 + H1 + 0.86, d / 4]} s={[w / 2 - 1, 0.2, d / 2 - 1]} cast={false} />
      <Bx m={mat("#3d3935")} p={[0, H0 + H1 + 0.95, -0.4 - (d + 3) / 2 + 0.1]} s={[w + 3, 0.35, 0.2]} cast={false} />
      {/* external steel stair up to the hall (east side) with planter steps */}
      {Array.from({ length: 14 }).map((_, i) => (
        <Bx key={`s${i}`} m={dark} p={[w / 2 + 1.5, 0.3 + i * 0.3, d / 2 - 1 - i * 0.4]} s={[2, 0.08, 0.42]} />
      ))}
      <Bx m={dark} p={[w / 2 + 2.55, 2.4, d / 2 - 3.8]} s={[0.06, 1, 6]} r={[0.64, 0, 0]} cast={false} />
      <Bx m={dark} p={[w / 2 + 1.5, H0 + 0.2, -d / 2 + 2]} s={[2.2, 0.3, 4]} />
      {[0, 1, 2].map((i) => (
        <group key={`pl${i}`}>
          <Bx m={mat("#3a3632")} p={[w / 2 + 4, 0.3 + i * 0.25, d / 2 - 1 - i * 1.6]} s={[1.6, 0.6 + i * 0.5, 1.4]} />
          <Bx m={realTri("leafy_grass", 0.8, "#6f8f55", { normalScale: 2.5 })} p={[w / 2 + 4, 0.65 + i * 0.5, d / 2 - 1 - i * 1.6]} s={[1.4, 0.3, 1.2]} cast={false} />
        </group>
      ))}
      {/* amphitheatre seating steps facing the stage */}
      {[0, 1, 2].map((i) => (
        <Bx key={`a${i}`} m={real("wood_floor", 2, "#8c7258")} p={[-w / 2 + 4, 0.35 + i * 0.22, d / 2 + 0.8 + i * 0.9]} s={[9, 0.22 + i * 0.44, 0.9]} />
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ gazebo & senior citizens' corner */

function Gazebo() {
  const { x, z } = AMENITY.gazebo;
  const dark = mat("#3a3330", { rough: 0.7 });
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.25, 0]} receiveShadow>
        <cylinderGeometry args={[4.2, 4.4, 0.3, 8]} />
        <primitive object={realTri("white_sandstone_blocks_02", 1.2, "#e4ddd0")} attach="material" />
      </mesh>
      {Array.from({ length: 8 }).map((_, i) => {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        return <Bx key={i} m={dark} p={[Math.cos(a) * 3.6, 1.75, Math.sin(a) * 3.6]} s={[0.22, 2.9, 0.22]} />;
      })}
      <mesh position={[0, 3.8, 0]} rotation={[0, Math.PI / 8, 0]} castShadow>
        <coneGeometry args={[4.6, 1.6, 8]} />
        <meshStandardMaterial color="#2e2b29" roughness={0.8} />
      </mesh>
      <mesh position={[0, 3.05, 0]} rotation={[0, Math.PI / 8, 0]}>
        <cylinderGeometry args={[4.6, 4.6, 0.12, 8]} />
        <meshStandardMaterial color="#9a6a45" roughness={0.7} />
      </mesh>
      {/* bench ring inside */}
      {Array.from({ length: 6 }).map((_, i) => {
        const a = (i / 6) * Math.PI * 2;
        return <Bx key={`b${i}`} m={mat("#7a5c44")} p={[Math.cos(a) * 2.7, 0.85, Math.sin(a) * 2.7]} s={[0.5, 0.08, 2.2]} r={[0, -a, 0]} />;
      })}
      {/* senior citizens' seating & planters beside it */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 7.5, 0, 2]}>
          <Bx m={mat("#7a5c44")} p={[0, 0.6, 0]} s={[2, 0.08, 0.6]} />
          <Bx m={mat("#7a5c44")} p={[0, 0.95, -0.3]} s={[2, 0.6, 0.06]} />
          <Bx m={steel()} p={[0, 0.35, 0]} s={[1.8, 0.5, 0.5]} />
          <Cy m={mat("#3a3632")} p={[0, 0.45, -1.5]} s={[1.2, 0.6, 1.2]} />
          <mesh geometry={sphGeo} position={[0, 1.1, -1.5]} scale={[1.2, 1, 1.2]} castShadow>
            <meshStandardMaterial color="#5f7d45" roughness={0.9} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ Ganpati mandir (ganpati-mandir render) */

let jaliTex: THREE.CanvasTexture | null = null;
function jali() {
  if (jaliTex) return jaliTex;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = "#000";
  for (const [cx, cy] of [[16, 16], [48, 16], [16, 48], [48, 48], [32, 32]]) {
    g.beginPath();
    g.ellipse(cx, cy, 9, 9, 0, 0, Math.PI * 2);
    g.fill();
  }
  jaliTex = new THREE.CanvasTexture(c);
  jaliTex.wrapS = jaliTex.wrapT = THREE.RepeatWrapping;
  return jaliTex;
}
function Jali({ p, w, h, ry = 0 }: { p: V3; w: number; h: number; ry?: number }) {
  const m = useMemo(() => {
    const t = jali().clone();
    t.repeat.set(w / 0.35, h / 0.35);
    t.needsUpdate = true;
    return new THREE.MeshStandardMaterial({ color: "#6a655f", roughness: 0.85, alphaMap: t, alphaTest: 0.5, side: THREE.DoubleSide });
  }, [w, h]);
  return (
    <mesh position={p} rotation={[0, ry, 0]} material={m} castShadow>
      <planeGeometry args={[w, h]} />
    </mesh>
  );
}

function Mandir({ night }: { night: boolean }) {
  const { x, z } = AMENITY.temple;
  const stone = realTri("granite_tile", 1, "#6d6862");
  const W = 7, D = 6, H = 3.2;
  return (
    <group position={[x, 0, z]} rotation={[0, Math.PI, 0]}>
      <Bx m={stone} p={[0, 0.3, 0]} s={[W + 2.5, 0.5, D + 2.5]} cast={false} />
      {[0, 1, 2].map((i) => (
        <Bx key={i} m={stone} p={[0, 0.1 + i * 0.12, D / 2 + 1.6 + (2 - i) * 0.35]} s={[3, 0.12 + i * 0.12, 0.4]} cast={false} />
      ))}
      {/* sanctum walls */}
      <Bx m={stone} p={[0, 0.55 + H / 2, -0.6]} s={[W - 2.4, H, D - 2]} />
      <Bx m={real("wood_floor", 1, "#8a5528", { rough: 0.6 })} p={[0, 0.55 + 1.15, -0.6 + (D - 2) / 2 + 0.03]} s={[1.3, 2.3, 0.05]} cast={false} />
      <Bx m={mat("#e8dcc4", { emissive: "#ffc97a", ei: night ? 1.2 : 0 })} p={[0, 0.55 + 2.5, -0.6 + (D - 2) / 2 + 0.03]} s={[1.3, 0.25, 0.04]} cast={false} />
      {/* jali screens on the verandah, between square stone pillars */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <Jali p={[s * (W / 2 - 0.1), 0.55 + H / 2, 0]} w={D - 0.4} h={H} ry={Math.PI / 2} />
          <Jali p={[s * (W / 4 + 0.55), 0.55 + H / 2, D / 2 - 0.1]} w={W / 2 - 1.9} h={H} />
          <Bx m={stone} p={[s * (W / 2 - 0.15), 0.55 + H / 2, D / 2 - 0.15]} s={[0.35, H, 0.35]} />
          <Bx m={stone} p={[s * 1.1, 0.55 + H / 2, D / 2 - 0.15]} s={[0.3, H, 0.3]} />
        </group>
      ))}
      {/* deep flat roof slab with planters */}
      <Bx m={stone} p={[0, 0.55 + H + 0.25, 0.2]} s={[W + 1.2, 0.5, D + 1.2]} />
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={sphGeo} position={[s * (W / 2 - 0.3), H + 1.3, D / 2]} scale={[1.6, 0.9, 1.2]} castShadow>
          <meshStandardMaterial color="#5f8a45" roughness={0.9} />
        </mesh>
      ))}
      {/* fluted shikhara with gold kalash */}
      <mesh position={[0, H + 0.8 + 2.3, -0.6]} castShadow>
        <coneGeometry args={[1.6, 4.6, 16]} />
        <meshStandardMaterial color="#8a8782" roughness={0.75} flatShading />
      </mesh>
      <mesh geometry={sphGeo} position={[0, H + 0.8 + 4.65, -0.6]} scale={[0.4, 0.45, 0.4]}>
        <meshStandardMaterial color="#c9a14a" metalness={0.8} roughness={0.3} />
      </mesh>
      <Cy m={mat("#c9a14a", { metal: 0.8, rough: 0.3 })} p={[0, H + 0.8 + 5.1, -0.6]} s={[0.08, 0.6, 0.08]} cast={false} />
    </group>
  );
}

/* ------------------------------------------------------------------ pets park */

function PetsPark() {
  const { x, z, w, d } = AMENITY.pets;
  const orange = mat("#e08a2c", { rough: 0.6 });
  return (
    <group>
      <Bx m={real("leafy_grass", 2.5, "#9fbf72")} p={[x, 0.14, z]} s={[w, 0.05, d]} cast={false} />
      <Enclosure x={x} z={z} w={w} d={d} h={1.2} gap={1.6} />
      {[-6, -2, 2].map((dx) => (
        <group key={dx} position={[x + dx, 0.15, z - 2]}>
          <Bx m={white()} p={[0, 0.35, -0.6]} s={[0.06, 0.7, 0.06]} />
          <Bx m={white()} p={[0, 0.35, 0.6]} s={[0.06, 0.7, 0.06]} />
          <Bx m={orange} p={[0, 0.5, 0]} s={[0.05, 0.05, 1.2]} />
        </group>
      ))}
      <mesh position={[x + 6, 0.7, z + 2]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.55, 0.55, 3.5, 20, 1, true]} />
        <meshStandardMaterial color="#2f74c0" side={THREE.DoubleSide} roughness={0.6} />
      </mesh>
      {[-1, 1].map((s) => <Bx key={s} m={mat("#7a5c44")} p={[x + s * 4, 0.5, z + d / 2 - 1.2]} s={[1.8, 0.08, 0.5]} />)}
    </group>
  );
}

/* ------------------------------------------------------------------ all */

export function Amenities({ night }: { night: boolean }): ReactNode {
  return (
    <group>
      <JoggingTrack />
      <Turf night={night} />
      <PoolDeck night={night} />
      <PlayCourt night={night} />
      <KidsPlay />
      <PartyLawn night={night} />
      <Clubhouse night={night} />
      <Gazebo />
      <Mandir night={night} />
      <PetsPark />
      {/* warm landscape lighting after dark (brochure night renders) */}
      {night &&
        ([
          [AMENITY.pool.x - 8, 5, AMENITY.pool.z, 140, 26],
          [AMENITY.pool.x + 10, 5, AMENITY.pool.z, 120, 22],
          [AMENITY.club.x, 3.6, AMENITY.club.z, 90, 18],
          [AMENITY.court.x, 7, AMENITY.court.z, 160, 24],
          [AMENITY.turf.x, 7.5, AMENITY.turf.z, 160, 26],
          [AMENITY.kids.x, 5, AMENITY.kids.z, 110, 20],
          [AMENITY.party.x, 4, AMENITY.party.z, 90, 18],
          [AMENITY.gazebo.x, 3, AMENITY.gazebo.z, 50, 12],
          [AMENITY.temple.x, 3, AMENITY.temple.z + 5, 50, 12],
        ] as [number, number, number, number, number][]).map(([x, y, z, i, dist], k) => <pointLight key={k} position={[x, y, z]} intensity={i} distance={dist} decay={1.6} color="#ffd9a6" />)}
      {/* lamps along the jogging track */}
      {[-80, -56, -30, -6].map((x) => (
        <group key={x}>
          <PoleLamp x={x} z={GREEN.z1 + 2} night={night} />
          <PoleLamp x={x} z={-36.2} night={night} />
        </group>
      ))}
    </group>
  );
}
