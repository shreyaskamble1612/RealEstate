"use client";
import { Component, Suspense, useEffect, useRef, type ReactNode } from "react";
import * as THREE from "three";
import { Canvas, useThree, useFrame } from "@react-three/fiber";
import { realBearingOfModelDir, toReal } from "./world/geo";
import { CameraControls, Stars, Environment, useEnvironment } from "@react-three/drei";
import { EffectComposer, N8AO, Bloom, ToneMapping, Vignette, SMAA, HueSaturation, BrightnessContrast } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { TOWERS, getUnit, towerHeight, floorBaseY, unitToWorld, plateSize } from "@/data/project";
import { useShallow } from "zustand/react/shallow";
import { useExplorer } from "./store";
import { Tower } from "./Tower";
import { Site } from "./Site";
import { WalkController } from "./walk/WalkController";
import { livingRoom, mainBalcony, roomCenter } from "./layout";
import { useInsideBaked } from "./BakedInterior";

const SUN = {
  day: { pos: [180, 230, 160] as [number, number, number], intensity: 3.2, ambient: 0.02, hemi: 0.12, env: 0.9 },
  sunset: { pos: [-400, 70, 120] as [number, number, number], intensity: 2.6, ambient: 0.03, hemi: 0.12, env: 0.8 },
  night: { pos: [-100, 200, -200] as [number, number, number], intensity: 0.18, ambient: 0.08, hemi: 0.1, env: 0.35 },
};

export const PRESETS: Record<string, { pos: [number, number, number]; target: [number, number, number] }> = {
  aerial: { pos: [150, 150, 300], target: [-15, 12, 5] },
  front: { pos: [124, 7, 122], target: [60, 13, 70] },
  entrance: { pos: [6, 3.2, 128], target: [6, 6.5, 85] },
  // brochure driveway shot: over the IN lane towards the basement ramp & water-feature podium
  driveway: { pos: [3.5, 3.4, 94], target: [14, -1.2, 62] },
  commercialEntry: { pos: [124, 5.5, 66], target: [100, 2.5, 40] },
  courtyard: { pos: [-62, 42, 4], target: [-38, 0, -40] },
  // pool-night brochure shot: from the cascade end, across the water to the clubhouse
  clubhouse: { pos: [-57, 2.3, -55], target: [-28, 4.5, -22] },
};

/** publishes the camera's real-world compass heading & position for the compass HUD */
function HeadingTracker() {
  const camera = useThree((s) => s.camera);
  const dir = useRef(new THREE.Vector3());
  const last = useRef({ h: -999, x: 0, z: 0, t: 0 });
  useFrame((st) => {
    if (st.clock.elapsedTime - last.current.t < 0.12) return;
    last.current.t = st.clock.elapsedTime;
    camera.getWorldDirection(dir.current);
    const h = realBearingOfModelDir(dir.current.x, dir.current.z);
    const p = camera.position;
    const L = last.current;
    if (Math.abs(h - L.h) > 0.8 || Math.hypot(p.x - L.x, p.z - L.z) > 2) {
      L.h = h;
      L.x = p.x;
      L.z = p.z;
      useExplorer.getState().setCam(Math.round(h), toReal(p.x, p.z), p.y);
    }
  });
  return null;
}

function CameraRig() {
  const ref = useRef<CameraControls>(null);
  const { level, towerId, floor, unitPos, view, roomId, preset } = useExplorer(useShallow((s) => ({ level: s.level, towerId: s.towerId, floor: s.floor, unitPos: s.unitPos, view: s.view, roomId: s.roomId, preset: s.preset })));
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;

  // a wider lens when standing inside the home / on the balcony feels like being there
  useEffect(() => {
    const first = level === "unit" && (view === "walk" || view === "balcony");
    camera.fov = first ? 66 : 45;
    camera.updateProjectionMatrix();
  }, [camera, level, view]);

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
    // long, eased glides between views (camera-controls smooth-damps: fast start, soft landing)
    c.smoothTime = first ? 0.55 : 1.05;
    c.draggingSmoothTime = 0.18;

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

  // in walkthrough the first-person WalkController drives the camera 
  if (level === "unit" && view === "walk") return <WalkController />;
  return <CameraControls ref={ref} makeDefault />;
}

/** without a post chain the renderer itself must tone-map (otherwise the HDR scene washes out) */
function RendererToneMapping({ on }: { on: boolean }) {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    gl.toneMapping = on ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
    gl.toneMappingExposure = on ? 0.95 : 1;
  }, [gl, on]);
  return null;
}

/**
 * The sun never moves while you orbit, so the shadow map doesn't need re-rendering every frame:
 * refresh it about once a second (moving cars) and right after anything changes.
 */
function ShadowThrottle() {
  const gl = useThree((s) => s.gl);
  const { time, level, towerId, floor, unitPos } = useExplorer(useShallow((s) => ({ time: s.time, level: s.level, towerId: s.towerId, floor: s.floor, unitPos: s.unitPos })));
  const frames = useRef(0);
  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    frames.current = 0;
  }, [gl, time, level, towerId, floor, unitPos]);
  useFrame(() => {
    frames.current++;
    // a few quick refreshes while models stream in, then once a second for the moving traffic.
    // Inside a flat the street is far below, so after the furniture has settled the shadows stay put.
    const inside = level === "unit";
    if (frames.current < 240 ? frames.current % 15 === 0 : !inside && frames.current % 60 === 0) gl.shadowMap.needsUpdate = true;
  });
  return null;
}

/**
 * N8AO notices the glass in the scene and switches to "transparency aware" mode, which re-renders the whole
 * scene twice more every frame just for the glass panes (about half of all the frame's CPU time). AO behind
 * glass is invisible at these sizes, so keep it in plain opaque mode.
 */
const opaqueAO = (p: unknown) => {
  const ao = p as { autoDetectTransparency: boolean; configuration: { transparencyAware: boolean } } | null;
  if (!ao) return;
  ao.autoDetectTransparency = false;
  ao.configuration.transparencyAware = false;
};

/** dev only: exposes the renderer so draw calls / triangles can be measured from a script */
function DevStats() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") Object.assign(window, { __gl: gl, __scene: scene });
  }, [gl, scene]);
  return null;
}

/** load all three skies up front so switching day / sunset / night never has to wait */
/** the other skies download later, so they don't compete with the first view (16 MB of HDRIs) */
function PreloadSkies() {
  useEffect(() => {
    const id = window.setTimeout(() => {
      for (const t of ["day", "sunset", "night"]) useEnvironment.preload({ files: `/assets/hdri/${t}.hdr` });
    }, 20000);
    return () => window.clearTimeout(id);
  }, []);
  return null;
}

/** a sky that fails to download must not take the whole 3D view down: fall back to a flat sky colour */
class SkyGuard extends Component<{ children: ReactNode; fallback: ReactNode; resetKey: string }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidUpdate(prev: { resetKey: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.failed) this.setState({ failed: false });
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export default function Scene() {
  const time = useExplorer((s) => s.time);
  const level = useExplorer((s) => s.level);
  const night = time === "night";
  const sun = SUN[time];
  // inside a home the blue sky dome would tint shaded walls; swap most of it for warm bounce light
  const indoor = level === "unit";
  // full quality always (the slowdown was CPU-side, so dropping resolution/effects only blurred the image)
  const quality = 2 as number;
  // inside a Blender-baked flat the light and colour are already finished: no AO (it is baked, and the AO pass is
  // the most expensive step) and a neutral tone curve that keeps the baked colours as rendered
  const baked = useInsideBaked();

  return (
    <Canvas
      shadows
      dpr={[1, 1.75]}
      camera={{ position: [420, 320, 520], fov: 45, near: 0.1, far: 200000 }}
      gl={{ antialias: false, logarithmicDepthBuffer: true, toneMapping: THREE.NoToneMapping, stencil: false }}
      onPointerMissed={() => useExplorer.getState().setHoverTower(null)}
    >
      <ShadowThrottle />
      <DevStats />
      <PreloadSkies />
      {/* the sky loads in its own boundary: if it isn't ready yet, only the sky waits.
          Without it the whole scene (camera + walkthrough) remounts and jumps back to the start. */}
      <SkyGuard resetKey={time} fallback={<color attach="background" args={[night ? "#0a0f1d" : time === "sunset" ? "#e9b48f" : "#bcd3ea"]} />}>
      <Suspense fallback={null}>
        {night ? (
        <>
          <color attach="background" args={["#0a0f1d"]} />
          <Stars radius={1500} depth={200} count={4000} factor={8} fade />
          <fogExp2 attach="fog" args={["#0a0f1d", 0.00022]} />
        </>
      ) : (
        <>
          <Environment key={`bg${time}`} files={`/assets/hdri/${time}.hdr`} background backgroundIntensity={time === "sunset" ? 0.9 : 1} environmentIntensity={0} />
          <fogExp2 attach="fog" args={[time === "sunset" ? "#d9b49a" : "#c4d0da", 0.00005]} />
        </>
      )}
      {/* photographic sky HDRIs (Poly Haven, CC0) light every surface with real sky colour */}
        <Environment key={time} files={`/assets/hdri/${time}.hdr`} environmentIntensity={indoor ? sun.env * 0.45 : sun.env} />
      </Suspense>
      </SkyGuard>
      {indoor && <ambientLight intensity={night ? 0.35 : 0.75} color="#fff0de" />}
      {indoor && <hemisphereLight args={["#fff6ea", "#e9dccb", night ? 0.25 : 0.55]} />}
      <ambientLight intensity={sun.ambient} />
      <hemisphereLight args={[night ? "#2b3b66" : "#dfeaff", night ? "#1a1410" : "#8a7a5e", sun.hemi]} />
      <directionalLight
        position={sun.pos}
        intensity={sun.intensity}
        color={time === "sunset" ? "#ffad70" : night ? "#9fb4ff" : "#fff1dc"}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-normalBias={0.04}
        shadow-camera-left={-160}
        shadow-camera-right={160}
        shadow-camera-top={160}
        shadow-camera-bottom={-160}
        shadow-camera-near={10}
        shadow-camera-far={900}
        shadow-bias={-0.0005}
      />
      <Site night={night} time={time} />
      {TOWERS.map((t) => (
        <Tower key={t.id} t={t} night={night} />
      ))}
      <CameraRig />
      <HeadingTracker />
      {/* camera-like finishing: ambient occlusion in corners/contacts, gentle highlight bloom, filmic tone curve */}
      {/* camera-like finishing. Full: AO + bloom; medium: bloom only; low: no post at all (renderer tone-maps) */}
      {quality >= 2 && baked && (
        <EffectComposer key="baked" multisampling={0} enableNormalPass={false}>
          <Bloom mipmapBlur intensity={night ? 0.7 : 0.18} luminanceThreshold={night ? 0.7 : 1.1} luminanceSmoothing={0.2} />
          <ToneMapping mode={ToneMappingMode.NEUTRAL} />
          <SMAA />
        </EffectComposer>
      )}
      {quality >= 2 && !baked && (
        <EffectComposer key="hi" multisampling={0} enableNormalPass={false}>
          {/* indoors: a room-scale radius at full resolution. The town-scale half-res AO crawled and shimmered on the walls of narrow passages as you walked. */}
          {indoor ? (
            <N8AO ref={opaqueAO} aoRadius={0.6} distanceFalloff={0.6} intensity={night ? 1.0 : 1.6} quality="medium" />
          ) : (
            <N8AO ref={opaqueAO} aoRadius={2.2} distanceFalloff={1.2} intensity={night ? 1.2 : 2.2} quality="performance" halfRes />
          )}
          <Bloom mipmapBlur intensity={night ? 0.9 : 0.25} luminanceThreshold={night ? 0.6 : 1.1} luminanceSmoothing={0.2} />
          <HueSaturation saturation={night ? 0 : 0.08} />
          <BrightnessContrast brightness={-0.02} contrast={0.1} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
          <Vignette offset={0.3} darkness={0.45} />
          <SMAA />
        </EffectComposer>
      )}
      {quality === 1 && (
        <EffectComposer key="mid" multisampling={0} enableNormalPass={false}>
          <Bloom mipmapBlur intensity={night ? 0.9 : 0.25} luminanceThreshold={night ? 0.6 : 1.1} luminanceSmoothing={0.2} />
          <BrightnessContrast brightness={-0.02} contrast={0.1} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
          <SMAA />
        </EffectComposer>
      )}
      <RendererToneMapping on={quality === 0} />
    </Canvas>
  );
}
