"use client";
import { Suspense, useEffect, useMemo } from "react";
import * as THREE from "three";
import type { Unit, RoomKind } from "@/data/project";
import { unitOffset, floorBaseY, partyWalls } from "@/data/project";
import { computeWalls, WALL_H, WALL_T } from "./layout";
import { furnish } from "./furniture";
import { mat, glassMat, railGlassMat, boxGeo, cylGeo, sphGeo, FLOOR_COLORS } from "./materials";
import { tiled } from "./interior/kit";
import { RoomFurniture, Openings } from "./interior/rooms";
import { StaticBatch } from "./batch";
import { BakedInterior, BakedObstacles, BakedShell, RoomHighlight } from "./BakedInterior";
import { bakedFor, type BakedFlat } from "../tour/tours";
import * as P from "./interior/pieces";

interface Props {
  unit: Unit;
  furnished?: boolean;
  /** full realistic furniture (otherwise light-weight blocks, used for far-away units) */
  detail?: boolean;
  ceiling?: boolean;
  night?: boolean;
  highlightRoom?: string | null;
  /** the selected flat: use its Blender-built interior if its type has one */
  baked?: boolean;
}

const WALL = "#e8dccb"; // warm beige emulsion, as in the reference interiors

const FLOOR_FINISH: Partial<Record<RoomKind, Parameters<typeof tiled>[0]>> = {
  living: "vitrified",
  foyer: "vitrified",
  kitchen: "vitrified",
  bedroom: "vitrified",
  master: "wood-floor",
  bath: "bath-floor",
  utility: "utility-floor",
  balcony: "balcony",
  office: "office-floor",
  cabin: "carpet",
  conference: "carpet",
  pantry: "office-floor",
  showroom: "vitrified",
  storage: "office-floor",
  dining: "vitrified",
  passage: "vitrified",
  walkin: "wood-floor",
};

function WallPiece({ x, z, len, alongX, y, h, material }: { x: number; z: number; len: number; alongX: boolean; y: number; h: number; material: THREE.Material }) {
  return <mesh geometry={boxGeo} material={material} position={[x, y + h / 2, z]} scale={alongX ? [len, h, WALL_T] : [WALL_T, h, len]} />;
}

export function UnitInterior(props: Props) {
  const { unit, furnished = true, detail = true, ceiling = false, night = false, highlightRoom, baked } = props;
  const flat = baked && furnished && detail ? bakedFor(unit.type.id) : null;
  if (!flat) return <CodedInterior {...props} />;
  const t = unit.type;
  const party = partyWalls(unit.tower, unit.pos);
  const segs = computeWalls(t, party);
  const o = unitOffset(unit.tower, unit.pos);
  const base = floorBaseY(unit.tower, unit.floor);
  const y = base < 0.2 ? base + 0.12 : base;
  const hl = highlightRoom ? t.rooms.find((r) => r.id === highlightRoom) : null;
  return (
    <group name={`interior-${unit.id}`} position={[unit.tower.x + o.x, y, unit.tower.z + o.z]} rotation={[0, o.rot, 0]} scale={[o.m, 1, 1]}>
      <BakedShell.Provider value={true}>
        {/* each part waits for its own files, so one slow download never holds back the rest */}
        <Suspense fallback={<DevNote m="shell loading" />}>
          <BakedInterior flat={flat} ceiling={ceiling} />
        </Suspense>
        {/* rooms Blender hasn't furnished keep their coded furniture; the walkthrough reads these boxes */}
        <group name="furniture">
          <Suspense fallback={<DevNote m="furniture loading" />}>
            {t.rooms
              .filter((r) => !flat.furnishedRooms.includes(r.id))
              .map((r) => (
                <RoomFurniture key={r.id} t={t} room={r} segs={segs} night={night} ceiling={ceiling} />
              ))}
          </Suspense>
          <BakedObstacles flat={flat} />
        </group>
        {/* interactive doors, balcony slider and curtains */}
        <Suspense fallback={<DevNote m="openings loading" />}>
          <Openings t={t} segs={segs} night={night} baked />
          <BakedOpenings flat={flat} typeId={t.id} />
        </Suspense>
        {hl && <RoomHighlight r={hl} />}
        {/* light for the coded pieces (the baked ones carry their own) */}
        <hemisphereLight args={["#ffe2bd", "#7a5a3e", night ? 0.55 : 0.5]} />
      </BakedShell.Provider>
    </group>
  );
}

function DevNote({ m }: { m: string }) {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") console.log("[baked]", m);
  }, [m]);
  return null;
}

function CodedInterior({ unit, furnished = true, detail = true, ceiling = false, night = false, highlightRoom }: Props) {
  const t = unit.type;
  const party = partyWalls(unit.tower, unit.pos);
  const segs = useMemo(() => computeWalls(t, party), [t, party.left, party.right]); // eslint-disable-line react-hooks/exhaustive-deps
  const items = useMemo(() => (furnished && !detail ? t.rooms.flatMap((r) => furnish(r)) : []), [t, furnished, detail]);
  const o = unitOffset(unit.tower, unit.pos);
  const base = floorBaseY(unit.tower, unit.floor);
  // ground-floor units sit on a slab just above the site lawn
  const y = base < 0.2 ? base + 0.12 : base;
  const wallMat = mat(WALL, { rough: 0.88 });
  const sillMat = mat("#e6e0d6", { rough: 0.9 });
  const frameMat = mat("#3a3a3e", { metal: 0.6, rough: 0.4 });

  return (
    <group name={`interior-${unit.id}`} position={[unit.tower.x + o.x, y, unit.tower.z + o.z]} rotation={[0, o.rot, 0]} scale={[o.m, 1, 1]}>
      <StaticBatch>
      {/* floors */}
      {t.rooms.map((r) => {
        const finish = FLOOR_FINISH[r.kind];
        const m =
          highlightRoom === r.id
            ? mat("#e8c77a", { rough: 0.6 })
            : detail && finish
              ? tiled(finish, r.w, r.d)
              : mat(FLOOR_COLORS[r.kind] ?? "#ccc", { rough: r.kind === "bath" || r.kind === "kitchen" ? 0.4 : 0.75 });
        return <mesh key={r.id} geometry={boxGeo} material={m} position={[r.x + r.w / 2, 0.02, r.z + r.d / 2]} scale={[r.w, 0.04, r.d]} receiveShadow />;
      })}
      {/* ducts & shafts from the real plan: closed, full height */}
      {t.plan?.voids.map((v, i) => (
        <mesh key={`void${i}`} geometry={boxGeo} material={wallMat} position={[v.x + v.w / 2, WALL_H / 2, v.z + v.d / 2]} scale={[v.w, WALL_H, v.d]} />
      ))}
      {/* skirting under solid walls */}
      {detail &&
        segs
          .filter((s) => s.kind === "solid")
          .map((s, i) => {
            const alongX = s.z1 === s.z2;
            const len = alongX ? Math.abs(s.x2 - s.x1) : Math.abs(s.z2 - s.z1);
            const x = (s.x1 + s.x2) / 2 + s.nx * (WALL_T + 0.006);
            const z = (s.z1 + s.z2) / 2 + s.nz * (WALL_T + 0.006);
            return <mesh key={`sk${i}`} geometry={boxGeo} material={mat("#f3f0ea", { rough: 0.35 })} position={[x, 0.08, z]} scale={alongX ? [len, 0.1, 0.012] : [0.012, 0.1, len]} />;
          })}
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
      {/* realistic furniture, fittings, doors & curtains */}
      {furnished && detail && (
        <>
          {/* every direct child of this group is one piece of furniture: the walkthrough reads their boxes to avoid them */}
          <group name="furniture">
            {t.rooms.map((r) => (
              <RoomFurniture key={r.id} t={t} room={r} segs={segs} night={night} ceiling={ceiling} />
            ))}
          </group>
          <Openings t={t} segs={segs} night={night} />
        </>
      )}
      {/* light-weight blocks for distant units */}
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
          .map((r) => <mesh key={`c-${r.id}`} geometry={boxGeo} material={mat("#f7f1e8", { rough: 1 })} position={[r.x + r.w / 2, WALL_H + 0.03, r.z + r.d / 2]} scale={[r.w, 0.06, r.d]} />)}
      {ceiling && <pointLight position={[t.width / 2, 2.5, t.depth / 2]} intensity={night ? 10 : 3} distance={14} color="#ffe2b8" />}
      {/* inside the flat: a warm fill so walls and wood read honey-toned, like lamp-lit show flats */}
      {ceiling && <hemisphereLight args={["#ffe2bd", "#7a5a3e", night ? 0.55 : 0.4]} />}
      </StaticBatch>
    </group>
  );
}

/** curtains and the balcony slider on the flat's real (Blender) windows; C or tap toggles the curtains as before */
function BakedOpenings({ flat, typeId }: { flat: BakedFlat; typeId: string }) {
  const s = flat.slider;
  return (
    <>
      {flat.curtains.map((c, i) => (
        <group key={i} position={[c.x, 0, c.z]} rotation={[0, c.ry, 0]}>
          <P.Curtains w={c.w} h={2.55} color={c.room === "mbr" ? "#e4ddd2" : "#efeae2"} cKey={`cu:${typeId}:${c.room}${i}`} />
        </group>
      ))}
      <group position={[s.x, 0, s.z]} rotation={[0, s.ry, 0]}>
        <P.SlidingDoor w={s.w} h={s.h} />
      </group>
    </>
  );
}
