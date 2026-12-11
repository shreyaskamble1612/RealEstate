"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { TOWERS, getUnit, unitOffset, partyWalls } from "@/data/project";
import { useExplorer } from "../store";
import { buildNav, collide, exitsOf, interiorBaseY, planPath, roomAt, type Box, type DoorLink } from "./nav";
import { roomSides } from "../layout";
import { bathLayout } from "../interior/rooms";
import { activate, nearestOpenable, openables } from "../interior/doors";

const EYE = 1.62;
const WALK = 2.1; // m/s (raised at the client's request; still eased so it glides)
const RUN = 3.8;

/* ------------------------------------------------------------------ arrow geometry (a flat chevron) */
const chevronGeo = (() => {
  const s = new THREE.Shape();
  s.moveTo(-0.32, -0.1);
  s.lineTo(0, 0.2);
  s.lineTo(0.32, -0.1);
  s.lineTo(0.32, -0.26);
  s.lineTo(0, 0.04);
  s.lineTo(-0.32, -0.26);
  s.closePath();
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2); // lie flat; tip points to -z
  g.rotateY(Math.PI); // tip points to +z
  return g;
})();
const ringGeo = new THREE.RingGeometry(0.2, 0.26, 40);
ringGeo.rotateX(-Math.PI / 2);
const dotGeo = new THREE.CircleGeometry(0.06, 24);
dotGeo.rotateX(-Math.PI / 2);
const discGeo = new THREE.CircleGeometry(0.42, 40);
discGeo.rotateX(-Math.PI / 2);

const gold = () => new THREE.MeshBasicMaterial({ color: "#f2c45c", transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false });

/** pulsing triple-chevron "go this way" marker at a doorway */
function DoorArrow({ link, label, onGo }: { link: DoorLink; label: string; onGo: () => void }) {
  const mats = useMemo(() => [gold(), gold(), gold()], []);
  const disc = useMemo(() => new THREE.MeshBasicMaterial({ color: "#111", transparent: true, opacity: 0.35, depthWrite: false }), []);
  const group = useRef<THREE.Group>(null);
  const [hover, setHover] = useState(false);
  // steady (a pulsing glow in every doorway read as a flickering light, worst in passages with many doors)
  useFrame(() => {
    mats.forEach((m, i) => (m.opacity = (hover ? 0.75 : 0.45) + i * 0.12));
    if (group.current) group.current.scale.setScalar(hover ? 1.18 : 1);
  });
  const x = link.x - link.nx * 0.75, z = link.z - link.nz * 0.75;
  const ry = Math.atan2(link.nx, link.nz);
  return (
    <group position={[x, 0.06, z]}>
      <group
        ref={group}
        rotation={[0, ry, 0]}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHover(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHover(false);
          document.body.style.cursor = "";
        }}
        onClick={(e) => {
          e.stopPropagation();
          onGo();
        }}
      >
        <mesh geometry={discGeo} material={disc} />
        {mats.map((m, i) => (
          <mesh key={i} geometry={chevronGeo} material={m} position={[0, 0.005 * i, -0.18 + i * 0.18]} />
        ))}
      </group>
      <Html position={[0, 0.55, 0]} center zIndexRange={[6, 0]} style={{ pointerEvents: "none" }}>
        <div className={`walk-tag ${hover ? "is-hover" : ""}`}>{label} ›</div>
      </Html>
    </group>
  );
}

export function WalkController() {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const towerId = useExplorer((s) => s.towerId);
  const floor = useExplorer((s) => s.floor);
  const unitPos = useExplorer((s) => s.unitPos);
  const roomId = useExplorer((s) => s.roomId);
  const setWalk = useExplorer((s) => s.setWalk);

  const t = TOWERS.find((x) => x.id === towerId)!;
  const unit = getUnit(t, floor!, unitPos!);
  const party = partyWalls(t, unit.pos);
  const nav = useMemo(() => buildNav(unit.type, party), [unit.type, party.left, party.right]); // eslint-disable-line react-hooks/exhaustive-deps
  const o = unitOffset(t, unit.pos);
  const baseY = interiorBaseY(unit);

  const st = useRef({ x: nav.entry.x, z: nav.entry.z, yaw: nav.entry.yaw, pitch: -0.06, vx: 0, vz: 0, bob: 0, path: [] as [number, number][], faceAtEnd: null as number | null, lastPub: 0, dest: null as [number, number] | null, stuck: 0, replans: 0 });
  const keys = useRef<Record<string, boolean>>({});
  const [room, setRoom] = useState<string | null>(roomAt(nav.t, nav.entry.x, nav.entry.z)?.id ?? null);
  const leafObjs = useRef<THREE.Object3D[]>([]);
  const reticle = useRef<THREE.Group>(null);
  const target = useRef<THREE.Group>(null);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") (window as unknown as { __walk?: unknown }).__walk = { st: st.current, nav };
  }, [nav]);

  // read furniture and open door leaves as real 3D boxes from the scene: furniture only shapes
  // click-to-walk routes (you can walk through it); door leaves block like walls
  // (again every 2 s, since scanned models stream in after the procedural stand-ins)
  useEffect(() => {
    const box = new THREE.Box3();
    const inv = new THREE.Matrix4();
    const read = () => {
      const root = scene.getObjectByName(`interior-${unit.id}`);
      if (!root) return;
      root.updateWorldMatrix(true, true);
      inv.copy(root.matrixWorld).invert();
      const out: Box[] = [];
      const leaves: Box[] = [];
      const add = (o: THREE.Object3D, to = out) => {
        box.setFromObject(o);
        if (box.isEmpty()) return;
        box.applyMatrix4(inv);
        if (box.min.y > 1.0 || box.max.y < 0.12) return; // ceiling fittings & wall art; rugs & mats
        if (Math.min(box.max.x - box.min.x, box.max.z - box.min.z) < 0.03) return; // wall tiles
        to.push([box.min.x, box.min.z, box.max.x, box.max.z]);
      };
      root.getObjectByName("furniture")?.children.forEach((o) => add(o));
      const objs: THREE.Object3D[] = [];
      root.traverse((o) => o.name === "door-leaf" && objs.push(o));
      leafObjs.current = objs;
      void leaves;
      nav.obstacles = out;
    };
    read();
    const id = window.setInterval(read, 2000);
    return () => window.clearInterval(id);
  }, [scene, unit.id, nav]);

  // arrive at the front door of the flat: outside it while it is still locked (tap the smart lock to get in)
  useEffect(() => {
    const s = st.current;
    const outside = useExplorer.getState().mainLocked;
    // outside the front door = 2.3 m back from it, against the facing direction
    s.x = nav.entry.x - (outside ? Math.sin(nav.entry.yaw) * 2.3 : 0);
    s.z = nav.entry.z - (outside ? Math.cos(nav.entry.yaw) * 2.3 : 0);
    s.yaw = nav.entry.yaw;
    s.pitch = -0.06;
    s.vx = s.vz = 0;
    s.path = [];
  }, [nav]);

  // room chosen from the plan / chips → walk there through the doors
  useEffect(() => {
    if (!roomId) return;
    const s = st.current;
    // asked for a room while still in the corridor: let ourselves in first
    const ex = useExplorer.getState();
    if (ex.mainLocked) {
      ex.unlockMain();
      for (const [k, it] of openables) if (it.kind === "main") ex.setDoor(k, true);
    }
    s.path = planPath(nav, s.x, s.z, roomId);
    s.dest = s.path[s.path.length - 1] ?? null;
    s.replans = 0;
    s.faceAtEnd = null;
    // bathrooms are entered at the doorway: once there, turn to frame the WC and basin
    const room = nav.t.rooms.find((r) => r.id === roomId);
    const end = s.path[s.path.length - 1];
    if (room?.kind === "bath" && end) {
      const L = bathLayout(room, roomSides(nav.t, room, nav.segs), !!nav.t.commercial);
      const onWall = (it: { side: string; along: number }): [number, number] =>
        it.side === "z0" ? [it.along, room.z] : it.side === "z1" ? [it.along, room.z + room.d] : it.side === "x0" ? [room.x, it.along] : [room.x + room.w, it.along];
      const pts = [onWall(L.wc), ...(L.vanity ? [onWall(L.vanity)] : [])];
      const fx = pts.reduce((n, p) => n + p[0], 0) / pts.length, fz = pts.reduce((n, p) => n + p[1], 0) / pts.length;
      s.faceAtEnd = Math.atan2(fx - end[0], fz - end[1]);
    }
  }, [roomId, nav]);

  // keyboard + drag-to-look
  useEffect(() => {
    const el = gl.domElement;
    const interact = () => {
      const k = nearestOpenable(camera.position);
      if (k) activate(k);
    };
    const MAP: Record<string, string> = { KeyW: "f", ArrowUp: "f", KeyS: "b", ArrowDown: "b", KeyA: "l", KeyD: "r", ArrowLeft: "tl", ArrowRight: "tr", ShiftLeft: "run", ShiftRight: "run" };
    const down = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT" || (e.target as HTMLElement)?.tagName === "TEXTAREA") return;
      if (e.code === "KeyC" && !e.repeat) {
        // all curtains of the room you are standing in: close them if any is open, otherwise open them all
        const ex = useExplorer.getState();
        const here = ex.walkRoom;
        const mine = [...openables].filter(([k, it]) => it.kind === "curtain" && here && k.endsWith(`:${here}` + k.slice(-2)));
        const shut = mine.some(([k]) => !ex.doorOpen[k]);
        mine.forEach(([k]) => ex.setDoor(k, shut));
        return;
      }
      if (e.code === "Escape") {
        useExplorer.getState().setView("dollhouse");
        return;
      }
      if (e.code === "KeyE" || e.code === "Space") {
        e.preventDefault();
        if (!e.repeat) interact();
        return;
      }
      const k = MAP[e.code];
      if (!k) return;
      keys.current[k] = true;
      if (e.code.startsWith("Arrow")) e.preventDefault();
    };
    const up = (e: KeyboardEvent) => {
      const k = MAP[e.code];
      if (k) keys.current[k] = false;
    };
    let drag: { x: number; y: number } | null = null;
    const pd = (e: PointerEvent) => {
      drag = { x: e.clientX, y: e.clientY };
    };
    const pm = (e: PointerEvent) => {
      if (!drag || !(e.buttons & 1)) return;
      const s = st.current;
      s.yaw += (e.clientX - drag.x) * 0.0042 * o.m;
      s.faceAtEnd = null;
      s.pitch = Math.max(-1.1, Math.min(0.9, s.pitch + (e.clientY - drag.y) * 0.0032));
      drag = { x: e.clientX, y: e.clientY };
    };
    const pu = () => {
      drag = null;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    el.addEventListener("pointerdown", pd);
    window.addEventListener("pointermove", pm);
    window.addEventListener("pointerup", pu);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      el.removeEventListener("pointerdown", pd);
      window.removeEventListener("pointermove", pm);
      window.removeEventListener("pointerup", pu);
      setWalk(null, null);
    };
  }, [gl, setWalk, o.m, camera]);

  /* unit-local → world */
  const M = o.M;
  const toWorld = (lx: number, ly: number, lz: number, out: THREE.Vector3) => out.set(t.x + o.x + M[0] * lx + M[1] * lz, baseY + ly, t.z + o.z + M[2] * lx + M[3] * lz);
  // in a mirrored flat a left turn on screen is a right turn in unit-local terms
  const mir = o.m;
  const tmp = useMemo(() => ({ eye: new THREE.Vector3(), look: new THREE.Vector3() }), []);

  const lb = useMemo(() => ({ box: new THREE.Box3(), inv: new THREE.Matrix4(), w: new THREE.Vector3() }), []);
  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const s = st.current;
    // door leaves swing, so their footprints are re-measured every frame; a shut door blocks its doorway
    const objs = leafObjs.current;
    if (objs.length) {
      const root = objs[0].parent && scene.getObjectByName(`interior-${unit.id}`);
      if (root) {
        lb.inv.copy(root.matrixWorld).invert();
        const leaves: Box[] = [];
        for (const o of objs) {
          lb.box.setFromObject(o);
          if (lb.box.isEmpty()) continue;
          lb.box.applyMatrix4(lb.inv);
          leaves.push([lb.box.min.x, lb.box.min.z, lb.box.max.x, lb.box.max.z]);
        }
        nav.leaves = leaves;
      }
    }
    // following a route: doors on the way open by themselves as you reach them (not the locked main door)
    if (s.path.length) {
      const ex = useExplorer.getState();
      for (const [key, it] of openables) {
        if (it.kind === "wardrobe" || it.kind === "curtain" || ex.doorOpen[key] || (it.kind === "main" && ex.mainLocked)) continue;
        it.obj.getWorldPosition(lb.w);
        if (Math.hypot(lb.w.x - camera.position.x, lb.w.z - camera.position.z) < 1.5 && Math.abs(lb.w.y - camera.position.y) < 2) ex.setDoor(key, true);
      }
    }
    const vk = useExplorer.getState().walkKeys;
    const k = (n: string) => keys.current[n] || vk[n];
    // turning
    if (k("tl") || k("tr")) s.faceAtEnd = null;
    if (k("tl")) s.yaw += 2.2 * dt * mir;
    if (k("tr")) s.yaw -= 2.2 * dt * mir;
    // desired velocity
    let wx = 0, wz = 0;
    const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
    const rx = -Math.cos(s.yaw), rz = Math.sin(s.yaw);
    const manual = k("f") || k("b") || k("l") || k("r");
    const speed = k("run") ? RUN : WALK;
    if (manual) {
      s.path = [];
      s.faceAtEnd = null;
      const fwd = (k("f") ? 1 : 0) - (k("b") ? 1 : 0);
      const side = ((k("r") ? 1 : 0) - (k("l") ? 1 : 0)) * mir;
      wx = fx * fwd + rx * side;
      wz = fz * fwd + rz * side;
      const L = Math.hypot(wx, wz) || 1;
      wx = (wx / L) * speed;
      wz = (wz / L) * speed;
    } else if (s.path.length) {
      const [tx, tz] = s.path[0];
      const dx = tx - s.x, dz = tz - s.z;
      const d = Math.hypot(dx, dz);
      const last = s.path.length === 1;
      if (d < (last ? 0.08 : 0.3)) {
        s.path.shift();
      } else {
        const v = Math.min(WALK, last ? d * 2.2 + 0.25 : WALK);
        wx = (dx / d) * v;
        wz = (dz / d) * v;
        // turn the head toward where we are walking
        const want = Math.atan2(dx, dz);
        let diff = want - s.yaw;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        s.yaw += diff * Math.min(1, dt * 3.2);
        s.pitch += (-0.06 - s.pitch) * Math.min(1, dt * 2);
      }
    } else if (s.faceAtEnd !== null) {
      // arrived: turn to look at what matters in the room, glancing a little down
      let diff = s.faceAtEnd - s.yaw;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      s.yaw += diff * Math.min(1, dt * 3);
      s.pitch += (-0.32 - s.pitch) * Math.min(1, dt * 2.5);
      if (Math.abs(diff) < 0.01) s.faceAtEnd = null;
    }
    // gentle ease in/out so starts, stops and corners glide rather than jerk
    const a = Math.min(1, dt * (manual || s.path.length ? 3.2 : 4));
    s.vx += (wx - s.vx) * a;
    s.vz += (wz - s.vz) * a;
    const px = s.x, pz = s.z;
    [s.x, s.z] = collide(nav, s.x + s.vx * dt, s.z + s.vz * dt);
    // following a route but not getting anywhere (furniture that loaded after the route was planned):
    // re-plan around it from here; give up on that leg after a few tries
    if (!manual && s.path.length && dt > 0) {
      s.stuck = Math.hypot(s.x - px, s.z - pz) / dt < 0.12 ? s.stuck + dt : 0;
      if (s.stuck > 0.6) {
        s.stuck = 0;
        const dest = s.dest;
        const to = dest && roomAt(nav.t, dest[0], dest[1]);
        if (dest && to && s.replans++ < 3) s.path = planPath(nav, s.x, s.z, to.id, dest);
        else s.path.shift();
      }
    }
    // smooth glide: no head bob or sway, the camera slides at a steady eye height
    const ex = s.x, ez = s.z;
    toWorld(ex, EYE, ez, tmp.eye);
    const cp = Math.cos(s.pitch);
    toWorld(ex + Math.sin(s.yaw) * cp, EYE + Math.sin(s.pitch), ez + Math.cos(s.yaw) * cp, tmp.look);
    camera.position.copy(tmp.eye);
    camera.lookAt(tmp.look);
    // publish where we are (plan marker, room name)
    if (state.clock.elapsedTime - s.lastPub > 0.1) {
      s.lastPub = state.clock.elapsedTime;
      const r = roomAt(nav.t, s.x, s.z)?.id ?? null;
      if (r !== room) setRoom(r);
      setWalk(r, { x: s.x, z: s.z, yaw: s.yaw });
    }
    if (target.current) {
      const end = s.path[s.path.length - 1];
      target.current.visible = !!end;
      if (end) target.current.position.set(end[0], 0.05, end[1]);
      target.current.rotation.y += dt * 1.5;
    }
  });

  const go = (pts: [number, number][]) => {
    st.current.path = pts;
    st.current.dest = pts[pts.length - 1] ?? null;
    st.current.replans = 0;
  };

  const onFloorMove = (e: ThreeEvent<PointerEvent>) => {
    if (!reticle.current) return;
    const p = e.object.worldToLocal(e.point.clone());
    reticle.current.position.set(p.x, 0.05, p.z);
    reticle.current.visible = true;
  };
  const onFloorClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 6) return; // that was a drag-to-look
    const p = e.object.worldToLocal(e.point.clone());
    const r = roomAt(nav.t, p.x, p.z);
    if (!r) return;
    const s = st.current;
    go(planPath(nav, s.x, s.z, r.id, [p.x, p.z]));
  };

  const exits = room ? exitsOf(nav, room) : [];
  const name = (id: string) => nav.t.rooms.find((r) => r.id === id)?.name ?? "";
  const reticleMat = useMemo(() => new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }), []);
  const targetMat = useMemo(() => new THREE.MeshBasicMaterial({ color: "#f2c45c", transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }), []);
  const floorMat = useMemo(() => new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }), []);

  return (
    <group position={[t.x + o.x, baseY, t.z + o.z]} rotation={[0, o.rot, 0]}>
      {/* invisible walkable floor that catches hover/click */}
      <mesh position={[nav.t.width / 2, 0.045, nav.t.depth / 2]} rotation={[-Math.PI / 2, 0, 0]} material={floorMat} onPointerMove={onFloorMove} onPointerOut={() => reticle.current && (reticle.current.visible = false)} onClick={onFloorClick}>
        <planeGeometry args={[nav.t.width, nav.t.depth]} />
      </mesh>
      {/* hover reticle (Street-View style) */}
      <group ref={reticle} visible={false}>
        <mesh geometry={ringGeo} material={reticleMat} />
        <mesh geometry={dotGeo} material={reticleMat} />
      </group>
      {/* destination marker */}
      <group ref={target} visible={false}>
        <mesh geometry={ringGeo} material={targetMat} scale={1.3} />
        <mesh geometry={dotGeo} material={targetMat} scale={1.5} />
      </group>
      {/* gold arrows at every doorway out of this room */}
      {exits.map((l) => (
        <DoorArrow key={`${l.x}${l.z}`} link={l} label={name(l.b)} onGo={() => go(planPath(nav, st.current.x, st.current.z, l.b))} />
      ))}
    </group>
  );
}
