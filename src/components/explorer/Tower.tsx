"use client";
import { Suspense, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Html, useTexture } from "@react-three/drei";
import type { ThreeEvent } from "@react-three/fiber";
import {
  type Tower as TowerT,
  type CoreKind,
  coreRect,
  floorBaseY,
  floorHeightOf,
  floorList,
  plateSize,
  towerHeight,
  unitsOnFloor,
  unitOffset,
  unitCount,
  formatPrice,
  RENDERS,
} from "@/data/project";
import { useExplorer } from "./store";
import { boxGeo, mat, realTri } from "./materials";
import { UnitInterior } from "./UnitInterior";
import { StaticBatch } from "./batch";
import { WALL_H } from "./layout";
import { residentialFacade, commercialGlass, storefront, textTexture } from "./textures";

const isClick = (e: ThreeEvent<MouseEvent>) => e.delta < 6;
const STATUS_COLOR = { available: "#3fa36b", booked: "#c0554a", hold: "#d39b2a" } as const;
type ShellState = "normal" | "hover" | "dim";

function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

/* ------------------------------------------------------------------ materials */

const shellCache = new Map<string, THREE.Material[]>();
function residentialMats(variant: number, state: ShellState, night: boolean) {
  const key = `${variant}|${state}|${night}`;
  let m = shellCache.get(key);
  if (!m) {
    const surf = residentialFacade(variant, false, true);
    const face = new THREE.MeshStandardMaterial({
      map: residentialFacade(variant),
      roughnessMap: surf,
      metalnessMap: surf,
      metalness: 1,
      envMapIntensity: 1.25,
      emissiveMap: residentialFacade(variant, true),
      emissive: new THREE.Color(state === "hover" ? "#ffb84a" : "#ffd59a"),
      emissiveIntensity: state === "hover" ? 1.4 : night ? 1.1 : 0,
      color: state === "hover" ? "#ffd27a" : state === "dim" ? "#9a9590" : "#ffffff",
      roughness: 1,
    });
    const cap = mat("#5b4535");
    m = [face, face, cap, cap, face, face];
    shellCache.set(key, m);
  }
  return m;
}

const comCache = new Map<string, THREE.Material>();
function commercialMat(state: ShellState, night: boolean) {
  const key = `${state}|${night}`;
  let m = comCache.get(key);
  if (!m) {
    const map = commercialGlass().clone();
    map.repeat.set(1 / 24, 1);
    map.needsUpdate = true;
    const em = commercialGlass(true).clone();
    em.repeat.set(1 / 24, 1);
    em.needsUpdate = true;
    m = new THREE.MeshStandardMaterial({
      map,
      emissiveMap: em,
      emissive: new THREE.Color(state === "hover" ? "#ffb84a" : "#ffe0a8"),
      emissiveIntensity: state === "hover" ? 1.3 : night ? 1 : 0,
      color: state === "hover" ? "#ffd27a" : "#ffffff",
      metalness: 0.5,
      roughness: 0.2,
    });
    comCache.set(key, m);
  }
  return m;
}

/* ------------------------------------------------------------------ geometry helpers */

/** rectangle (centred) with the front-right (+x,+z) corner rounded — the Highstreet corner */
function cornerShape(w: number, d: number, R: number) {
  const s = new THREE.Shape();
  // shape (x, y) maps to world (x, -z) after rotateX(-PI/2)
  s.moveTo(-w / 2, -d / 2); // world z = +d/2 (front-left)
  s.lineTo(w / 2 - R, -d / 2);
  s.absarc(w / 2 - R, -d / 2 + R, R, -Math.PI / 2, 0, false);
  s.lineTo(w / 2, d / 2);
  s.lineTo(-w / 2, d / 2);
  s.closePath();
  return s;
}

function extruded(w: number, d: number, R: number) {
  const g = new THREE.ExtrudeGeometry(cornerShape(w, d, R), { depth: 1, bevelEnabled: false, curveSegments: 24 });
  g.rotateX(-Math.PI / 2);
  return g;
}

/** sample points (world xz, tower-local) along the rounded-rect perimeter with outward normals */
function perimeter(w: number, d: number, R: number, step: number, sides: ("front" | "right" | "back" | "left")[]) {
  const pts: { x: number; z: number; nx: number; nz: number }[] = [];
  const line = (x1: number, z1: number, x2: number, z2: number, nx: number, nz: number) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const n = Math.max(1, Math.floor(len / step));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      pts.push({ x: x1 + (x2 - x1) * t, z: z1 + (z2 - z1) * t, nx, nz });
    }
  };
  if (sides.includes("front")) {
    line(-w / 2, d / 2, w / 2 - R, d / 2, 0, 1);
    const arcN = Math.max(2, Math.floor((Math.PI / 2) * R / step));
    for (let i = 0; i < arcN; i++) {
      const a = Math.PI / 2 - ((i + 0.5) / arcN) * (Math.PI / 2);
      pts.push({ x: w / 2 - R + Math.cos(a) * R, z: d / 2 - R + Math.sin(a) * R, nx: Math.cos(a), nz: Math.sin(a) });
    }
  }
  if (sides.includes("right")) line(w / 2, d / 2 - R, w / 2, -d / 2, 1, 0);
  if (sides.includes("back")) line(w / 2, -d / 2, -w / 2, -d / 2, 0, -1);
  if (sides.includes("left")) line(-w / 2, -d / 2, -w / 2, d / 2, -1, 0);
  return pts;
}

function TowerTag({ y, id }: { y: number; id: string }) {
  const level = useExplorer((s) => s.level);
  if (level !== "tower") return null;
  return (
    <Html position={[0, y, 0]} center zIndexRange={[10, 0]} style={{ pointerEvents: "none" }}>
      <div className="tower-tag">{id}</div>
    </Html>
  );
}

/* ------------------------------------------------------------------ footprint from the key plan */

interface Part {
  kind: CoreKind | "flat";
  x: number;
  z: number;
  w: number;
  d: number;
  floors?: number[];
}

const partCache = new WeakMap<TowerT, Part[]>();
/** every rectangle of a typical floor (tower-local): flats + shared core */
function footprint(t: TowerT): Part[] {
  let p = partCache.get(t);
  if (!p) {
    p = [
      ...t.layout.slots.map((q) => {
        const o = unitOffset(t, q.pos);
        return { kind: "flat" as const, x: o.cx, z: o.cz, w: o.w, d: o.d };
      }),
      ...t.layout.core.map((c) => ({ kind: c.kind, floors: c.floors, ...coreRect(t, c.r) })),
    ];
    partCache.set(t, p);
  }
  return p;
}
/** the enclosed parts that make up the building mass (open refuge / terraces excluded) */
const solid = (t: TowerT) => footprint(t).filter((p) => p.kind !== "refuge" && p.kind !== "terrace");

/* ------------------------------------------------------------------ residential */

function ResidentialFloor({ t, f, state, night }: { t: TowerT; f: number; state: ShellState; night: boolean }) {
  const fh = t.floorHeight;
  const y = floorBaseY(t, f);
  const mats = residentialMats(f % 2, state, night);
  const refuge = footprint(t).filter((p) => p.kind === "refuge" && p.floors?.includes(f));
  return (
    <group position={[t.x, y, t.z]}>
      {solid(t).map((p, i) => (
        <mesh key={i} geometry={boxGeo} material={p.kind === "flat" ? mats : CORE_SHELL} position={[p.x, fh / 2, p.z]} scale={[p.w, fh, p.d]} castShadow receiveShadow userData={{ floor: f }} />
      ))}
      {/* refuge floors (7 & 12): an open, railed deck in the core */}
      {refuge.map((p, i) => (
        <group key={`r${i}`}>
          <mesh geometry={boxGeo} material={mat("#bfb8ab")} position={[p.x, 0.15, p.z]} scale={[p.w, 0.3, p.d]} receiveShadow userData={{ floor: f }} />
          <mesh geometry={boxGeo} material={mat("#bfb8ab")} position={[p.x, fh - 0.15, p.z]} scale={[p.w, 0.3, p.d]} castShadow userData={{ floor: f }} />
          <group position={[p.x, 0, p.z]}>
            <Rails w={p.w - 0.1} d={p.d - 0.1} y={1.1} />
          </group>
        </group>
      ))}
    </group>
  );
}
const CORE_SHELL = [mat("#cfc6b8", { rough: 0.85 }), mat("#cfc6b8", { rough: 0.85 }), mat("#5b4535"), mat("#5b4535"), mat("#cfc6b8", { rough: 0.85 }), mat("#cfc6b8", { rough: 0.85 })];
const RAIL = mat("#9aa2a8", { metal: 0.7, rough: 0.3 });
/** a steel handrail around a w × d rectangle */
function Rails({ w, d, y }: { w: number; d: number; y: number }) {
  return (
    <>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh geometry={boxGeo} material={RAIL} position={[0, y, (s * d) / 2]} scale={[w, 0.05, 0.05]} />
          <mesh geometry={boxGeo} material={RAIL} position={[(s * w) / 2, y, 0]} scale={[0.05, 0.05, d]} />
        </group>
      ))}
    </>
  );
}

function ResidentialFrame({ t, upTo, night }: { t: TowerT; upTo: number; night: boolean }) {
  // tan vertical frames & dark notches running the height of the tower on each flat's outer faces
  const tan = mat("#a8855f", { rough: 0.7 });
  const dark = mat("#2e241e", { rough: 0.9 });
  const h = upTo - t.lobbyHeight;
  const items = useMemo(() => {
    const out: { p: [number, number, number]; s: [number, number, number]; m: THREE.Material }[] = [];
    const { w: W, d: D } = plateSize(t);
    for (const p of footprint(t)) {
      if (p.kind !== "flat") continue;
      // faces that sit on the outside of the footprint
      if (Math.abs(p.z) + p.d / 2 > D / 2 - 0.6) {
        const sz = Math.sign(p.z) || 1;
        for (const fx of [-0.3, 0.2]) out.push({ p: [p.x + fx * p.w, 0, p.z + sz * (p.d / 2 + 0.25)], s: [0.6, 1, 0.5], m: tan });
        out.push({ p: [p.x - 0.05 * p.w, 0, p.z + sz * (p.d / 2 + 0.05)], s: [1.4, 1, 0.2], m: dark });
      }
      if (Math.abs(p.x) + p.w / 2 > W / 2 - 0.6) {
        const sx = Math.sign(p.x) || 1;
        out.push({ p: [p.x + sx * (p.w / 2 + 0.25), 0, p.z], s: [0.5, 1, 0.6], m: tan });
      }
    }
    return out;
  }, [t]);
  if (h <= 0) return null;
  const cy = t.lobbyHeight + h / 2;
  return (
    <group position={[t.x, 0, t.z]}>
      {items.map((it, i) => (
        <mesh key={i} geometry={boxGeo} material={it.m} position={[it.p[0], cy, it.p[2]]} scale={[it.s[0], h, it.s[2]]} castShadow />
      ))}
    </group>
  );
}

function ResidentialLobby({ t, night }: { t: TowerT; night: boolean }) {
  const { d } = plateSize(t);
  const glass = mat("#2a2d31", { metal: 0.5, rough: 0.2, emissive: "#ffd7a0", ei: night ? 0.8 : 0.12 });
  return (
    <group position={[t.x, 0, t.z]}>
      {/* stilt level: glazed lobby under the core, open parking under the flats */}
      {solid(t).map((p, i) =>
        p.kind === "flat" ? (
          <group key={i}>
            {[-1, 1].flatMap((sx) => [-1, 1].map((sz) => (
              <mesh key={`${sx}${sz}`} geometry={boxGeo} material={mat("#6d6259")} position={[p.x + sx * (p.w / 2 - 0.4), t.lobbyHeight / 2, p.z + sz * (p.d / 2 - 0.4)]} scale={[0.6, t.lobbyHeight, 0.6]} castShadow />
            )))}
          </group>
        ) : (
          <mesh key={i} geometry={boxGeo} material={glass} position={[p.x, t.lobbyHeight / 2, p.z]} scale={[p.w, t.lobbyHeight, p.d]} castShadow />
        ),
      )}
      <mesh geometry={boxGeo} material={mat("#4a3a2f")} position={[0, t.lobbyHeight - 0.2, d / 2 + 2.5]} scale={[10, 0.4, 5]} castShadow />
      <mesh geometry={boxGeo} material={mat("#c9a77f")} position={[0, t.lobbyHeight - 0.45, d / 2 + 2.5]} scale={[9.6, 0.1, 4.6]} />
      {[-4.6, 4.6].map((x) => (
        <mesh key={x} geometry={boxGeo} material={mat("#2e2a27")} position={[x, (t.lobbyHeight - 0.4) / 2, d / 2 + 4.8]} scale={[0.35, t.lobbyHeight - 0.4, 0.35]} />
      ))}
    </group>
  );
}

function ResidentialCrown({ t, night }: { t: TowerT; night: boolean }) {
  const h = towerHeight(t);
  const clad = mat("#7d5f48");
  const tan = mat("#a8855f");
  // lift machine room & overhead tank sit over the lifts and stairs
  const core = footprint(t).filter((p) => p.kind === "lift" || p.kind === "stair");
  const x0 = Math.min(...core.map((p) => p.x - p.w / 2)), x1 = Math.max(...core.map((p) => p.x + p.w / 2));
  const z0 = Math.min(...core.map((p) => p.z - p.d / 2)), z1 = Math.max(...core.map((p) => p.z + p.d / 2));
  return (
    <group position={[t.x, h, t.z]}>
      {solid(t).map((p, i) => (
        <group key={i}>
          <mesh geometry={boxGeo} material={mat("#4e3c30")} position={[p.x, 0.6, p.z]} scale={[p.w + 0.4, 1.2, p.d + 0.4]} castShadow />
          {p.kind === "flat" && <mesh geometry={boxGeo} material={mat("#8f8a82", { rough: 0.95 })} position={[p.x, 1.22, p.z]} scale={[p.w - 0.4, 0.05, p.d - 0.4]} />}
        </group>
      ))}
      <mesh geometry={boxGeo} material={clad} position={[(x0 + x1) / 2, 3.4, (z0 + z1) / 2]} scale={[x1 - x0 + 0.6, 4.4, z1 - z0 + 0.6]} castShadow />
      <mesh geometry={boxGeo} material={tan} position={[(x0 + x1) / 2, 5.8, (z0 + z1) / 2]} scale={[x1 - x0 + 1.2, 0.4, z1 - z0 + 1.2]} castShadow />
      <mesh geometry={boxGeo} material={mat("#6f6a64")} position={[(x0 + x1) / 2, 7.2, (z0 + z1) / 2]} scale={[(x1 - x0) * 0.7, 2.4, (z1 - z0) * 0.6]} castShadow />
      <TowerTag y={12} id={t.id} />
    </group>
  );
}

/* ------------------------------------------------------------------ commercial */

const COM_R = 9;
/** dense planter foliage: dark natural green with a leafy bump from the grass scan */
const FOLIAGE = realTri("leafy_grass", 0.8, "#7d9a62", { normalScale: 2.5 });
const FIN_COLORS = ["#3f342d", "#5a4636", "#6b4e3a", "#7d5c42", "#94704f", "#a8835f", "#2f2b29", "#6e5e52", "#8a4f35"];

function CommercialFins({ t, maxFloor }: { t: TowerT; maxFloor: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const { w, d } = plateSize(t);
  const fins = useMemo(() => {
    const r = rng(77);
    const pts = perimeter(w + 0.6, d + 0.6, COM_R + 0.3, 0.7, ["front", "right", "back", "left"]);
    const out: { m: THREE.Matrix4; c: THREE.Color; floor: number }[] = [];
    const q = new THREE.Quaternion();
    for (let f = 1; f < t.floors; f++) {
      const base = floorBaseY(t, f);
      const fh = t.floorHeight;
      for (const p of pts) {
        const roll = r();
        if (roll < 0.12) continue; // window gap
        const wide = roll > 0.9;
        const fw = wide ? 0.7 + r() * 0.5 : 0.14 + r() * 0.22;
        const fd = 0.25 + r() * 0.35;
        const full = r() > 0.35;
        const hh = full ? fh : fh * (0.45 + r() * 0.4);
        const y0 = full ? base : base + r() * (fh - hh);
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(p.nx, p.nz));
        const m = new THREE.Matrix4().compose(new THREE.Vector3(p.x + p.nx * fd * 0.5, y0 + hh / 2, p.z + p.nz * fd * 0.5), q, new THREE.Vector3(fw, hh, fd));
        out.push({ m, c: new THREE.Color(FIN_COLORS[Math.floor(r() * FIN_COLORS.length)]), floor: f });
      }
    }
    return out;
  }, [t, w, d]);
  const visible = useMemo(() => fins.filter((f) => f.floor < maxFloor), [fins, maxFloor]);

  useLayoutEffect(() => {
    const im = ref.current;
    if (!im) return;
    visible.forEach((f, i) => {
      im.setMatrixAt(i, f.m);
      im.setColorAt(i, f.c.clone().multiplyScalar(1.9)); // scanned timber texture is mid-grey; lift the tint
    });
    im.count = visible.length;
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
  }, [visible]);

  return (
    <instancedMesh ref={ref} args={[boxGeo, realTri("wood_floor", 2.2, "#ffffff", { rough: 0.85, normalScale: 0.6 }), fins.length]} position={[t.x, 0, t.z]} castShadow receiveShadow />
  );
}

function FacadePlanters({ t, maxFloor }: { t: TowerT; maxFloor: number }) {
  const { w, d } = plateSize(t);
  const items = useMemo(() => {
    const r = rng(9);
    const pts = perimeter(w + 1.2, d + 1.2, COM_R + 0.6, 2.2, ["front", "right", "left"]);
    const out: { p: [number, number, number]; ry: number; f: number }[] = [];
    for (let f = 2; f < t.floors; f++)
      for (const p of pts) if (r() < 0.07) out.push({ p: [p.x, floorBaseY(t, f) + 0.35, p.z], ry: Math.atan2(p.nx, p.nz), f });
    return out;
  }, [t, w, d]);
  return (
    <group position={[t.x, 0, t.z]}>
      {items
        .filter((i) => i.f < maxFloor)
        .map((i, k) => (
          <group key={k} position={i.p} rotation={[0, i.ry, 0]}>
            <mesh geometry={boxGeo} material={mat("#3a3330")} scale={[2.2, 0.5, 0.7]} />
            <mesh geometry={boxGeo} material={FOLIAGE} position={[0, 0.45, 0]} scale={[2.1, 0.5, 0.6]} />
          </group>
        ))}
    </group>
  );
}

function LedScreens({ t }: { t: TowerT }) {
  const [a, b] = useTexture([RENDERS.lawnCafe, RENDERS.poolDeck]);
  const { w, d } = plateSize(t);
  const ang = Math.PI / 4;
  const cx = w / 2 - COM_R + Math.cos(ang) * (COM_R + 1.3);
  const cz = d / 2 - COM_R + Math.sin(ang) * (COM_R + 1.3);
  const ry = Math.atan2(Math.cos(ang), Math.sin(ang));
  return (
    <group position={[t.x + cx, 0, t.z + cz]} rotation={[0, ry, 0]}>
      {[
        { y: floorBaseY(t, 4) + 1.9, tex: a },
        { y: floorBaseY(t, 2) + 1.9, tex: b },
      ].map((s, i) => (
        <group key={i} position={[0, s.y, 0]}>
          <mesh geometry={boxGeo} material={mat("#111")} position={[0, 0, -0.12]} scale={[7.4, 4.4, 0.2]} />
          <mesh>
            <planeGeometry args={[7, 4]} />
            <meshBasicMaterial map={s.tex} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function CommercialBuilding({ t, night, cut, showAbove, hoverFloor, towerLevel, dimAll, hoveredWhole }: { t: TowerT; night: boolean; cut: number | null; showAbove: boolean; hoverFloor: number | null; towerLevel: boolean; dimAll: boolean; hoveredWhole: boolean }) {
  const { w, d } = plateSize(t);
  const gh = t.groundHeight ?? 6;
  const H = towerHeight(t);
  const shellGeo = useMemo(() => extruded(w - 0.2, d - 0.2, COM_R), [w, d]);
  const slabGeo = useMemo(() => extruded(w + 0.4, d + 0.4, COM_R + 0.2), [w, d]);
  const canopyGeo = useMemo(() => extruded(w + 4, d + 4, COM_R + 2), [w, d]);
  const shopTex = useMemo(() => {
    const tx = storefront().clone();
    tx.repeat.set(1 / 44, -1); // extrude UVs are in metres (6 shops per 44 m); the side walls run v top-to-bottom, so flip
    tx.offset.set(0, 1);
    tx.needsUpdate = true;
    return tx;
  }, []);
  const signTex = useMemo(() => textTexture([{ text: "HIGHSTREET CBD", size: 120, weight: 800 }], 1400, 200), []);
  const planterPts = useMemo(() => perimeter(w + 3.2, d + 3.2, COM_R + 1.6, 1.6, ["front", "right"]), [w, d]);
  const maxFloor = cut === null || showAbove ? t.floors : cut;
  const groundVisible = cut === null || cut > 0 || showAbove;

  const state = (f: number): ShellState => (hoveredWhole || (towerLevel && hoverFloor === f) ? "hover" : dimAll ? "dim" : "normal");

  return (
    <group>
      {/* ground: double-height retail */}
      {groundVisible && cut !== 0 && (
        <group position={[t.x, 0, t.z]}>
          <mesh geometry={shellGeo} scale={[1, gh - 0.4, 1]} castShadow userData={{ floor: 0 }}>
            <meshStandardMaterial
              map={shopTex}
              emissiveMap={shopTex}
              emissive={state(0) === "hover" ? "#ffb84a" : "#ffffff"}
              emissiveIntensity={state(0) === "hover" ? 0.9 : night ? 0.85 : 0.1}
              color={state(0) === "hover" ? "#ffd27a" : "#ffffff"}
              roughness={0.15}
              metalness={0.2}
            />
          </mesh>
          {/* charcoal frame & columns */}
          {perimeter(w + 0.2, d + 0.2, COM_R + 0.1, 7.3, ["front", "right", "left"]).map((p, i) => (
            <mesh key={i} geometry={boxGeo} material={mat("#2b2c30", { rough: 0.5 })} position={[p.x, gh / 2, p.z]} rotation={[0, Math.atan2(p.nx, p.nz), 0]} scale={[0.9, gh, 0.6]} />
          ))}
          {/* canopy band with planters */}
          <mesh geometry={canopyGeo} material={mat("#6d6f73", { rough: 0.6 })} position={[0, gh - 0.4, 0]} scale={[1, 0.9, 1]} castShadow />
          {planterPts.map((p, i) => (
            <mesh key={i} geometry={boxGeo} material={FOLIAGE} position={[p.x, gh + 0.85, p.z]} rotation={[0, Math.atan2(p.nx, p.nz), 0]} scale={[1.4, 0.7, 0.8]} />
          ))}
          {/* corner signage */}
          <group position={[w / 2 - COM_R + Math.cos(Math.PI / 4) * (COM_R + 2.05), gh - 0.0, d / 2 - COM_R + Math.sin(Math.PI / 4) * (COM_R + 2.05)]} rotation={[0, Math.PI / 4, 0]}>
            <mesh position={[0, 0, 0.02]}>
              <planeGeometry args={[10, 1.4]} />
              <meshBasicMaterial map={signTex} transparent toneMapped={false} />
            </mesh>
          </group>
        </group>
      )}

      {/* upper floors */}
      {floorList(t)
        .filter((f) => f > 0 && f < maxFloor && f !== cut)
        .map((f) => (
          <group key={f} position={[t.x, floorBaseY(t, f), t.z]}>
            <mesh geometry={slabGeo} material={mat("#3d3c3c")} scale={[1, 0.3, 1]} receiveShadow />
            <mesh geometry={shellGeo} material={commercialMat(state(f), night)} position={[0, 0.3, 0]} scale={[1, t.floorHeight - 0.3, 1]} castShadow userData={{ floor: f }} />
          </group>
        ))}
      <CommercialFins t={t} maxFloor={maxFloor} />
      <FacadePlanters t={t} maxFloor={maxFloor} />

      {/* roof */}
      {maxFloor >= t.floors && (
        <group position={[t.x, H, t.z]}>
          <mesh geometry={slabGeo} material={mat("#4a4644")} scale={[1, 1.1, 1]} castShadow />
          <mesh geometry={boxGeo} material={mat("#5a5856")} position={[w * 0.12, 2.5, -d * 0.12]} scale={[w * 0.35, 3, d * 0.45]} castShadow />
          <mesh geometry={boxGeo} material={mat("#7a7674")} position={[w * 0.12, 4.2, -d * 0.12]} scale={[w * 0.25, 0.5, d * 0.3]} />
          <mesh geometry={boxGeo} material={mat("#a01f24")} position={[w * 0.06, 3.0, d * 0.11 + 0.02]} scale={[4, 2, 0.1]} />
          {/* cantilevered glass pavilion at the west end */}
          <mesh geometry={boxGeo} material={mat("#3a3a3c")} position={[-w / 2 + 9, 2.2, 0]} scale={[5, 3.4, 6]} castShadow />
          <group position={[-w / 2 + 5, 5.6, 0]}>
            <mesh geometry={boxGeo} material={mat("#22262b", { metal: 0.6, rough: 0.15, emissive: "#ffd7a0", ei: night ? 0.6 : 0.05 })} scale={[18, 4, 13]} castShadow />
            <mesh geometry={boxGeo} material={mat("#3a3330")} position={[0, 2.15, 0]} scale={[18.6, 0.4, 13.6]} />
            <mesh geometry={boxGeo} material={mat("#3a3330")} position={[0, -2.15, 0]} scale={[18.6, 0.4, 13.6]} />
            {Array.from({ length: 12 }).map((_, i) => (
              <mesh key={i} geometry={boxGeo} material={mat("#7d6a5a")} position={[-8.6 + i * 1.55, 0, 6.6]} scale={[0.12, 4, 0.2]} />
            ))}
          </group>
          <TowerTag y={16} id="A" />
        </group>
      )}
      {maxFloor >= t.floors && (
        <Suspense fallback={null}>
          <LedScreens t={t} />
        </Suspense>
      )}
    </group>
  );
}

/* ------------------------------------------------------------------ floor plate (cut-away) */

const STEEL = mat("#a7adb3", { metal: 0.85, rough: 0.25 });
const SHAFT = mat("#3b3f44", { rough: 0.7 });
const LOBBY_FLOOR = mat("#d9d2c6", { rough: 0.35 });
const STAIR = mat("#b9b2a6", { rough: 0.8 });

/** the shared core of a typical floor, traced from the key plan: lift lobby & passages, lifts, staircases, ducts, refuge / terrace */
function Core({ t, f, y, h }: { t: TowerT; f: number; y: number; h: number }) {
  const parts = footprint(t).filter((p) => p.kind !== "flat" && (!p.floors || p.floors.includes(f)));
  const lobbies = parts.filter((p) => p.kind === "lobby");
  return (
    <group position={[t.x, y, t.z]}>
      {parts.map((p, i) => {
        switch (p.kind) {
          case "lobby":
            return <mesh key={i} geometry={boxGeo} material={LOBBY_FLOOR} position={[p.x, 0.02, p.z]} scale={[p.w, 0.04, p.d]} receiveShadow />;
          case "lift": {
            // doors face the nearest lobby
            let best = lobbies[0], bd = Infinity;
            for (const l of lobbies) {
              const dd = Math.hypot(Math.max(Math.abs(p.x - l.x) - l.w / 2, 0), Math.max(Math.abs(p.z - l.z) - l.d / 2, 0));
              if (dd < bd) { bd = dd; best = l; }
            }
            const dx = best ? best.x - p.x : 0, dz = best ? best.z - p.z : 1;
            const alongX = Math.abs(dx) / (p.w || 1) > Math.abs(dz) / (p.d || 1);
            const ry = alongX ? (dx > 0 ? Math.PI / 2 : -Math.PI / 2) : dz > 0 ? 0 : Math.PI;
            const half = alongX ? p.w / 2 : p.d / 2;
            const span = alongX ? p.d : p.w;
            return (
              <group key={i} position={[p.x, 0, p.z]}>
                <mesh geometry={boxGeo} material={SHAFT} position={[0, h / 2, 0]} scale={[p.w - 0.05, h, p.d - 0.05]} castShadow />
                <group rotation={[0, ry, 0]}>
                  <mesh geometry={boxGeo} material={STEEL} position={[0, 1.05, half + 0.01]} scale={[Math.min(1.1, span * 0.7), 2.1, 0.04]} />
                  <mesh geometry={boxGeo} material={SHAFT} position={[0, 1.05, half + 0.035]} scale={[0.02, 2.1, 0.02]} />
                  <mesh geometry={boxGeo} material={mat("#e9e3d6", { emissive: "#ffe6b0", ei: 0.6 })} position={[Math.min(0.55, span * 0.35) + 0.18, 1.2, half + 0.03]} scale={[0.08, 0.16, 0.02]} />
                </group>
              </group>
            );
          }
          case "stair": {
            // two flights along the long side of the well, rising to the cut height
            const along = p.w >= p.d;
            const L = along ? p.w : p.d, Wd = along ? p.d : p.w;
            const n = 9, rise = Math.min(h, 1.6) / n;
            const steps = [];
            for (let k = 0; k < n; k++) {
              const u = -L / 2 + 0.6 + ((L - 1.2) * (k + 0.5)) / n;
              const v = -Wd / 4;
              steps.push(
                <mesh key={k} geometry={boxGeo} material={STAIR} position={along ? [u, (k + 1) * rise / 2, v] : [v, (k + 1) * rise / 2, u]} scale={along ? [(L - 1.2) / n + 0.01, (k + 1) * rise, Wd / 2 - 0.1] : [Wd / 2 - 0.1, (k + 1) * rise, (L - 1.2) / n + 0.01]} castShadow />,
              );
            }
            return (
              <group key={i} position={[p.x, 0, p.z]}>
                <mesh geometry={boxGeo} material={STAIR} position={[0, 0.03, 0]} scale={[p.w, 0.06, p.d]} receiveShadow />
                {steps}
                <mesh geometry={boxGeo} material={RAIL} position={along ? [0, 1.0, 0] : [0, 1.0, 0]} scale={along ? [L - 1.2, 0.05, 0.05] : [0.05, 0.05, L - 1.2]} />
              </group>
            );
          }
          case "duct":
            return <mesh key={i} geometry={boxGeo} material={mat("#8c8780", { rough: 0.9 })} position={[p.x, h / 2, p.z]} scale={[p.w, h, p.d]} castShadow />;
          case "refuge":
          case "terrace":
            return (
              <group key={i} position={[p.x, 0, p.z]}>
                <mesh geometry={boxGeo} material={p.kind === "terrace" ? mat("#8aa46b", { rough: 0.95 }) : mat("#cdc5b6")} position={[0, 0.04, 0]} scale={[p.w, 0.08, p.d]} receiveShadow />
                <Rails w={p.w} d={p.d} y={1.05} />
                <Html position={[0, 1.4, 0]} center zIndexRange={[15, 0]} style={{ pointerEvents: "none" }}>
                  <div className="core-tag">{p.kind === "terrace" ? "Terrace" : "Refuge area"}</div>
                </Html>
              </group>
            );
          default:
            return null;
        }
      })}
    </group>
  );
}

function FloorPlate({ t, f, night, showLabels, activePos }: { t: TowerT; f: number; night: boolean; showLabels: boolean; activePos: number | null }) {
  const { w, d } = plateSize(t);
  const y = floorBaseY(t, f);
  const units = unitsOnFloor(t, f);
  const hoverUnit = useExplorer((s) => s.hoverUnit);
  const setHoverUnit = useExplorer((s) => s.setHoverUnit);
  const goUnit = useExplorer((s) => s.goUnit);
  const level = useExplorer((s) => s.level);
  const view = useExplorer((s) => s.view);
  const roomId = useExplorer((s) => s.roomId);
  const coreH = t.use === "Commercial" ? floorHeightOf(t, f) - 0.3 : WALL_H;

  return (
    <group>
      {t.use === "Commercial" ? (
        <mesh geometry={boxGeo} material={mat("#3d3c3c")} position={[t.x, y - 0.15, t.z]} scale={[w + 0.5, 0.3, d + 0.5]} receiveShadow />
      ) : (
        solid(t).map((p, i) => <mesh key={i} geometry={boxGeo} material={mat("#e6dfd3")} position={[t.x + p.x, y - 0.15, t.z + p.z]} scale={[p.w + 0.5, 0.3, p.d + 0.5]} receiveShadow />)
      )}
      <Core t={t} f={f} y={y} h={coreH} />
      {units.map((u) => {
        const o = unitOffset(t, u.pos);
        const active = activePos === u.pos;
        const isWalk = level === "unit" && view !== "dollhouse";
        const furnished = level === "floor" || active;
        return (
          <group key={u.id}>
            <UnitInterior unit={u} furnished={furnished} detail={active || !u.type.commercial} ceiling={isWalk && active} night={night} highlightRoom={active && level === "unit" && view === "dollhouse" ? roomId : null} baked={isWalk && active} />
            {level === "floor" && (
              <group position={[t.x + o.x, y, t.z + o.z]} rotation={[0, o.rot, 0]} scale={[o.m, 1, 1]}>
                <mesh
                  geometry={boxGeo}
                  position={[u.type.width / 2, 1.5, u.type.depth / 2]}
                  scale={[u.type.width - 0.1, 3, u.type.depth - 0.1]}
                  onPointerOver={(e) => {
                    e.stopPropagation();
                    setHoverUnit(u.pos);
                    document.body.style.cursor = "pointer";
                  }}
                  onPointerOut={() => {
                    setHoverUnit(null);
                    document.body.style.cursor = "";
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (isClick(e)) {
                      document.body.style.cursor = "";
                      goUnit(u.pos);
                    }
                  }}
                >
                  <meshBasicMaterial color={STATUS_COLOR[u.status]} transparent opacity={hoverUnit === u.pos ? 0.28 : 0.0} depthWrite={false} />
                </mesh>
                {showLabels && (
                  <Html position={[u.type.width / 2, 4.2, u.type.depth / 2]} center zIndexRange={[20, 0]}>
                    <button className={`unit-tag ${hoverUnit === u.pos ? "is-hover" : ""}`} onClick={() => goUnit(u.pos)} onMouseEnter={() => setHoverUnit(u.pos)} onMouseLeave={() => setHoverUnit(null)}>
                      <span className="dot" style={{ background: STATUS_COLOR[u.status] }} />
                      <strong>{u.id}</strong>
                      <span>{u.type.short}</span>
                      <span className="muted">{u.status === "available" ? formatPrice(u.price) : u.status}</span>
                    </button>
                  </Html>
                )}
              </group>
            )}
          </group>
        );
      })}
    </group>
  );
}

/* ------------------------------------------------------------------ tower wrapper with interactions */

export function Tower({ t, night }: { t: TowerT; night: boolean }) {
  const level = useExplorer((s) => s.level);
  const towerId = useExplorer((s) => s.towerId);
  const floor = useExplorer((s) => s.floor);
  const unitPos = useExplorer((s) => s.unitPos);
  const view = useExplorer((s) => s.view);
  const hoverTower = useExplorer((s) => s.hoverTower);
  const hoverFloor = useExplorer((s) => s.hoverFloor);
  const preset = useExplorer((s) => s.preset);
  const setHoverTower = useExplorer((s) => s.setHoverTower);
  const setHoverFloor = useExplorer((s) => s.setHoverFloor);
  const goTower = useExplorer((s) => s.goTower);
  const goFloor = useExplorer((s) => s.goFloor);
  const [ptr, setPtr] = useState<THREE.Vector3 | null>(null);

  const selected = towerId === t.id;
  const floors = floorList(t);
  const cut = selected && (level === "floor" || level === "unit") ? floor : null;
  const showAbove = cut === null || (level === "unit" && view !== "dollhouse");
  const towerLevel = selected && level === "tower";
  const hoveredWhole = hoverTower === t.id && (level === "site" || !selected);
  const dimOthers = !selected && towerId !== null && level !== "site";
  const commercial = t.use === "Commercial";

  const onMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (level === "site" || (level === "tower" && !selected)) {
      setHoverTower(t.id);
      document.body.style.cursor = "pointer";
      return;
    }
    if (towerLevel) {
      const f = e.object.userData.floor;
      if (typeof f === "number") {
        setHoverFloor(f);
        setPtr(e.point.clone());
        document.body.style.cursor = "pointer";
      }
    }
  };
  const onOut = () => {
    if (hoverTower === t.id) setHoverTower(null);
    if (towerLevel) setHoverFloor(null);
    document.body.style.cursor = "";
  };
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (!isClick(e)) return;
    if (level === "unit" || level === "floor") return;
    e.stopPropagation();
    if (!selected || level === "site") {
      goTower(t.id);
      document.body.style.cursor = "";
      return;
    }
    const f = e.object.userData.floor;
    if (typeof f === "number") {
      document.body.style.cursor = "";
      goFloor(f);
    }
  };

  const maxShown = cut === null || showAbove ? Infinity : cut;

  return (
    <group>
      <group onPointerMove={onMove} onPointerOut={onOut} onClick={onClick}>
        {/* the shell is merged per material; checked often so a hover highlight shows straight away */}
        <StaticBatch every={0.1} quiet={0.35}>
        {commercial ? (
          <CommercialBuilding t={t} night={night} cut={cut} showAbove={showAbove} hoverFloor={hoverFloor} towerLevel={towerLevel} dimAll={dimOthers} hoveredWhole={hoveredWhole} />
        ) : (
          <>
            <ResidentialLobby t={t} night={night} />
            {floors.map((f) => {
              if (f === cut || f > maxShown) return null;
              const state: ShellState = hoveredWhole || (towerLevel && hoverFloor === f) ? "hover" : dimOthers ? "dim" : "normal";
              return <ResidentialFloor key={f} t={t} f={f} state={state} night={night} />;
            })}
            <ResidentialFrame t={t} upTo={cut === null || showAbove ? towerHeight(t) : floorBaseY(t, cut)} night={night} />
            {(cut === null || showAbove) && <ResidentialCrown t={t} night={night} />}
          </>
        )}
        </StaticBatch>
      </group>
      {cut !== null && <FloorPlate t={t} f={cut} night={night} showLabels={level === "floor"} activePos={unitPos} />}

      {level === "site" && preset === "aerial" && (
        <Html position={[t.x, towerHeight(t) + (commercial ? 22 : 18), t.z]} center zIndexRange={[30, 0]}>
          <button className={`tower-label ${hoveredWhole ? "is-hover" : ""}`} onClick={() => goTower(t.id)} onMouseEnter={() => setHoverTower(t.id)} onMouseLeave={() => setHoverTower(null)}>
            <strong>{t.name}</strong>
            <span>{commercial ? "Retail + Offices" : unitsOnFloor(t, 1)[0].type.short + (t.penthouseFrom ? " + Penthouse" : "")}</span>
          </button>
        </Html>
      )}
      {towerLevel && hoverFloor !== null && ptr && (
        <Html position={[ptr.x, ptr.y + 1.5, ptr.z]} center zIndexRange={[40, 0]} style={{ pointerEvents: "none" }}>
          <div className="res-card floor-card">
            <div className="flex items-start gap-4">
              <div>
                <p className="res-k">{commercial ? "Level" : "Floor"}</p>
                <p className="text-4xl font-extralight leading-none tabular-nums tracking-tight">{String(hoverFloor).padStart(2, "0")}</p>
              </div>
              <div className="pt-0.5">
                <p className="font-display text-lg leading-tight">{t.name}</p>
                <p className="text-[11px] text-white/70">
                  {unitCount(t)} {commercial ? "units" : "residences"} · {unitsOnFloor(t, hoverFloor)[0].type.short}
                </p>
                {(() => {
                  const free = unitsOnFloor(t, hoverFloor).filter((u) => u.status === "available").length;
                  return <p className={`res-pill ${free ? "" : "res-pill--sold"}`}>{free ? `${free} available · click to enter` : "Sold out"}</p>;
                })()}
              </div>
            </div>
          </div>
        </Html>
      )}
    </group>
  );
}
