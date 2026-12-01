"use client";
import { useEffect, useRef } from "react";
import { Canvas } from "@react-three/fiber";
import { CameraControls, Sky, Stars, AdaptiveDpr } from "@react-three/drei";
import { TOWERS, getUnit, towerHeight, floorBaseY, unitToWorld, plateSize } from "@/data/project";
import { useExplorer } from "./store";
import { Tower } from "./Tower";
import { Site } from "./Site";
import { livingRoom, mainBalcony, roomCenter } from "./layout";

const SUN = {
  day: { pos: [180, 260, 140] as [number, number, number], intensity: 2.6, ambient: 0.55, hemi: 0.6 },
  sunset: { pos: [-400, 60, 120] as [number, number, number], intensity: 1.9, ambient: 0.4, hemi: 0.45 },
  night: { pos: [-100, 200, -200] as [number, number, number], intensity: 0.25, ambient: 0.18, hemi: 0.15 },
};

export const PRESETS: Record<string, { pos: [number, number, number]; target: [number, number, number] }> = {
  aerial: { pos: [150, 150, 300], target: [-15, 12, 5] },
  front: { pos: [124, 7, 122], target: [60, 13, 70] },
  entrance: { pos: [6, 3.2, 128], target: [6, 6.5, 85] },
  driveway: { pos: [6, 2.4, 93], target: [4, 4, 35] },
  courtyard: { pos: [-35, 30, 4], target: [-34, 0, -34] },
  clubhouse: { pos: [40, 4, 46], target: [40, 5, 14] },
};

function CameraRig() {
  const ref = useRef<CameraControls>(null);
  const { level, towerId, floor, unitPos, view, roomId, preset } = useExplorer();

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const first = view === "walk" || view === "balcony";
    c.azimuthRotateSpeed = first ? -0.35 : 1;
    c.polarRotateSpeed = first ? -0.35 : 1;
    c.dollySpeed = first ? 0 : 1;
    c.truckSpeed = first ? 0 : 1;
    c.minDistance = first ? 0.05 : 4;
    c.maxDistance = first ? 0.5 : 1400;
    c.maxPolarAngle = first ? Math.PI * 0.85 : Math.PI * 0.48;
    c.smoothTime = 0.55;

    const t = TOWERS.find((x) => x.id === towerId);
    if (level === "site" || !t) {
      const pr = PRESETS[preset] ?? PRESETS.aerial;
      c.maxPolarAngle = preset === "aerial" ? Math.PI * 0.48 : Math.PI * 0.53;
      c.minDistance = preset === "aerial" ? 4 : 1;
      c.setLookAt(...pr.pos, ...pr.target, true);
      return;
    }
    const H = towerHeight(t);
    if (level === "tower") {
      const dist = Math.max(110, H * 2.1, plateSize(t).w * 1.5);
      c.setLookAt(t.x + dist * 0.55, H * 0.55 + 10, t.z + dist * 0.85, t.x - 12, H * 0.45, t.z, true);
      return;
    }
    if (level === "floor" && floor !== null) {
      const y = floorBaseY(t, floor);
      const pw = plateSize(t).w;
      c.setLookAt(t.x + 14, y + Math.max(42, pw * 0.75), t.z + Math.max(34, pw * 0.55), t.x, y, t.z, true);
      return;
    }
    if (level === "unit" && floor !== null && unitPos !== null) {
      const u = getUnit(t, floor, unitPos);
      const W = u.type.width, D = u.type.depth;
      const center = unitToWorld(u, W / 2, 0, D / 2);
      const outward = unitToWorld(u, W / 2, 0, D / 2 + 1);
      const ox = outward[0] - center[0], oz = outward[2] - center[2];
      if (view === "dollhouse") {
        c.setLookAt(center[0] + ox * 15 + oz * 6, center[1] + 24, center[2] + oz * 15 - ox * 6, center[0], center[1], center[2], true);
      } else if (view === "outside") {
        c.setLookAt(center[0] + ox * 48 + oz * 18, center[1] + 6, center[2] + oz * 48 - ox * 18, center[0], center[1] + 1.5, center[2], true);
      } else if (view === "walk") {
        const room = u.type.rooms.find((r) => r.id === roomId) ?? livingRoom(u.type);
        const rc = roomCenter(room);
        // stand near the corridor side looking toward the outside
        const eye = unitToWorld(u, rc.x, 1.6, Math.max(room.z + 0.8, rc.z - room.d * 0.25));
        const look = unitToWorld(u, rc.x, 1.6, Math.max(room.z + 0.8, rc.z - room.d * 0.25) + 0.15);
        c.setLookAt(...eye, ...look, true);
      } else if (view === "balcony") {
        const b = mainBalcony(u.type);
        const eye = unitToWorld(u, b.x + b.w / 2, 1.55, b.z + b.d - 0.35);
        const look = unitToWorld(u, b.x + b.w / 2, 1.53, b.z + b.d - 0.2);
        c.setLookAt(...eye, ...look, true);
      }
    }
  }, [level, towerId, floor, unitPos, view, roomId, preset]);

  return <CameraControls ref={ref} makeDefault />;
}

export default function Scene() {
  const time = useExplorer((s) => s.time);
  const night = time === "night";
  const sun = SUN[time];

  return (
    <Canvas
      shadows
      dpr={[1, 1.75]}
      camera={{ position: [420, 320, 520], fov: 45, near: 0.05, far: 6000 }}
      gl={{ antialias: true }}
      onPointerMissed={() => useExplorer.getState().setHoverTower(null)}
    >
      <AdaptiveDpr pixelated />
      {night ? (
        <>
          <color attach="background" args={["#0a0f1d"]} />
          <Stars radius={1500} depth={200} count={4000} factor={8} fade />
          <fog attach="fog" args={["#0a0f1d", 400, 2600]} />
        </>
      ) : (
        <>
          <Sky distance={4500} sunPosition={sun.pos} turbidity={time === "sunset" ? 8 : 4} rayleigh={time === "sunset" ? 3 : 1.2} mieCoefficient={0.006} mieDirectionalG={0.85} />
          <fog attach="fog" args={[time === "sunset" ? "#e7b48f" : "#d6dfe6", 450, 2600]} />
        </>
      )}
      <ambientLight intensity={sun.ambient} />
      <hemisphereLight args={[night ? "#2b3b66" : "#dfeaff", night ? "#1a1410" : "#8a7a5e", sun.hemi]} />
      <directionalLight
        position={sun.pos}
        intensity={sun.intensity}
        color={time === "sunset" ? "#ffb27a" : night ? "#9fb4ff" : "#fff6e8"}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-160}
        shadow-camera-right={160}
        shadow-camera-top={160}
        shadow-camera-bottom={-160}
        shadow-camera-near={10}
        shadow-camera-far={900}
        shadow-bias={-0.0005}
      />
      <Site night={night} />
      {TOWERS.map((t) => (
        <Tower key={t.id} t={t} night={night} />
      ))}
      <CameraRig />
    </Canvas>
  );
}
