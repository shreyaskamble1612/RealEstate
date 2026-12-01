"use client";
import { useMemo } from "react";
import * as THREE from "three";
import type { Unit } from "@/data/project";
import { unitOffset, floorBaseY, partyWalls } from "@/data/project";
import { computeWalls, WALL_H, WALL_T } from "./layout";
import { furnish } from "./furniture";
import { mat, glassMat, railGlassMat, boxGeo, cylGeo, sphGeo, FLOOR_COLORS } from "./materials";

interface Props {
  unit: Unit;
  furnished?: boolean;
  ceiling?: boolean;
  night?: boolean;
  highlightRoom?: string | null;
}

const WALL = "#f3efe8";

function WallPiece({ x, z, len, alongX, y, h, material }: { x: number; z: number; len: number; alongX: boolean; y: number; h: number; material: THREE.Material }) {
  return (
    <mesh geometry={boxGeo} material={material} position={[x, y + h / 2, z]} scale={alongX ? [len, h, WALL_T] : [WALL_T, h, len]} />
  );
}

export function UnitInterior({ unit, furnished = true, ceiling = false, night = false, highlightRoom }: Props) {
  const t = unit.type;
  const party = partyWalls(unit.tower, unit.pos);
  const segs = useMemo(() => computeWalls(t, party), [t, party.left, party.right]); // eslint-disable-line react-hooks/exhaustive-deps
  const items = useMemo(() => (furnished ? t.rooms.flatMap((r) => furnish(r)) : []), [t, furnished]);
  const o = unitOffset(unit.tower, unit.pos);
  const y = floorBaseY(unit.tower, unit.floor);
  const wallMat = mat(WALL, { rough: 0.95 });
  const sillMat = mat("#e6e0d6", { rough: 0.9 });
  const frameMat = mat("#3a3a3e", { metal: 0.6, rough: 0.4 });

  return (
    <group position={[unit.tower.x + o.x, y, unit.tower.z + o.z]} rotation={[0, o.rot, 0]}>
      {/* floors */}
      {t.rooms.map((r) => (
        <mesh
          key={r.id}
          geometry={boxGeo}
          material={mat(highlightRoom === r.id ? "#e8c77a" : FLOOR_COLORS[r.kind] ?? "#ccc", { rough: r.kind === "bath" || r.kind === "kitchen" ? 0.4 : 0.75 })}
          position={[r.x + r.w / 2, 0.02, r.z + r.d / 2]}
          scale={[r.w, 0.04, r.d]}
          receiveShadow
        />
      ))}
      {/* walls */}
      {segs.map((s, i) => {
        const alongX = s.z1 === s.z2;
        const len = alongX ? Math.abs(s.x2 - s.x1) : Math.abs(s.z2 - s.z1);
        const x = (s.x1 + s.x2) / 2 + s.nx * (WALL_T / 2);
        const z = (s.z1 + s.z2) / 2 + s.nz * (WALL_T / 2);
        if (s.kind === "solid") return <WallPiece key={i} x={x} z={z} len={len} alongX={alongX} y={0} h={WALL_H} material={wallMat} />;
        if (s.kind === "window")
          return (
            <group key={i}>
              <WallPiece x={x} z={z} len={len} alongX={alongX} y={0} h={0.45} material={sillMat} />
              <WallPiece x={x} z={z} len={len} alongX={alongX} y={0.45} h={2.05} material={glassMat} />
              <WallPiece x={x} z={z} len={len} alongX={alongX} y={2.5} h={0.06} material={frameMat} />
              <WallPiece x={x} z={z} len={len} alongX={alongX} y={2.56} h={WALL_H - 2.56} material={wallMat} />
            </group>
          );
        return (
          <group key={i}>
            <WallPiece x={x} z={z} len={len} alongX={alongX} y={0} h={1.1} material={railGlassMat} />
            <WallPiece x={x} z={z} len={len} alongX={alongX} y={1.08} h={0.05} material={frameMat} />
          </group>
        );
      })}
      {/* furniture */}
      {items.map((it, i) => (
        <mesh
          key={i}
          geometry={it.shape === "cyl" ? cylGeo : it.shape === "sph" ? sphGeo : boxGeo}
          material={mat(it.c, it.glow ? { emissive: it.c === "#0d0d10" ? "#1d2a3a" : "#ffd89a", ei: night ? 1.2 : 0.25 } : { rough: 0.7 })}
          position={it.p}
          scale={it.s}
          rotation={[0, it.ry ?? 0, 0]}
        />
      ))}
      {/* ceilings for walkthrough */}
      {ceiling &&
        t.rooms
          .filter((r) => r.kind !== "balcony")
          .map((r) => (
            <mesh key={`c-${r.id}`} geometry={boxGeo} material={mat("#fbfaf7", { rough: 1 })} position={[r.x + r.w / 2, WALL_H + 0.03, r.z + r.d / 2]} scale={[r.w, 0.06, r.d]} />
          ))}
      {ceiling && night && <pointLight position={[t.width / 2, 2.4, t.depth / 2]} intensity={25} distance={14} color="#ffd9a8" />}
    </group>
  );
}
