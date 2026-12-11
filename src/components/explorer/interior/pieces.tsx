"use client";
/**
 * Furniture & fittings. Every piece is modelled at the origin with its FRONT facing +z and its back at -depth/2,
 * so it can be pushed against any wall with <At>.
 */
import * as THREE from "three";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { BakedShell } from "../BakedInterior";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { DYNAMIC } from "../batch";
import { Html } from "@react-three/drei";
import { useExplorer } from "../store";
import { activate, openables } from "./doors";
import { rng } from "../world/noise";
import { M, B, Cy, Sp, Tor, Plane, curtainGeo, frondGeo, type V3 } from "./kit";
import { Real } from "./models";
import { WardrobeBay } from "./luxury";

const DARK_WOOD = "#2f2520";
const OAK = "#7d6a5a"; // smoked oak
const WALNUT = "#4a3b31"; // dark smoked walnut, as in the reference interiors

/* ================================================================== living */

function SofaProc({ len = 2.2, color = "#e6dccb", accent = "#c9773e" }: { len?: number; color?: string; accent?: string }) {
  // low modern sofa: deep seat cushions on a recessed plinth, wide rounded arms, loose back cushions, throw cushions
  const D = 0.98;
  const fab = M.velvet(color);
  const n = len > 1.8 ? 3 : len > 1.2 ? 2 : 1;
  const arm = 0.2;
  const cw = (len - arm * 2) / n;
  return (
    <group>
      <B p={[0, 0.04, 0]} s={[len - 0.12, 0.08, D - 0.12]} m={M.wood("#4a3324")} />
      <B p={[0, 0.2, 0]} s={[len, 0.24, D]} r={0.05} m={fab} />
      <B p={[0, 0.5, -D / 2 + 0.1]} s={[len, 0.42, 0.2]} r={0.08} m={fab} />
      {[-1, 1].map((sx) => (
        <B key={sx} p={[sx * (len / 2 - arm / 2), 0.4, 0]} s={[arm, 0.42, D]} r={0.09} m={fab} />
      ))}
      {Array.from({ length: n }).map((_, i) => {
        const x = -len / 2 + arm + cw * (i + 0.5);
        return (
          <group key={i}>
            <B p={[x, 0.4, 0.08]} s={[cw - 0.02, 0.18, D - 0.3]} r={0.07} m={fab} />
            <B p={[x, 0.66, -D / 2 + 0.3]} s={[cw - 0.03, 0.46, 0.22]} r={0.1} m={fab} rot={[-0.14, 0, 0]} />
          </group>
        );
      })}
      <B p={[-len / 2 + arm + 0.26, 0.66, -0.12]} s={[0.44, 0.42, 0.13]} r={0.08} m={M.velvet(accent)} rot={[-0.28, 0.3, 0.04]} />
      <B p={[-len / 2 + arm + 0.62, 0.64, -0.1]} s={[0.4, 0.38, 0.12]} r={0.08} m={M.velvet("#e8c79a")} rot={[-0.28, 0.1, -0.05]} />
      <B p={[len / 2 - arm - 0.28, 0.66, -0.12]} s={[0.44, 0.42, 0.13]} r={0.08} m={M.velvet(accent)} rot={[-0.28, -0.3, -0.04]} />
      {/* folded throw over one arm */}
      <B p={[len / 2 - arm / 2, 0.62, 0.05]} s={[arm + 0.04, 0.03, 0.55]} r={0.012} m={M.fabric("#a4572e")} />
    </group>
  );
}

function CoffeeTableProc({ w = 1.1, d = 0.6 }: { w?: number; d?: number }) {
  const legs = M.blackMetal();
  return (
    <group>
      <B p={[0, 0.41, 0]} s={[w, 0.035, d]} r={0.012} m={M.marble()} />
      <B p={[0, 0.12, 0]} s={[w - 0.08, 0.02, d - 0.08]} m={M.wood(WALNUT)} />
      {[-1, 1].map((sx) => [-1, 1].map((sz) => <Cy key={`${sx}${sz}`} p={[sx * (w / 2 - 0.05), 0.2, sz * (d / 2 - 0.05)]} rt={0.012} h={0.4} m={legs} seg={8} />))}
      {/* books, vase, bowl */}
      <B p={[-w / 4, 0.44, 0.05]} s={[0.26, 0.03, 0.19]} m={M.plain("#2f4858")} rot={[0, 0.2, 0]} />
      <B p={[-w / 4, 0.47, 0.05]} s={[0.22, 0.025, 0.16]} m={M.plain("#c2703d")} rot={[0, 0.05, 0]} />
      <Cy p={[w / 4, 0.5, -0.05]} rt={0.04} rb={0.06} h={0.16} m={M.ceramic()} />
      <Cy p={[w / 4 - 0.18, 0.445, 0.1]} rt={0.09} rb={0.05} h={0.04} m={M.wood(OAK)} />
      <Sp p={[w / 4 - 0.18, 0.48, 0.1]} r={0.035} m={M.plain("#d6452f", 0.5)} />
      <Sp p={[w / 4 - 0.14, 0.48, 0.12]} r={0.035} m={M.plain("#e8b23a", 0.5)} />
    </group>
  );
}

export function Rug({ w, d, v = 0 }: { w: number; d: number; v?: number }) {
  return <B p={[0, 0.006, 0]} s={[w, 0.01, d]} m={M.rug(v)} />;
}

export function TVUnit({ w = 2.2, night }: { w?: number; night: boolean }) {
  const cw = Math.min(w * 0.85, 2);
  const slab = Math.min(w * 0.55, 1.7);
  const n = Math.floor((w - slab) / 2 / 0.07);
  const fw = n ? (w - slab) / 2 / n : 0;
  const walnut = M.wood("#6b4a33");
  return (
    <group>
      {/* fluted walnut either side of a book-matched marble slab */}
      <B p={[0, 1.3, -0.215]} s={[w, 2.6, 0.03]} m={M.wood("#4a3324")} />
      {[-1, 1].map((k) =>
        Array.from({ length: n }, (_, i) => <B key={`${k}${i}`} p={[k * (slab / 2 + fw * (i + 0.5)), 1.3, -0.195]} s={[fw * 0.62, 2.6, 0.022]} r={0.007} m={walnut} />),
      )}
      <B p={[0, 1.3, -0.19]} s={[slab, 2.6, 0.03]} m={M.marble()} />
      {/* concealed LED behind the slab edges and under the console */}
      {[-1, 1].map((k) => (
        <B key={`l${k}`} p={[k * (slab / 2 + 0.012), 1.3, -0.17]} s={[0.015, 2.5, 0.01]} m={M.led()} />
      ))}
      {/* floating walnut console */}
      <B p={[0, 0.36, -0.02]} s={[cw, 0.3, 0.42]} r={0.012} m={walnut} />
      {[0, 1, 2].map((i) => {
        const x = -cw / 2 + (cw / 3) * (i + 0.5);
        return (
          <group key={i}>
            <B p={[x, 0.36, 0.193]} s={[cw / 3 - 0.012, 0.27, 0.008]} m={M.wood("#5a3e2b")} />
            <B p={[x, 0.36, 0.2]} s={[0.16, 0.01, 0.012]} m={M.brass()} />
          </group>
        );
      })}
      <B p={[0, 0.2, -0.02]} s={[cw - 0.1, 0.012, 0.36]} m={M.led()} />
      {/* 65" TV */}
      <B p={[0, 1.36, -0.16]} s={[1.46, 0.84, 0.03]} r={0.008} m={M.blackGlass()} />
      <Plane p={[0, 1.36, -0.144]} w={1.42} h={0.8} m={M.screen(0, night)} />
      {/* decor */}
      <group position={[0, 0.51, 0]}>
        <Decor w={cw * 0.7} />
      </group>
      <PottedPlant kind="snake" size={0.55} p={[cw / 2 - 0.15, 0.51, 0]} />
    </group>
  );
}

export function WallArt({ w = 1.0, h = 0.7, v = 0 }: { w?: number; h?: number; v?: number }) {
  return (
    <group>
      <B p={[0, 0, 0]} s={[w + 0.06, h + 0.06, 0.03]} m={M.wood("#2b221c")} />
      <Plane p={[0, 0, 0.0155]} w={w} h={h} m={M.art(v)} />
    </group>
  );
}

/* ================================================================== dining */

function DiningChairProc({ fabric = "#e4d8c6" }: { fabric?: string }) {
  // upholstered chair with a rounded back on slim walnut legs
  const w = M.wood("#5a3e2b");
  const f = M.velvet(fabric);
  return (
    <group>
      {[-1, 1].map((sx) => [-1, 1].map((sz) => <B key={`${sx}${sz}`} p={[sx * 0.18, 0.22, sz * 0.18]} s={[0.032, 0.44, 0.032]} r={0.01} m={w} />))}
      <B p={[0, 0.48, 0.01]} s={[0.46, 0.09, 0.46]} r={0.04} m={f} />
      <B p={[0, 0.8, -0.2]} s={[0.46, 0.5, 0.07]} r={0.035} m={f} rot={[-0.1, 0, 0]} />
    </group>
  );
}

export function DiningSet({ seats = 6, night }: { seats?: 4 | 6; night: boolean }) {
  const len = seats === 6 ? 1.8 : 1.3;
  const w = M.wood("#5a3e2b");
  const side = seats === 6 ? [-0.55, 0, 0.55] : [-0.33, 0.33];
  return (
    <group>
      <B p={[0, 0.75, 0]} s={[len, 0.045, 0.92]} r={0.012} m={M.marble()} />
      <B p={[0, 0.69, 0]} s={[len - 0.14, 0.08, 0.8]} m={w} />
      {/* two solid walnut panel legs, set in from the ends */}
      {[-1, 1].map((sx) => (
        <B key={sx} p={[sx * (len / 2 - 0.22), 0.36, 0]} s={[0.09, 0.66, 0.62]} r={0.02} m={w} />
      ))}
      {/* velvet dining chairs (scanned, recoloured greige) */}
      {side.map((x) => (
        <group key={x}>
          <group position={[x, 0, -0.66]}>
            <VelvetChair color="#cdbb9f" />
          </group>
          <group position={[x, 0, 0.66]} rotation={[0, Math.PI, 0]}>
            <VelvetChair color="#cdbb9f" />
          </group>
        </group>
      ))}
      {/* linen runner and a ceramic centrepiece */}
      <B p={[0, 0.775, 0]} s={[len * 0.72, 0.004, 0.32]} m={M.fabric("#b8865b")} />
      <group position={[0, 0.777, 0]}>
        <Real id="ceramic_vase_03" w={0.18} h={0.26} d={0.18} />
      </group>
      {side.map((x) => (
        <group key={`g${x}`}>
          <Cy p={[x, 0.83, -0.3]} rt={0.035} rb={0.03} h={0.11} m={M.glass()} />
          <Cy p={[x, 0.83, 0.3]} rt={0.035} rb={0.03} h={0.11} m={M.glass()} />
        </group>
      ))}
      {/* brass ring chandelier */}
      <group position={[0, 1.95, 0]}>
        <Tor p={[0, 0, 0]} R={Math.min(0.55, len * 0.3)} t={0.022} m={M.brass()} rot={[Math.PI / 2, 0, 0]} />
        <Tor p={[0, -0.02, 0]} R={Math.min(0.55, len * 0.3) - 0.03} t={0.012} m={M.lamp(night, "#ffe2b0")} rot={[Math.PI / 2, 0, 0]} />
        {[0, 1, 2].map((i) => {
          const a = (i * Math.PI * 2) / 3, R = Math.min(0.55, len * 0.3);
          return <Cy key={i} p={[Math.cos(a) * R * 0.98, 0.475, Math.sin(a) * R * 0.98]} rt={0.003} h={0.95} m={M.brass()} seg={4} />;
        })}
      </group>
    </group>
  );
}

/* ================================================================== bedroom */

export function Bed({ w = 1.8, len = 2.05, duvet = "#efe9df" }: { w?: number; len?: number; duvet?: string }) {
  const frame = M.velvet("#cdbba2");
  const white = M.fabric("#f4f1ec");
  const hbW = w + 0.3;
  const ch = Math.max(5, Math.round(hbW / 0.19));
  const cw = hbW / ch;
  return (
    <group>
      {/* upholstered base on a recessed plinth */}
      <B p={[0, 0.05, 0.02]} s={[w - 0.1, 0.1, len - 0.12]} m={M.blackMetal()} />
      <B p={[0, 0.22, 0]} s={[w + 0.1, 0.26, len + 0.06]} r={0.05} m={frame} />
      <B p={[0, 0.44, 0.02]} s={[w - 0.02, 0.22, len - 0.04]} r={0.07} m={white} />
      {/* duvet, folded back at the head, with a throw across the foot */}
      <B p={[0, 0.57, 0.2]} s={[w + 0.04, 0.08, len * 0.72]} r={0.04} m={M.fabric(duvet)} />
      {[-1, 1].map((k) => (
        <B key={k} p={[k * (w / 2 + 0.02), 0.44, 0.2]} s={[0.035, 0.28, len * 0.72]} r={0.015} m={M.fabric(duvet)} />
      ))}
      <B p={[0, 0.62, -len / 2 + 0.62]} s={[w + 0.05, 0.05, 0.3]} r={0.025} m={M.fabric(duvet)} />
      <B p={[0, 0.62, len / 2 - 0.32]} s={[w + 0.12, 0.045, 0.5]} r={0.02} m={M.velvet("#a4572e")} />
      {/* pillows: sleeping pair, euro shams, a bolster */}
      {[-1, 1].map((k) => (
        <group key={`p${k}`}>
          <B p={[(k * w) / 4.1, 0.78, -len / 2 + 0.18]} s={[w / 2 - 0.08, 0.5, 0.16]} r={0.07} m={M.fabric("#e7ddcd")} rot={[-0.22, 0, 0]} />
          <B p={[(k * w) / 4.1, 0.65, -len / 2 + 0.36]} s={[w / 2 - 0.12, 0.17, 0.42]} r={0.07} m={white} rot={[-0.4, 0, 0]} />
        </group>
      ))}
      <Cy p={[0, 0.66, -len / 2 + 0.6]} rt={0.09} h={Math.min(0.9, w * 0.5)} m={M.velvet("#b9774a")} rot={[0, 0, Math.PI / 2]} seg={16} />
      {/* tall channel-tufted headboard */}
      <B p={[0, 0.7, -len / 2 - 0.09]} s={[hbW, 1.4, 0.06]} m={frame} />
      {Array.from({ length: ch }, (_, i) => (
        <B key={`c${i}`} p={[-hbW / 2 + cw * (i + 0.5), 0.72, -len / 2 - 0.03]} s={[cw - 0.012, 1.34, 0.09]} r={0.04} m={frame} />
      ))}
    </group>
  );
}

function NightstandProc({ night }: { night: boolean }) {
  const body = M.wood("#5a3e2b");
  return (
    <group>
      <B p={[0, 0.3, 0]} s={[0.48, 0.42, 0.4]} r={0.02} m={body} />
      {[0.19, 0.38].map((y) => (
        <group key={y}>
          <B p={[0, y, 0.201]} s={[0.44, 0.17, 0.006]} m={M.wood("#6b4a33")} />
          <B p={[0, y, 0.21]} s={[0.14, 0.01, 0.012]} m={M.brass()} />
        </group>
      ))}
      {[-1, 1].map((sx) => [-1, 1].map((sz) => <B key={`${sx}${sz}`} p={[sx * 0.2, 0.045, sz * 0.16]} s={[0.025, 0.09, 0.025]} m={M.brass()} />))}
      <Cy p={[-0.06, 0.6, -0.03]} rt={0.05} rb={0.07} h={0.18} m={M.ceramic()} />
      <Cy p={[-0.06, 0.78, -0.03]} rt={0.1} rb={0.14} h={0.2} m={M.shade(night)} open />
      <B p={[0.13, 0.525, 0.06]} s={[0.14, 0.03, 0.2]} m={M.plain("#2f4858")} rot={[0, 0.25, 0]} />
    </group>
  );
}

/** one wardrobe shutter on its hinge; swings out when `open` (eased) */
function Shutter({ hingeX, side, pw, open, children }: { hingeX: number; side: 1 | -1; pw: number; open: boolean; children: React.ReactNode }) {
  const g = useRef<THREE.Group>(null);
  const a = useRef(0);
  useFrame((_, dt) => {
    const t = open ? 1.75 : 0;
    const d = t - a.current;
    if (Math.abs(d) < 1e-3 || !g.current) return;
    a.current += Math.sign(d) * Math.min(Math.abs(d), Math.max(0.02, Math.abs(d) * 5) * Math.min(dt, 0.05));
    g.current.rotation.y = -side * a.current;
  });
  return (
    <group ref={g} position={[hingeX, 0, 0.3]} userData={DYNAMIC}>
      <group position={[side * (pw / 2), 0, -0.3]}>{children}</group>
    </group>
  );
}

/**
 * Wardrobe: walnut carcass, lit bays with hanging clothes and folded stacks, bronze-glass and veneer shutters.
 * In the walkthrough, tapping it (or E nearby) swings every shutter open; tap again to close.
 */
export function Wardrobe({ w = 1.8, color = "#5a3e2b", night = false, wKey }: { w?: number; color?: string; night?: boolean; wKey?: string }) {
  const n = Math.max(2, Math.round(w / 0.55));
  const pw = w / n;
  const body = M.wood(color);
  const anchor = useRef<THREE.Group>(null);
  const walk = useExplorer((st) => st.view === "walk");
  const isOpen = useExplorer((st) => (wKey ? !!st.doorOpen[wKey] : false));
  const interactive = walk && !!wKey;
  useEffect(() => {
    if (!wKey || !anchor.current) return;
    openables.set(wKey, { obj: anchor.current, kind: "wardrobe" });
    return () => void openables.delete(wKey);
  }, [wKey]);
  return (
    <group
      onClick={(e) => {
        if (!interactive || e.delta > 6) return;
        e.stopPropagation();
        activate(wKey!);
      }}
      onPointerOver={(e) => {
        if (!interactive) return;
        e.stopPropagation();
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => (document.body.style.cursor = "")}
    >
      <group ref={anchor} position={[0, 1.1, 0.6]} />
      <B p={[0, 1.15, -0.28]} s={[w, 2.3, 0.04]} m={body} />
      {[-1, 1].map((k) => (
        <B key={k} p={[(k * w) / 2 - k * 0.015, 1.15, 0]} s={[0.03, 2.3, 0.6]} m={body} />
      ))}
      <B p={[0, 2.285, 0]} s={[w, 0.03, 0.6]} m={body} />
      <B p={[0, 0.05, 0]} s={[w, 0.1, 0.6]} m={body} />
      {Array.from({ length: n }).map((_, i) => {
        const x = -w / 2 + pw * (i + 0.5);
        const glass = n > 2 ? i % 2 === 1 : i === 0;
        // shutters open in pairs from the middle of each pair: even ones hinge on their left edge, odd on their right
        const side: 1 | -1 = i % 2 === 0 ? 1 : -1;
        const hingeX = side > 0 ? x - pw / 2 + 0.004 : x + pw / 2 - 0.004;
        return (
          <group key={i}>
            {/* every bay is fitted out inside (seen through bronze glass, or when the shutters open) */}
            <group position={[x, 0, 0]}>
              <WardrobeBay w={pw - 0.04} night={night} seed={i} />
            </group>
            <Shutter hingeX={hingeX} side={side} pw={pw} open={interactive && isOpen}>
              {/* shutter: bronze glass in a slim walnut frame, or solid veneer, with a brass pull */}
              <B p={[0, 1.17, 0.29]} s={[pw - 0.008, 2.22, 0.02]} m={glass ? M.bronzeGlass() : body} />
              {glass && [-1, 1].map((k) => <B key={k} p={[(k * (pw - 0.04)) / 2, 1.17, 0.3]} s={[0.03, 2.22, 0.025]} m={M.wood("#4a3324")} />)}
              <B p={[side * (pw / 2 - 0.05), 1.1, 0.315]} s={[0.014, 0.9, 0.02]} m={M.brass()} />
            </Shutter>
          </group>
        );
      })}
      {interactive && !isOpen && (
        <WardrobeHint />
      )}
    </group>
  );
}

/** "tap to open" label over a wardrobe, only when the walker is close */
function WardrobeHint() {
  const g = useRef<THREE.Group>(null);
  const [near, setNear] = useState(false);
  const p = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }) => {
    if (!g.current) return;
    g.current.getWorldPosition(p);
    const n = Math.hypot(camera.position.x - p.x, camera.position.z - p.z) < 2.6 && Math.abs(camera.position.y - p.y) < 2;
    if (n !== near) setNear(n);
  });
  return (
    <group ref={g} position={[0, 1.55, 0.35]}>
      {near && (
        <Html center zIndexRange={[7, 0]} style={{ pointerEvents: "none" }}>
          <div className="walk-tag door-tag">Tap or press E to open wardrobe</div>
        </Html>
      )}
    </group>
  );
}

export function StudyDesk({ night, w = 1.2 }: { night: boolean; w?: number }) {
  const top = M.wood(OAK);
  return (
    <group>
      <B p={[0, 0.74, 0]} s={[w, 0.035, 0.55]} m={top} />
      <B p={[-w / 2 + 0.02, 0.37, 0]} s={[0.03, 0.74, 0.55]} m={top} />
      <B p={[w / 2 - 0.2, 0.37, 0]} s={[0.38, 0.74, 0.53]} m={M.lam("#ece6db")} />
      {[0.2, 0.45].map((y) => (
        <B key={y} p={[w / 2 - 0.2, y, 0.27]} s={[0.12, 0.012, 0.012]} m={M.chrome()} />
      ))}
      {/* laptop */}
      <B p={[-0.1, 0.765, 0.05]} s={[0.34, 0.015, 0.24]} r={0.006} m={M.plain("#b8bcc0", 0.3, 0.7)} />
      <B p={[-0.1, 0.885, -0.07]} s={[0.34, 0.23, 0.01]} r={0.006} m={M.plain("#b8bcc0", 0.3, 0.7)} rot={[-0.25, 0, 0]} />
      <Plane p={[-0.1, 0.885, -0.064]} w={0.31} h={0.2} m={M.screen(1, night)} rot={[-0.25, 0, 0]} />
      {/* desk lamp */}
      <Cy p={[w / 2 - 0.15, 0.77, -0.15]} rt={0.06} h={0.02} m={M.blackMetal()} />
      <Cy p={[w / 2 - 0.15, 0.95, -0.15]} rt={0.008} h={0.36} m={M.blackMetal()} seg={6} />
      <Cy p={[w / 2 - 0.2, 1.12, -0.1]} rt={0.03} rb={0.07} h={0.1} m={M.blackMetal()} rot={[0.4, 0, 0.3]} open />
      <Sp p={[w / 2 - 0.21, 1.08, -0.08]} r={0.025} m={M.lamp(night)} />
      <group position={[-0.1, 0, 0.55]} rotation={[0, Math.PI, 0]}>
        <OfficeChair />
      </group>
    </group>
  );
}

export function Dresser({ night = false, w = 1.0 }: { night?: boolean; w?: number }) {
  const mw = Math.min(0.7, w - 0.2);
  return (
    <group>
      <B p={[0, 0.4, 0]} s={[w, 0.8, 0.45]} r={0.01} m={M.wood(WALNUT)} />
      {[0.2, 0.42, 0.64].map((y) => (
        <group key={y}>
          <B p={[0, y, 0.228]} s={[w - 0.06, 0.19, 0.006]} m={M.wood(OAK)} />
          <B p={[0, y, 0.236]} s={[0.16, 0.012, 0.012]} m={M.chrome()} />
        </group>
      ))}
      <B p={[0, 1.4, -0.2]} s={[mw, 0.95, 0.03]} r={0.02} m={M.wood("#2b221c")} />
      <B p={[0, 1.4, -0.18]} s={[mw - 0.08, 0.87, 0.01]} r={0.015} m={M.mirror()} />
      <Cy p={[w * 0.3, 0.86, 0.05]} rt={0.025} h={0.12} m={M.plain("#d8a7b1", 0.3)} />
      <Cy p={[w * 0.22, 0.85, 0.08]} rt={0.02} h={0.09} m={M.plain("#f0e6d2", 0.3)} />
      {/* small table lamp */}
      <Cy p={[-w * 0.38, 0.87, 0.02]} rt={0.05} rb={0.06} h={0.14} m={M.ceramic()} />
      <Cy p={[-w * 0.38, 0.95, 0.02]} rt={0.012} h={0.14} m={M.chrome()} />
      <Cy p={[-w * 0.38, 1.08, 0.02]} rt={0.08} rb={0.11} h={0.16} m={M.shade(night)} open />
      {/* upholstered stool, tucked in front */}
      <group position={[0, 0, 0.5]}>
        <Cy p={[0, 0.36, 0]} rt={0.2} h={0.12} m={M.fabric("#b9a38c")} />
        {[-1, 1].flatMap((a) => [-1, 1].map((b) => <Cy key={`${a}${b}`} p={[a * 0.12, 0.15, b * 0.12]} rt={0.015} h={0.3} m={M.wood(WALNUT)} />))}
      </group>
    </group>
  );
}

function CeilingFanProc({ y = 2.9 }: { y?: number }) {
  const w = M.wood("#5a3f2c");
  return (
    <group position={[0, y, 0]}>
      <Cy p={[0, -0.14, 0]} rt={0.012} h={0.28} m={M.plain("#e8e4dc", 0.4)} seg={8} />
      <Cy p={[0, -0.32, 0]} rt={0.11} rb={0.09} h={0.12} m={M.plain("#e8e4dc", 0.35)} />
      {[0, 1, 2].map((i) => (
        <group key={i} rotation={[0, (i * Math.PI * 2) / 3 + 0.3, 0]}>
          <B p={[0.42, -0.33, 0]} s={[0.62, 0.012, 0.12]} r={0.005} m={w} rot={[0.08, 0, 0]} />
        </group>
      ))}
    </group>
  );
}

export function DownLight({ night }: { night: boolean }) {
  return <Cy p={[0, 2.885, 0]} rt={0.07} h={0.01} m={M.lamp(night, "#fff6e4")} />;
}

/* ================================================================== kitchen */

/** a straight counter run of length `len` (back against the wall) */
export function KitchenRun({ len, sinkAt, hobAt, fridgeGap = 0, color = "#7f8f86", night, uppers = true, extras = true }: { len: number; sinkAt?: number; hobAt?: number; fridgeGap?: number; color?: string; night: boolean; uppers?: boolean; extras?: boolean }) {
  const n = Math.max(1, Math.round(len / 0.6));
  const pw = len / n;
  const shutter = M.lam(color);
  const carcass = M.lam("#e8e2d6");
  const upperSegs: [number, number][] = [];
  {
    let cur = -len / 2;
    if (hobAt !== undefined) {
      if (hobAt - 0.45 > cur) upperSegs.push([cur, hobAt - 0.45]);
      cur = hobAt + 0.45;
    }
    if (len / 2 > cur) upperSegs.push([cur, len / 2]);
  }
  return (
    <group>
      <B p={[0, 0.05, 0.02]} s={[len, 0.1, 0.54]} m={M.plain("#2a2a2c")} />
      <B p={[0, 0.48, -0.01]} s={[len, 0.76, 0.58]} m={carcass} />
      {Array.from({ length: n }).map((_, i) => {
        const x = -len / 2 + pw * (i + 0.5);
        return (
          <group key={i}>
            <B p={[x, 0.48, 0.283]} s={[pw - 0.008, 0.74, 0.016]} m={shutter} />
            <B p={[x, 0.82, 0.295]} s={[pw * 0.6, 0.014, 0.014]} m={M.chrome()} />
          </group>
        );
      })}
      <B p={[0, 0.88, 0.01]} s={[len + 0.02, 0.04, 0.62]} m={M.granite()} />
      {/* dado tiles */}
      <B p={[0, 1.25, -0.29]} s={[len, 0.7, 0.01]} m={M.lam("#d9cdb7")} />
      {Array.from({ length: Math.floor(len / 0.1) }).map((_, i) => (
        <B key={`t${i}`} p={[-len / 2 + i * 0.1 + 0.1, 1.25, -0.284]} s={[0.004, 0.7, 0.002]} m={M.plain("#b8ab95")} />
      ))}
      {[0.95, 1.1, 1.25, 1.4, 1.55].map((y) => (
        <B key={`ty${y}`} p={[0, y, -0.284]} s={[len, 0.004, 0.002]} m={M.plain("#b8ab95")} />
      ))}
      {/* upper cabinets */}
      {uppers && upperSegs.map(([a, b], k) => {
        const L = b - a;
        if (L < 0.3) return null;
        const m = Math.max(1, Math.round(L / 0.5));
        return (
          <group key={`u${k}`}>
            <B p={[(a + b) / 2, 1.95, -0.12]} s={[L, 0.7, 0.35]} m={carcass} />
            {Array.from({ length: m }).map((_, i) => {
              const x = a + (L / m) * (i + 0.5);
              return (
                <group key={i}>
                  <B p={[x, 1.95, 0.057]} s={[L / m - 0.008, 0.68, 0.014]} m={i % 2 ? shutter : M.lam("#efe9df")} />
                  <B p={[x, 1.63, 0.068]} s={[L / m - 0.12, 0.012, 0.012]} m={M.chrome()} />
                </group>
              );
            })}
            <B p={[(a + b) / 2, 1.59, -0.02]} s={[L - 0.05, 0.015, 0.03]} m={M.lamp(night, "#fff4dc")} />
          </group>
        );
      })}
      {sinkAt !== undefined && (
        <group position={[sinkAt, 0, 0]}>
          <B p={[0, 0.902, 0.02]} s={[0.66, 0.004, 0.46]} r={0.002} m={M.steel()} />
          <B p={[-0.08, 0.903, 0.03]} s={[0.4, 0.004, 0.36]} r={0.002} m={M.plain("#6f7377", 0.25, 0.9)} />
          <Cy p={[0.18, 0.99, -0.17]} rt={0.016} h={0.18} m={M.chrome()} />
          <Tor p={[0.18, 1.08, -0.11]} R={0.06} t={0.012} m={M.chrome()} rot={[0, Math.PI / 2, 0]} arc={Math.PI} />
          <Cy p={[0.24, 0.94, 0.12]} rt={0.03} h={0.1} m={M.plain("#3f7fbf", 0.3)} />
        </group>
      )}
      {hobAt !== undefined && (
        <group position={[hobAt, 0, 0]}>
          <B p={[0, 0.906, 0.02]} s={[0.72, 0.012, 0.5]} r={0.004} m={M.blackGlass()} />
          {(
            [
              [-0.2, -0.1],
              [0.2, -0.1],
              [0, 0.12],
            ] as [number, number][]
          ).map(([x, z], i) => (
            <group key={i}>
              <Tor p={[x, 0.915, z]} R={0.07} t={0.01} m={M.plain("#2f2f31", 0.4, 0.6)} rot={[Math.PI / 2, 0, 0]} />
              <Cy p={[x, 0.917, z]} rt={0.035} h={0.012} m={M.plain("#3a3a3c", 0.4, 0.6)} />
            </group>
          ))}
          {/* steel kadhai & pressure cooker */}
          <Cy p={[-0.2, 0.96, -0.1]} rt={0.15} rb={0.08} h={0.09} m={M.steel()} open />
          <Cy p={[0.2, 1.0, -0.1]} rt={0.11} h={0.17} m={M.steel()} />
          <B p={[0.2, 1.1, 0.04]} s={[0.04, 0.025, 0.2]} m={M.plain("#1d1d1f")} />
          {/* chimney */}
          <B p={[0, 1.72, -0.06]} s={[0.78, 0.14, 0.5]} r={0.02} m={M.steel()} />
          <B p={[0, 1.65, 0.12]} s={[0.7, 0.02, 0.1]} m={M.blackGlass()} />
          <B p={[0, 2.3, -0.17]} s={[0.3, 1.0, 0.26]} m={M.steel()} />
        </group>
      )}
      {/* microwave & jars at the free end */}
      {(() => {
        const ends = [-len / 2 + 0.35, len / 2 - 0.35].filter((x) => (sinkAt === undefined || Math.abs(x - sinkAt) > 0.6) && (hobAt === undefined || Math.abs(x - hobAt) > 0.65));
        if (!extras || !ends.length || len < 1.4) return null;
        const x = ends[0];
        return (
          <group position={[x, 0, 0]}>
            <B p={[0, 1.06, -0.06]} s={[0.5, 0.3, 0.38]} r={0.015} m={M.plain("#2a2b2e", 0.3, 0.4)} />
            <B p={[-0.05, 1.06, 0.131]} s={[0.32, 0.22, 0.004]} m={M.blackGlass()} />
            {[-0.18, -0.08, 0.02].map((dx, i) => (
              <Cy key={i} p={[dx, 0.97, 0.2]} rt={0.045} h={0.13} m={M.glass()} />
            ))}
          </group>
        );
      })()}
      {fridgeGap > 0 && null}
    </group>
  );
}

export function Fridge() {
  return (
    <group>
      <B p={[0, 0.92, 0]} s={[0.72, 1.84, 0.68]} r={0.03} m={M.plain("#b9bdc1", 0.28, 0.75)} />
      <B p={[0, 1.24, 0.342]} s={[0.7, 0.008, 0.006]} m={M.plain("#3a3b3d")} />
      <B p={[0.3, 1.5, 0.36]} s={[0.02, 0.4, 0.03]} m={M.chrome()} />
      <B p={[0.3, 0.85, 0.36]} s={[0.02, 0.36, 0.03]} m={M.chrome()} />
      <B p={[-0.15, 1.5, 0.343]} s={[0.12, 0.18, 0.004]} m={M.blackGlass()} />
    </group>
  );
}

/* ================================================================== bathroom */

/* modern wall-hung WC: smooth lathe-turned bowl, slim seat & closed lid, concealed cistern panel */
let wcGeo: { bowl: THREE.BufferGeometry; seat: THREE.BufferGeometry; lid: THREE.BufferGeometry } | null = null;
function wcGeometry() {
  if (wcGeo) return wcGeo;
  // bowl profile (radius, height): rounded underside → full belly → rolled rim → inner basin
  const prof = [
    [0.001, 0.215], [0.06, 0.217], [0.11, 0.23], [0.15, 0.255], [0.176, 0.29], [0.188, 0.33], [0.189, 0.365],
    [0.184, 0.392], [0.172, 0.402], [0.155, 0.4], [0.14, 0.385], [0.115, 0.35], [0.08, 0.315], [0.04, 0.295], [0.001, 0.29],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const bowl = new THREE.LatheGeometry(prof, 48);
  bowl.scale(1, 1, 1.3);
  const ellipse = (rx: number, rz: number) => {
    const sh = new THREE.Shape();
    sh.absellipse(0, 0, rx, rz, 0, Math.PI * 2, false, 0);
    return sh;
  };
  const seatShape = ellipse(0.183, 0.243);
  seatShape.holes.push(ellipse(0.112, 0.155) as unknown as THREE.Path);
  const seat = new THREE.ExtrudeGeometry(seatShape, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.008, bevelSegments: 4, curveSegments: 48 });
  seat.rotateX(-Math.PI / 2);
  const lid = new THREE.ExtrudeGeometry(ellipse(0.18, 0.24), { depth: 0.016, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 5, curveSegments: 48 });
  lid.rotateX(-Math.PI / 2);
  wcGeo = { bowl, seat, lid };
  return wcGeo;
}

export function WC() {
  const c = M.ceramic();
  const g = wcGeometry();
  const seatM = M.plain("#fbfaf7", 0.28);
  const panel = M.wood("#3d3029");
  const back = -0.31; // wall
  const bowlZ = back + 0.17 + 0.189 * 1.3 - 0.02;
  return (
    <group>
      {/* concealed-cistern ledge, clad in walnut, with a stone shelf on top */}
      <B p={[0, 0.55, back + 0.085]} s={[0.62, 1.1, 0.17]} r={0.008} m={panel} />
      <B p={[0, 1.115, back + 0.095]} s={[0.66, 0.03, 0.19]} r={0.006} m={M.marble()} />
      {/* dual-flush plate */}
      <B p={[0, 0.9, back + 0.172]} s={[0.24, 0.155, 0.008]} r={0.004} m={M.chrome()} />
      <B p={[-0.05, 0.9, back + 0.177]} s={[0.085, 0.11, 0.006]} r={0.004} m={M.plain("#e9e9ea", 0.2, 0.6)} />
      <B p={[0.05, 0.9, back + 0.177]} s={[0.085, 0.11, 0.006]} r={0.004} m={M.plain("#e9e9ea", 0.2, 0.6)} />
      {/* wall-hung bowl: rounded neck into the panel, then the turned bowl floating off the floor */}
      <B p={[0, 0.315, back + 0.2]} s={[0.25, 0.17, 0.12]} r={0.06} m={c} />
      <mesh geometry={g.bowl} material={c} position={[0, 0, bowlZ]} castShadow />
      {/* slim soft-close seat and closed lid */}
      <mesh geometry={g.seat} material={seatM} position={[0, 0.404, bowlZ + 0.012]} castShadow />
      <mesh geometry={g.lid} material={seatM} position={[0, 0.428, bowlZ + 0.012]} castShadow />
      {[-0.07, 0.07].map((x) => (
        <Cy key={x} p={[x, 0.425, bowlZ - 0.235]} rt={0.012} h={0.04} m={M.chrome()} rot={[0, 0, Math.PI / 2]} seg={12} />
      ))}
      {/* health faucet on its wall bracket (very Indian), sleek chrome */}
      <B p={[0.42, 0.62, back + 0.012]} s={[0.05, 0.05, 0.02]} r={0.008} m={M.chrome()} />
      <Cy p={[0.42, 0.6, back + 0.045]} rt={0.011} h={0.12} m={M.chrome()} rot={[0.25, 0, 0]} seg={12} />
      <Tor p={[0.42, 0.47, back + 0.03]} R={0.05} t={0.005} m={M.chrome()} arc={Math.PI * 1.3} rot={[0, Math.PI / 2, 0]} />
      {/* toilet-roll holder */}
      <B p={[-0.45, 0.68, back + 0.012]} s={[0.04, 0.04, 0.02]} r={0.006} m={M.chrome()} />
      <Cy p={[-0.45, 0.66, back + 0.07]} rt={0.055} h={0.11} m={M.plain("#f7f6f2", 0.9)} rot={[0, 0, Math.PI / 2]} seg={20} />
      <Cy p={[-0.45, 0.66, back + 0.07]} rt={0.006} h={0.13} m={M.chrome()} rot={[0, 0, Math.PI / 2]} seg={8} />
    </group>
  );
}

export function Vanity({ night, w = 0.7 }: { night: boolean; w?: number }) {
  return (
    <group>
      <B p={[0, 0.55, 0]} s={[w, 0.42, 0.46]} r={0.01} m={M.wood("#7a553a")} />
      <B p={[0, 0.55, 0.232]} s={[w - 0.02, 0.005, 0.004]} m={M.plain("#3d2b1f")} />
      <B p={[0, 0.81, 0]} s={[w - 0.08, 0.12, 0.42]} r={0.05} m={M.ceramic()} />
      <B p={[0, 0.871, 0.02]} s={[w - 0.22, 0.004, 0.3]} r={0.002} m={M.plain("#dfe3e4", 0.15)} />
      <Cy p={[0, 0.93, -0.16]} rt={0.016} h={0.12} m={M.chrome()} />
      <B p={[0, 0.98, -0.11]} s={[0.022, 0.022, 0.1]} r={0.008} m={M.chrome()} />
      <B p={[0, 1.55, -0.215]} s={[w - 0.08, 0.78, 0.015]} r={0.01} m={M.mirror()} />
      <B p={[0, 1.99, -0.19]} s={[w - 0.2, 0.035, 0.05]} r={0.01} m={M.lamp(night, "#fff6e4")} />
      <Cy p={[w / 2 - 0.1, 0.92, 0.05]} rt={0.025} h={0.1} m={M.plain("#5fa8a0", 0.3)} />
      <Cy p={[w / 2 - 0.16, 0.91, 0.1]} rt={0.02} h={0.08} m={M.plain("#f2efe8", 0.3)} />
    </group>
  );
}

/** shower: glass screen along the open side, or (glass=false) an open Indian-style wet area */
export function ShowerZone({ w, d, night, glass = true }: { w: number; d: number; night: boolean; glass?: boolean }) {
  return (
    <group>
      {/* glass screen along the open side */}
      {glass && <B p={[0, 1.0, d / 2]} s={[w, 2.0, 0.01]} m={M.glass()} />}
      {glass && <B p={[0, 2.0, d / 2]} s={[w, 0.02, 0.03]} m={M.chrome()} />}
      {/* rain shower & mixer on the back wall */}
      <B p={[0, 2.12, -d / 2 + 0.2]} s={[0.02, 0.02, 0.4]} m={M.chrome()} />
      <Cy p={[0, 2.1, -d / 2 + 0.38]} rt={0.11} h={0.015} m={M.chrome()} />
      <Cy p={[0, 1.05, -d / 2 + 0.01]} rt={0.05} h={0.02} m={M.chrome()} rot={[Math.PI / 2, 0, 0]} />
      <B p={[0, 1.05, -d / 2 + 0.05]} s={[0.1, 0.02, 0.05]} m={M.chrome()} />
      {/* bucket & mug */}
      <Cy p={[w / 2 - 0.25, 0.16, 0]} rt={0.17} rb={0.13} h={0.32} m={M.plain("#2c6fb0", 0.4)} open />
      <Cy p={[w / 2 - 0.25, 0.04, 0]} rt={0.13} h={0.08} m={M.plain("#2c6fb0", 0.4)} />
      <Tor p={[w / 2 - 0.25, 0.32, 0]} R={0.16} t={0.008} m={M.plain("#2c6fb0", 0.4)} rot={[0, 0, 0]} arc={Math.PI} />
      <Cy p={[w / 2 - 0.55, 0.06, 0.05]} rt={0.06} rb={0.05} h={0.12} m={M.plain("#e8b23a", 0.4)} />
      <Sp p={[0, 1.6, -d / 2 + 0.05]} r={0.001} m={M.lamp(night)} />
    </group>
  );
}

export function TowelRail({ color = "#4f8a8b" }: { color?: string }) {
  return (
    <group>
      <B p={[0, 1.3, -0.04]} s={[0.6, 0.02, 0.02]} m={M.chrome()} />
      <B p={[0, 1.08, -0.02]} s={[0.42, 0.46, 0.035]} r={0.015} m={M.fabric(color)} />
    </group>
  );
}

/* ================================================================== plants */

function PottedPlantProc({ kind = "bushy", size = 1, p = [0, 0, 0], pot = "ceramic", flowers }: { kind?: "bushy" | "snake" | "areca" | "flower" | "money"; size?: number; p?: V3; pot?: "ceramic" | "terracotta" | "black"; flowers?: string }) {
  const s = size;
  const r = rng(Math.floor((p[0] * 31 + p[2] * 17 + s * 7) * 100) + 3);
  const potM = pot === "terracotta" ? M.terracotta() : pot === "black" ? M.plain("#2b2b2d", 0.5) : M.ceramic();
  const potH = 0.34 * s, potR = 0.17 * s;
  const top = potH;
  return (
    <group position={p}>
      <Cy p={[0, potH / 2, 0]} rt={potR} rb={potR * 0.75} h={potH} m={potM} />
      <Tor p={[0, potH, 0]} R={potR} t={0.012 * s + 0.004} m={potM} rot={[Math.PI / 2, 0, 0]} />
      <Cy p={[0, potH - 0.02, 0]} rt={potR * 0.95} h={0.01} m={M.soil()} />
      {kind === "snake" &&
        Array.from({ length: 9 }).map((_, i) => {
          const a = (i / 9) * Math.PI * 2;
          const h = (0.55 + r() * 0.45) * s;
          return <B key={i} p={[Math.cos(a) * potR * 0.4, top + h / 2, Math.sin(a) * potR * 0.4]} s={[0.055 * s, h, 0.008]} m={M.plain(i % 2 ? "#3e6b35" : "#4f7d3c", 0.6)} rot={[Math.sin(a) * 0.18, a, Math.cos(a) * 0.18]} />;
        })}
      {kind === "areca" &&
        Array.from({ length: 8 }).map((_, i) => {
          const a = (i / 8) * Math.PI * 2 + r();
          const L = (0.8 + r() * 0.4) * s;
          return (
            <group key={i} position={[0, top + 0.25 * s * r(), 0]} rotation={[0, a, 0]}>
              <B p={[0, 0.2 * s, 0]} s={[0.015, 0.4 * s, 0.015]} m={M.plain("#6b7a3a")} />
              <mesh geometry={frondGeo(L)} material={M.frond()} position={[0, 0.35 * s, 0]} rotation={[0, 0, 0.6 + r() * 0.4]} />
            </group>
          );
        })}
      {(kind === "bushy" || kind === "flower" || kind === "money") &&
        Array.from({ length: kind === "money" ? 10 : 16 }).map((_, i) => {
          const a = r() * Math.PI * 2, rr = r() * 0.18 * s;
          const y = top + (0.12 + r() * 0.42) * s;
          return <Plane key={i} p={[Math.cos(a) * rr, y, Math.sin(a) * rr]} w={0.38 * s} h={0.38 * s} m={M.leaves(kind === "money" ? 1 : 2)} rot={[r() * 3, r() * 3, r() * 3]} />;
        })}
      {kind === "flower" &&
        Array.from({ length: 10 }).map((_, i) => {
          const a = r() * Math.PI * 2, rr = 0.08 + r() * 0.12 * s;
          return <Sp key={`f${i}`} p={[Math.cos(a) * rr, top + (0.3 + r() * 0.25) * s, Math.sin(a) * rr]} r={0.035 * s} m={M.plain(flowers ?? "#e8731f", 0.6)} />;
        })}
    </group>
  );
}

/* ================================================================== doors, curtains, foyer, utility, balcony */

/** door frame + leaf swung open (hinge at local x=-w/2, opening into +z) */
/**
 * Hinged door. In the walkthrough it starts shut and swings open/closed (eased) when tapped or on E;
 * the flat's main door carries a smart lock that must be unlocked first. Elsewhere it stands open.
 */
export function Door({ w = 0.9, h = 2.1, open = 1.4, color = "#3d3029", main = false, doorKey }: { w?: number; h?: number; open?: number; color?: string; main?: boolean; doorKey?: string }) {
  const frame = M.wood("#3f2c20");
  const bakedShell = useContext(BakedShell);
  const leaf = useRef<THREE.Group>(null);
  const anchor = useRef<THREE.Group>(null);
  const k = useRef({ a: open, near: false, was: false });
  const walk = useExplorer((st) => st.view === "walk");
  const isOpen = useExplorer((st) => (doorKey ? !!st.doorOpen[doorKey] : true));
  const locked = useExplorer((st) => main && st.mainLocked);
  const [near, setNear] = useState(false);
  const interactive = walk && !!doorKey;
  const target = !interactive ? open : isOpen ? Math.max(open, 1.5) : 0;

  useEffect(() => {
    if (!doorKey || !anchor.current) return;
    openables.set(doorKey, { obj: anchor.current, kind: main ? "main" : "door" });
    return () => void openables.delete(doorKey);
  }, [doorKey, main]);

  const tmp = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }, dt) => {
    const g = leaf.current;
    if (!g) return;
    const s = k.current;
    // entering / leaving the walkthrough snaps the door to its state instead of swinging every door at once
    if (s.was !== interactive) {
      s.was = interactive;
      s.a = target;
      g.rotation.y = -s.a;
    }
    // ease toward the target angle (~0.9 s for a full swing)
    const d = target - s.a;
    if (Math.abs(d) > 1e-3) {
      s.a += Math.sign(d) * Math.min(Math.abs(d), Math.max(0.02, Math.abs(d) * 4.5) * Math.min(dt, 0.05));
      g.rotation.y = -s.a;
    }
    g.userData.closed = interactive && target === 0;
    if (interactive && anchor.current) {
      anchor.current.getWorldPosition(tmp);
      const n = Math.hypot(camera.position.x - tmp.x, camera.position.z - tmp.z) < 2.4 && Math.abs(camera.position.y - tmp.y) < 2;
      if (n !== s.near) setNear((s.near = n));
    }
  });

  const onTap = (e: ThreeEvent<MouseEvent>) => {
    if (!interactive || e.delta > 6) return;
    e.stopPropagation();
    activate(doorKey!);
  };
  const led = locked ? "#ff4d4d" : "#3ee07a";
  return (
    <group>
      {!bakedShell && (
        <>
          <B p={[-w / 2 - 0.03, h / 2, 0]} s={[0.06, h, 0.27]} m={frame} />
          <B p={[w / 2 + 0.03, h / 2, 0]} s={[0.06, h, 0.27]} m={frame} />
          <B p={[0, h + 0.03, 0]} s={[w + 0.12, 0.06, 0.27]} m={frame} />
        </>
      )}
      <group ref={anchor} position={[0, 1.1, 0]} />
      <group
        ref={leaf}
        name="door-leaf"
        userData={DYNAMIC}
        position={[-w / 2, 0, 0.04]}
        rotation={[0, -open, 0]}
        onClick={onTap}
        onPointerOver={(e) => {
          if (!interactive) return;
          e.stopPropagation();
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => (document.body.style.cursor = "")}
      >
        <B p={[w / 2, h / 2, 0]} s={[w - 0.01, h - 0.01, main ? 0.05 : 0.035]} m={M.wood(color)} />
        {main && <B p={[w / 2, h / 2, 0.028]} s={[w - 0.2, h - 0.3, 0.005]} m={M.wood("#5d4330")} />}
        {main && <B p={[w / 2, h / 2, -0.028]} s={[w - 0.2, h - 0.3, 0.005]} m={M.wood("#5d4330")} />}
        <B p={[w - 0.08, 1.0, 0.035]} s={[0.12, 0.02, 0.025]} m={M.chrome()} />
        <B p={[w - 0.08, 1.0, -0.035]} s={[0.12, 0.02, 0.025]} m={M.chrome()} />
        {/* smart lock: black glass keypad on both faces with a status LED */}
        {main &&
          [-1, 1].map((sd) => (
            <group key={sd} position={[w - 0.08, 1.28, sd * 0.034]}>
              <B p={[0, 0, 0]} s={[0.075, 0.2, 0.014]} r={0.006} m={M.blackGlass()} />
              <B p={[0, 0.075, sd * 0.008]} s={[0.04, 0.008, 0.004]} m={M.led(led)} />
              {Array.from({ length: 9 }, (_, i) => (
                <B key={i} p={[((i % 3) - 1) * 0.02, -0.005 - Math.floor(i / 3) * 0.022, sd * 0.008]} s={[0.008, 0.008, 0.003]} m={M.led(locked ? "#9fb3c8" : "#7fe0a8")} />
              ))}
            </group>
          ))}
      </group>
      {interactive && (locked || (near && !isOpen)) && (
        <Html position={[w / 2 - 0.1, 1.45, 0]} center zIndexRange={[7, 0]}>
          <button className="walk-tag door-tag" onClick={() => activate(doorKey!)}>
            {locked ? "🔒 Tap to unlock" : "Tap or press E to open"}
          </button>
        </Html>
      )}
    </group>
  );
}

/** sliding glass door to the balcony: two framed panels, one slid open */
/**
 * Two-panel aluminium slider to the balcony. The left panel is fixed; the right one glides open on its own
 * as you walk up to it (camera within ~2 m) and closes again once you move away.
 */
export function SlidingDoor({ w, h = 2.3 }: { w: number; h?: number }) {
  const fr = M.plain("#3a3a3d", 0.4, 0.6);
  const pw = w / 2 + 0.03;
  const root = useRef<THREE.Group>(null);
  const slider = useRef<THREE.Group>(null);
  const st = useRef({ open: 0, p: new THREE.Vector3() });
  useFrame(({ camera }, dt) => {
    if (!root.current || !slider.current) return;
    const k = st.current;
    root.current.getWorldPosition(k.p);
    const near = Math.hypot(camera.position.x - k.p.x, camera.position.z - k.p.z) < 2.0 && Math.abs(camera.position.y - k.p.y) < 3;
    const target = near ? 1 : 0;
    if (Math.abs(target - k.open) < 1e-3) return;
    // ease in/out over ~0.7 s
    k.open += Math.sign(target - k.open) * Math.min(Math.abs(target - k.open), Math.min(dt, 0.05) * 1.5);
    const e = k.open * k.open * (3 - 2 * k.open);
    slider.current.position.x = w / 4 - 0.02 - e * (w / 2 - 0.06);
  });
  const panel = (
    <>
      <B p={[0, h / 2, 0]} s={[pw, h, 0.012]} m={M.glass()} />
      <B p={[-pw / 2, h / 2, 0]} s={[0.04, h, 0.04]} m={fr} />
      <B p={[pw / 2, h / 2, 0]} s={[0.04, h, 0.04]} m={fr} />
      <B p={[0, h - 0.02, 0]} s={[pw, 0.04, 0.04]} m={fr} />
      <B p={[0, 0.04, 0]} s={[pw, 0.04, 0.04]} m={fr} />
    </>
  );
  return (
    <group ref={root}>
      <B p={[0, h + 0.02, 0]} s={[w, 0.05, 0.1]} m={fr} />
      <B p={[0, 0.015, 0]} s={[w, 0.03, 0.1]} m={fr} />
      <group position={[-w / 4 + 0.02, 0, -0.025]}>{panel}</group>
      <group ref={slider} position={[w / 4 - 0.02, 0, 0.025]} userData={DYNAMIC}>
        {panel}
        <B p={[-pw / 2 + 0.06, 1.05, 0.03]} s={[0.025, 0.35, 0.025]} m={M.chrome()} />
      </group>
    </group>
  );
}

/** a pair of curtains framing a window of width w (on a wall facing +z) */
/**
 * A pair of curtains framing a window of width w (on a wall facing +z). In the walkthrough, tap them or press E
 * nearby to draw the drapes across the window (they glide and spread to cover it); again to open.
 */
export function Curtains({ w, h = 2.6, color = "#c9b294", cKey }: { w: number; h?: number; color?: string; cKey?: string }) {
  const m = M.fabric(color);
  const pw = Math.min(0.55, w * 0.2);
  const sw = Math.min(0.45, w * 0.14);
  const walk = useExplorer((st) => st.view === "walk");
  const drawn = useExplorer((st) => (cKey ? !!st.doorOpen[cKey] : false));
  const interactive = walk && !!cKey;
  const anchor = useRef<THREE.Group>(null);
  const drapes = useRef<(THREE.Mesh | null)[]>([]);
  const k = useRef({ t: 0, near: false });
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!cKey || !anchor.current) return;
    openables.set(cKey, { obj: anchor.current, kind: "curtain" });
    return () => void openables.delete(cKey);
  }, [cKey]);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const openX = w / 2 - pw / 2 + 0.16;
  const closedW = w / 2 + 0.2; // each drape covers half the window plus overlap
  useFrame(({ camera }, dt) => {
    const st = k.current;
    const target = interactive && drawn ? 1 : 0;
    const d = target - st.t;
    if (Math.abs(d) > 1e-3) {
      st.t += Math.sign(d) * Math.min(Math.abs(d), Math.min(dt, 0.05) * 0.85); // ~1.2 s glide
      const e = st.t * st.t * (3 - 2 * st.t);
      drapes.current.forEach((g, i) => {
        if (!g) return;
        const sx = 1 + e * (closedW / pw - 1);
        const side = i === 0 ? -1 : 1;
        g.scale.x = sx;
        // keep the outer edge pinned at the wall end; the inner edge travels to the middle
        const outer = side * (openX + pw / 2);
        g.position.x = outer - side * (pw * sx) / 2;
      });
    }
    if (interactive && anchor.current) {
      anchor.current.getWorldPosition(tmp);
      const n = Math.hypot(camera.position.x - tmp.x, camera.position.z - tmp.z) < Math.max(2.4, w / 2 + 1) && Math.abs(camera.position.y - tmp.y) < 2;
      if (n !== st.near) setNear((st.near = n));
    }
  });
  const tap = (e: ThreeEvent<MouseEvent>) => {
    if (!interactive || e.delta > 6) return;
    e.stopPropagation();
    activate(cKey!);
  };
  return (
    <group>
      <group ref={anchor} position={[0, 1.4, 0.3]} />
      <B p={[0, h + 0.04, 0.1]} s={[w + 0.4, 0.05, 0.14]} m={M.gypsum()} />
      {[-1, 1].map((sd, i) => (
        <group key={sd}>
          <mesh
            ref={(el) => void (drapes.current[i] = el)}
            userData={DYNAMIC}
            geometry={curtainGeo(pw, h)}
            material={m}
            position={[sd * openX, h / 2 + 0.02, 0.13]}
            onClick={tap}
            onPointerOver={(e) => {
              if (!interactive) return;
              e.stopPropagation();
              document.body.style.cursor = "pointer";
            }}
            onPointerOut={() => (document.body.style.cursor = "")}
          />
          <mesh geometry={curtainGeo(sw, h)} material={M.sheer()} position={[sd * (w / 2 - pw - sw / 2 + 0.2), h / 2 + 0.02, 0.07]} />
        </group>
      ))}
      {interactive && near && (
        <Html position={[0, 1.75, 0.3]} center zIndexRange={[7, 0]}>
          <button className="walk-tag door-tag" onClick={() => activate(cKey!)}>
            {drawn ? "Open curtains" : "Close curtains"} · E
          </button>
        </Html>
      )}
    </group>
  );
}

export function ShoeCabinet({ night }: { night: boolean }) {
  return (
    <group>
      <B p={[0, 0.5, 0]} s={[1.0, 0.8, 0.35]} r={0.01} m={M.wood(OAK)} />
      {[-0.25, 0.25].map((x) => (
        <group key={x}>
          <B p={[x, 0.5, 0.177]} s={[0.49, 0.78, 0.006]} m={M.wood("#3e3129")} />
          <B p={[x + (x < 0 ? 0.2 : -0.2), 0.75, 0.185]} s={[0.012, 0.1, 0.012]} m={M.chrome()} />
        </group>
      ))}
      <Cy p={[0, 1.5, -0.16]} rt={0.36} h={0.02} m={M.mirror()} rot={[Math.PI / 2, 0, 0]} seg={40} />
      <Tor p={[0, 1.5, -0.15]} R={0.36} t={0.02} m={M.plain("#b08d57", 0.3, 0.8)} />
      <Cy p={[0.3, 0.93, 0.02]} rt={0.09} rb={0.05} h={0.05} m={M.plain("#3a3a3c", 0.4)} />
      <Cy p={[-0.3, 0.98, 0]} rt={0.04} rb={0.05} h={0.16} m={M.lamp(night, "#ffe2b0")} />
    </group>
  );
}

export function DoorMat({ w = 0.8 }: { w?: number }) {
  return <B p={[0, 0.008, 0]} s={[w, 0.012, 0.5]} m={M.fabric("#6b4f3a")} />;
}

export function WashingMachine() {
  return (
    <group>
      <B p={[0, 0.43, 0]} s={[0.6, 0.85, 0.58]} r={0.025} m={M.plain("#f2f2f0", 0.3)} />
      <B p={[0, 0.79, 0.27]} s={[0.56, 0.1, 0.03]} r={0.01} m={M.plain("#d9dadb", 0.3)} />
      <Cy p={[0.18, 0.79, 0.29]} rt={0.03} h={0.02} m={M.chrome()} rot={[Math.PI / 2, 0, 0]} />
      <Tor p={[0, 0.42, 0.295]} R={0.18} t={0.022} m={M.chrome()} />
      <Cy p={[0, 0.42, 0.29]} rt={0.17} h={0.01} m={M.plain("#30363c", 0.08, 0.2)} rot={[Math.PI / 2, 0, 0]} />
    </group>
  );
}

export function UtilitySink() {
  return (
    <group>
      <B p={[0, 0.8, 0]} s={[0.6, 0.15, 0.45]} r={0.02} m={M.steel()} />
      <B p={[0, 0.4, -0.15]} s={[0.06, 0.65, 0.06]} m={M.steel()} />
      <Cy p={[0, 1.0, -0.2]} rt={0.015} h={0.2} m={M.chrome()} />
      <Cy p={[0.4, 0.15, 0.05]} rt={0.14} rb={0.12} h={0.3} m={M.plain("#c23b3b", 0.5)} open />
    </group>
  );
}

function LoungeChairProc({ cushion = "#d9cbb5" }: { cushion?: string }) {
  const w = M.wood("#8a6243");
  return (
    <group>
      {[-1, 1].map((sx) => (
        <group key={sx}>
          <B p={[sx * 0.3, 0.2, 0.05]} s={[0.05, 0.4, 0.05]} m={w} />
          <B p={[sx * 0.3, 0.35, -0.25]} s={[0.05, 0.7, 0.05]} m={w} rot={[-0.2, 0, 0]} />
          <B p={[sx * 0.3, 0.56, -0.05]} s={[0.06, 0.04, 0.6]} m={w} />
        </group>
      ))}
      <B p={[0, 0.38, -0.02]} s={[0.56, 0.1, 0.56]} r={0.04} m={M.fabric(cushion)} />
      <B p={[0, 0.65, -0.3]} s={[0.54, 0.46, 0.1]} r={0.04} m={M.fabric(cushion)} rot={[-0.25, 0, 0]} />
    </group>
  );
}

function SideTableProc({ tea = true }: { tea?: boolean }) {
  return (
    <group>
      <Cy p={[0, 0.5, 0]} rt={0.25} h={0.03} m={M.wood("#8a6243")} />
      <Cy p={[0, 0.25, 0]} rt={0.025} h={0.5} m={M.blackMetal()} seg={8} />
      <Cy p={[0, 0.01, 0]} rt={0.18} h={0.02} m={M.blackMetal()} />
      {tea && (
        <>
          <Cy p={[-0.08, 0.55, 0.03]} rt={0.035} rb={0.03} h={0.07} m={M.ceramic()} />
          <Cy p={[0.08, 0.55, -0.04]} rt={0.035} rb={0.03} h={0.07} m={M.ceramic()} />
          <Cy p={[0.04, 0.522, 0.1]} rt={0.08} h={0.012} m={M.plain("#c9a45c", 0.3, 0.8)} />
        </>
      )}
    </group>
  );
}

/** Tulsi vrindavan: the square planter seen on most Indian balconies */
export function Tulsi() {
  return (
    <group>
      <B p={[0, 0.3, 0]} s={[0.42, 0.6, 0.42]} r={0.02} m={M.plain("#d98c3a", 0.7)} />
      <B p={[0, 0.62, 0]} s={[0.5, 0.06, 0.5]} m={M.plain("#c0702a", 0.7)} />
      <B p={[0, 0.3, 0.212]} s={[0.16, 0.2, 0.005]} m={M.plain("#f3e3b5", 0.7)} />
      <PottedPlant kind="bushy" size={0.55} p={[0, 0.48, 0]} pot="terracotta" />
    </group>
  );
}

export function RailPlanter({ w }: { w: number }) {
  const n = Math.max(1, Math.floor(w / 0.9));
  const r = rng(Math.floor(w * 100));
  const cols = ["#e8731f", "#d6252f", "#f2c12e", "#c2347a"];
  return (
    <group>
      <B p={[0, 0.95, 0]} s={[w, 0.18, 0.22]} m={M.plain("#5a4232", 0.8)} />
      {Array.from({ length: n * 4 }).map((_, i) => {
        const x = -w / 2 + 0.1 + (i / (n * 4)) * (w - 0.2);
        return (
          <group key={i}>
            <Plane p={[x, 1.14, (r() - 0.5) * 0.08]} w={0.3} h={0.3} m={M.leaves(2)} rot={[r() * 2, r() * 3, r() * 2]} />
            {i % 2 === 0 && <Sp p={[x + 0.04, 1.2 + r() * 0.06, (r() - 0.5) * 0.1]} r={0.03} m={M.plain(cols[i % 4], 0.6)} />}
          </group>
        );
      })}
    </group>
  );
}

/* ================================================================== office */

export function OfficeChair({ color = "#2b2d31", high = false }: { color?: string; high?: boolean }) {
  const base = M.blackMetal();
  return (
    <group>
      {[0, 1, 2, 3, 4].map((i) => (
        <group key={i} rotation={[0, (i / 5) * Math.PI * 2, 0]}>
          <B p={[0.15, 0.06, 0]} s={[0.3, 0.03, 0.04]} m={base} />
          <Sp p={[0.29, 0.03, 0]} r={0.025} m={base} />
        </group>
      ))}
      <Cy p={[0, 0.25, 0]} rt={0.025} h={0.36} m={M.chrome()} seg={10} />
      <B p={[0, 0.47, 0]} s={[0.5, 0.08, 0.48]} r={0.035} m={M.fabric(color)} />
      <B p={[0, high ? 0.95 : 0.82, -0.24]} s={[0.46, high ? 0.75 : 0.5, 0.06]} r={0.05} m={M.fabric(color)} rot={[-0.1, 0, 0]} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <B p={[s * 0.25, 0.58, 0]} s={[0.03, 0.2, 0.03]} m={base} />
          <B p={[s * 0.25, 0.68, 0.02]} s={[0.06, 0.025, 0.24]} r={0.01} m={base} />
        </group>
      ))}
    </group>
  );
}

/** one bench workstation seat: desk, screen, partition, pedestal, chair */
export function Workstation({ night }: { night: boolean }) {
  return (
    <group>
      <B p={[0, 0.74, 0]} s={[1.35, 0.03, 0.68]} m={M.lam("#f1efea")} />
      <B p={[-0.66, 0.37, 0]} s={[0.03, 0.74, 0.66]} m={M.lam("#d8d4cc")} />
      <B p={[0, 0.98, -0.34]} s={[1.35, 0.45, 0.03]} r={0.01} m={M.fabric("#7d8a94")} />
      <B p={[0.45, 0.33, -0.02]} s={[0.4, 0.6, 0.55]} r={0.01} m={M.lam("#c9c5bd")} />
      {[0.15, 0.33, 0.51].map((y) => (
        <B key={y} p={[0.45, y, 0.255]} s={[0.15, 0.012, 0.012]} m={M.chrome()} />
      ))}
      {/* monitor, keyboard, mouse, mug */}
      <B p={[-0.05, 0.77, -0.18]} s={[0.2, 0.012, 0.15]} m={M.blackMetal()} />
      <B p={[-0.05, 0.86, -0.2]} s={[0.04, 0.18, 0.03]} m={M.blackMetal()} />
      <B p={[-0.05, 1.03, -0.19]} s={[0.6, 0.36, 0.025]} r={0.006} m={M.blackGlass()} />
      <Plane p={[-0.05, 1.03, -0.176]} w={0.57} h={0.32} m={M.screen(1, night)} />
      <B p={[-0.05, 0.76, 0.08]} s={[0.42, 0.015, 0.14]} r={0.005} m={M.plain("#3a3b3e", 0.5)} />
      <B p={[0.25, 0.762, 0.1]} s={[0.06, 0.02, 0.1]} r={0.01} m={M.plain("#3a3b3e", 0.5)} />
      <Cy p={[-0.45, 0.8, 0.05]} rt={0.04} h={0.1} m={M.ceramic()} />
      <group position={[0, 0, 0.62]} rotation={[0, Math.PI, 0]}>
        <OfficeChair />
      </group>
    </group>
  );
}

export function ExecutiveDesk({ night }: { night: boolean }) {
  return (
    <group>
      <B p={[0, 0.75, 0]} s={[1.7, 0.05, 0.85]} r={0.01} m={M.wood("#5d4330")} />
      <B p={[-0.8, 0.37, 0]} s={[0.06, 0.74, 0.8]} m={M.wood("#4a3324")} />
      <B p={[0.55, 0.37, -0.02]} s={[0.55, 0.74, 0.78]} m={M.wood("#4a3324")} />
      <B p={[0, 0.45, -0.38]} s={[1.5, 0.5, 0.03]} m={M.wood("#4a3324")} />
      <B p={[0, 0.778, 0.05]} s={[0.6, 0.004, 0.4]} m={M.fabric("#2f2f31")} />
      <B p={[-0.3, 0.86, -0.25]} s={[0.04, 0.16, 0.03]} m={M.blackMetal()} />
      <B p={[-0.3, 1.0, -0.25]} s={[0.62, 0.36, 0.025]} r={0.006} m={M.blackGlass()} />
      <Plane p={[-0.3, 1.0, -0.236]} w={0.59} h={0.33} m={M.screen(1, night)} />
      <B p={[0.4, 0.79, 0.1]} s={[0.22, 0.03, 0.16]} m={M.plain("#1d3557")} />
      <Cy p={[0.6, 0.83, -0.2]} rt={0.04} rb={0.05} h={0.12} m={M.plain("#c9a45c", 0.3, 0.8)} />
      <group position={[0, 0, -0.75]}>
        <OfficeChair high color="#2a2420" />
      </group>
      {[-0.4, 0.4].map((x) => (
        <group key={x} position={[x, 0, 0.85]} rotation={[0, Math.PI, 0]}>
          <DiningChair fabric="#2f3a45" />
        </group>
      ))}
    </group>
  );
}

export function Bookshelf({ w = 1.2, h = 2.0 }: { w?: number; h?: number }) {
  const r = rng(Math.floor(w * 97));
  const shelves = 5;
  const cols = ["#1d3557", "#9a3b3b", "#d4a373", "#3a5a40", "#e9dfcf", "#2f4858", "#c2703d"];
  return (
    <group>
      <B p={[0, h / 2, -0.15]} s={[w, h, 0.02]} m={M.wood(WALNUT)} />
      {[-1, 1].map((s) => (
        <B key={s} p={[(s * w) / 2, h / 2, 0]} s={[0.03, h, 0.32]} m={M.wood(WALNUT)} />
      ))}
      {Array.from({ length: shelves + 1 }).map((_, i) => (
        <B key={i} p={[0, (h / shelves) * i + 0.01, 0]} s={[w, 0.025, 0.32]} m={M.wood(WALNUT)} />
      ))}
      {Array.from({ length: shelves }).map((_, i) => {
        let x = -w / 2 + 0.05;
        const items: React.ReactNode[] = [];
        while (x < w / 2 - 0.12) {
          const bw = 0.025 + r() * 0.03, bh = 0.2 + r() * 0.12;
          if (r() < 0.12) {
            items.push(<Cy key={x} p={[x + 0.06, (h / shelves) * i + 0.1, 0]} rt={0.05} h={0.17} m={M.ceramic()} />);
            x += 0.16;
            continue;
          }
          items.push(<B key={x} p={[x + bw / 2, (h / shelves) * i + 0.025 + bh / 2, 0]} s={[bw, bh, 0.22]} m={M.plain(cols[Math.floor(r() * cols.length)], 0.8)} />);
          x += bw + 0.004;
        }
        return <group key={`s${i}`}>{items}</group>;
      })}
    </group>
  );
}

export function ConferenceTable({ len, night, seats }: { len: number; night: boolean; seats: number }) {
  const per = Math.max(2, Math.floor(seats / 2));
  return (
    <group>
      <B p={[0, 0.75, 0]} s={[1.25, 0.05, len]} r={0.02} m={M.wood("#5d4330")} />
      <B p={[0, 0.37, 0]} s={[0.5, 0.74, len - 0.8]} m={M.blackMetal()} />
      <B p={[0, 0.78, 0]} s={[0.3, 0.012, 0.15]} m={M.blackMetal()} />
      {Array.from({ length: per }).map((_, i) => {
        const z = -len / 2 + 0.5 + ((len - 1) / Math.max(1, per - 1)) * i;
        return (
          <group key={i}>
            <group position={[-0.95, 0, z]} rotation={[0, Math.PI / 2, 0]}>
              <OfficeChair color="#3b3f45" />
            </group>
            <group position={[0.95, 0, z]} rotation={[0, -Math.PI / 2, 0]}>
              <OfficeChair color="#3b3f45" />
            </group>
            <B p={[-0.45, 0.78, z]} s={[0.22, 0.008, 0.3]} m={M.plain("#f4f2ee")} />
          </group>
        );
      })}
      <B p={[0, 2.35, 0]} s={[0.25, 0.05, len - 0.4]} r={0.02} m={M.lamp(night, "#fff6e4")} />
    </group>
  );
}

export function WallScreen({ w = 1.9, night }: { w?: number; night: boolean }) {
  const h = w * 0.5625;
  return (
    <group>
      <B p={[0, 1.45, -0.02]} s={[w + 0.04, h + 0.04, 0.04]} r={0.01} m={M.blackGlass()} />
      <Plane p={[0, 1.45, 0.001]} w={w} h={h} m={M.screen(1, night)} />
    </group>
  );
}

export function ReceptionDesk({ w = 1.8, night }: { w?: number; night: boolean }) {
  return (
    <group>
      <B p={[0, 0.55, 0.1]} s={[w, 1.1, 0.12]} r={0.02} m={M.wood("#3e3128")} />
      {Array.from({ length: Math.floor(w / 0.07) }).map((_, i) => (
        <B key={i} p={[-w / 2 + 0.035 + i * 0.07, 0.55, 0.17]} s={[0.035, 1.08, 0.02]} m={M.wood("#7d5c42")} />
      ))}
      <B p={[0, 1.12, 0.05]} s={[w + 0.05, 0.04, 0.4]} r={0.01} m={M.marble()} />
      <B p={[0, 0.74, -0.2]} s={[w - 0.1, 0.03, 0.55]} m={M.lam("#efe9df")} />
      <B p={[0.3, 0.95, -0.25]} s={[0.5, 0.3, 0.02]} m={M.blackGlass()} />
      <Plane p={[0.3, 0.95, -0.239]} w={0.48} h={0.28} m={M.screen(1, night)} />
      <group position={[0.1, 0, -0.75]}>
        <OfficeChair />
      </group>
    </group>
  );
}

export function ProductShelf({ w = 2, h = 2.1 }: { w?: number; h?: number }) {
  const r = rng(Math.floor(w * 31));
  const cols = ["#c2703d", "#2f4858", "#e9dfcf", "#9a3b3b", "#d4a373", "#5d7b6f", "#1d3557", "#f0c75e"];
  return (
    <group>
      <B p={[0, h / 2, -0.18]} s={[w, h, 0.03]} m={M.lam("#f2efe8")} />
      {[0.25, 0.7, 1.15, 1.6, 2.05].map((y) => (
        <group key={y}>
          <B p={[0, y, 0]} s={[w, 0.025, 0.38]} m={M.wood(OAK)} />
          <B p={[0, y - 0.02, 0.17]} s={[w - 0.05, 0.01, 0.01]} m={M.lamp(false, "#fff6e4")} />
          {y < 2 &&
            Array.from({ length: Math.floor(w / 0.22) }).map((_, i) => {
              const bh = 0.15 + r() * 0.2;
              return <B key={i} p={[-w / 2 + 0.13 + i * 0.22, y + 0.015 + bh / 2, 0]} s={[0.16, bh, 0.2 + r() * 0.1]} r={0.01} m={M.plain(cols[Math.floor(r() * cols.length)], 0.6)} />;
            })}
        </group>
      ))}
    </group>
  );
}

export function DisplayTable({ night }: { night: boolean }) {
  const r = rng(7);
  const cols = ["#c2703d", "#2f4858", "#e9dfcf", "#9a3b3b", "#d4a373"];
  return (
    <group>
      <B p={[0, 0.45, 0]} s={[1.3, 0.9, 0.8]} r={0.02} m={M.wood(OAK)} />
      <B p={[0, 0.905, 0]} s={[1.32, 0.02, 0.82]} m={M.marble()} />
      {Array.from({ length: 6 }).map((_, i) => (
        <B key={i} p={[-0.45 + (i % 3) * 0.45, 0.95 + (i > 2 ? 0.02 : 0), i > 2 ? 0.2 : -0.18]} s={[0.3, 0.06 + r() * 0.06, 0.24]} r={0.01} m={M.fabric(cols[i % cols.length])} />
      ))}
      <Sp p={[0, 2.6, 0]} r={0.001} m={M.lamp(night)} />
    </group>
  );
}

export function CashCounter({ night }: { night: boolean }) {
  return (
    <group>
      <B p={[0, 0.5, 0]} s={[1.8, 1.0, 0.6]} r={0.02} m={M.wood("#3f2c20")} />
      <B p={[0, 1.02, 0]} s={[1.85, 0.04, 0.65]} m={M.marble()} />
      <B p={[0.4, 1.2, -0.05]} s={[0.35, 0.25, 0.02]} m={M.blackGlass()} />
      <Plane p={[0.4, 1.2, -0.039]} w={0.33} h={0.22} m={M.screen(1, night)} />
      <B p={[-0.3, 1.06, 0]} s={[0.3, 0.05, 0.25]} m={M.plain("#2a2b2e")} />
      <group position={[0, 0, -0.75]}>
        <OfficeChair />
      </group>
    </group>
  );
}

export function StorageRack({ w = 1.8, d = 0.5 }: { w?: number; d?: number }) {
  const r = rng(Math.floor(w * 53 + d * 11));
  const steel = M.plain("#7d8288", 0.5, 0.7);
  return (
    <group>
      {[-1, 1].map((sx) => [-1, 1].map((sz) => <B key={`${sx}${sz}`} p={[(sx * w) / 2, 1.0, (sz * d) / 2]} s={[0.04, 2.0, 0.04]} m={steel} />))}
      {[0.1, 0.55, 1.0, 1.45, 1.9].map((y) => (
        <group key={y}>
          <B p={[0, y, 0]} s={[w, 0.02, d]} m={steel} />
          {y < 1.8 &&
            Array.from({ length: Math.floor(w / 0.45) }).map((_, i) => {
              const bh = 0.2 + r() * 0.18;
              return <B key={i} p={[-w / 2 + 0.25 + i * 0.45, y + 0.01 + bh / 2, 0]} s={[0.4, bh, d - 0.08]} m={M.plain(r() < 0.75 ? "#b88d5e" : "#e8e2d6", 0.9)} />;
            })}
        </group>
      ))}
    </group>
  );
}

export function CoffeeMachine() {
  return (
    <group>
      <B p={[0, 0.2, 0]} s={[0.3, 0.4, 0.36]} r={0.02} m={M.plain("#1f1f21", 0.35, 0.5)} />
      <B p={[0, 0.12, 0.12]} s={[0.18, 0.01, 0.1]} m={M.chrome()} />
      <Cy p={[0, 0.17, 0.12]} rt={0.035} rb={0.03} h={0.08} m={M.ceramic()} />
    </group>
  );
}

export function CafeTable({ chairs = 2 }: { chairs?: number }) {
  return (
    <group>
      <Cy p={[0, 0.74, 0]} rt={0.38} h={0.03} m={M.lam("#f1efea")} />
      <Cy p={[0, 0.37, 0]} rt={0.03} h={0.74} m={M.blackMetal()} seg={8} />
      <Cy p={[0, 0.01, 0]} rt={0.22} h={0.02} m={M.blackMetal()} />
      {Array.from({ length: chairs }).map((_, i) => {
        const a = (i / chairs) * Math.PI * 2;
        return (
          <group key={i} position={[Math.sin(a) * 0.62, 0, Math.cos(a) * 0.62]} rotation={[0, a + Math.PI, 0]}>
            <DiningChair fabric="#b9774a" />
          </group>
        );
      })}
    </group>
  );
}

/* ================================================================== photo-scanned replacements
 * Same props & footprint as the hand-built pieces above (which stay as the loading fallback).
 */

/** warm greige velvet, to sit with the smoked-walnut and cream-marble finishes */
const SOFA_VELVET = "#cdbb9f";

export function Sofa(props: { len?: number; color?: string; accent?: string }) {
  const len = props.len ?? 2.2;
  // Wayfair's scanned curved velvet sofa (2.2 × 1.0 m); short slots keep the hand-built loveseat
  if (len < 1.7) return <SofaProc {...props} />;
  return (
    <group>
      <Real id="GlamVelvetSofa" w={len} h={0.8} d={1.05} tint={{ fabric: SOFA_VELVET }} fallback={<SofaProc {...props} />} />
      {/* scatter cushions */}
      {/* one scatter cushion, leaning into the back */}
      <B p={[-len * 0.18, 0.6, -0.2]} s={[0.42, 0.4, 0.12]} r={0.08} m={M.velvet(props.accent ?? "#b9774a")} rot={[-0.3, 0.15, 0.03]} />
    </group>
  );
}

export function CoffeeTable(props: { w?: number; d?: number }) {
  // round marble-top table on a bent black-steel base (scanned), with a ceramic vase on it
  const D = Math.min(0.9, Math.max(0.6, (props.w ?? 1.1) * 0.8));
  return (
    <group>
      <Real id="coffee_table_round_01" w={D} h={0.42} d={D} fallback={<CoffeeTableProc {...props} />} />
      <group position={[D * 0.18, 0.42, -D * 0.1]}>
        <Real id="ceramic_vase_01" w={0.2} h={0.24} d={0.2} />
      </group>
    </group>
  );
}

/** scanned leather-and-oak lounge chair (accent seat beside the sofa or in a bedroom corner) */
export function AccentChair() {
  return <Real id="modern_arm_chair_01" w={0.72} h={0.8} d={0.82} fallback={<LoungeChairProc />} />;
}

/** Wayfair velvet side chair, recoloured (dressing table / study seat) */
export function VelvetChair({ color = "#b9774a" }: { color?: string }) {
  return <Real id="SheenChair" w={0.62} h={0.7} d={0.56} tint={{ fabric: color, wood: "#3d2c22" }} fallback={<DiningChairProc fabric={color} />} />;
}

/** small decor on consoles and TV units */
export function Decor({ w = 1 }: { w?: number }) {
  return (
    <group>
      <group position={[-w * 0.32, 0, 0]}>
        <Real id="ceramic_vase_03" w={0.16} h={0.22} d={0.16} />
      </group>
      <group position={[w * 0.3, 0, 0.02]} rotation={[0, -0.25, 0]}>
        <Real id="standing_picture_frame_01" w={0.24} h={0.3} d={0.08} />
      </group>
    </group>
  );
}

export function DiningChair(props: { fabric?: string }) {
  return <DiningChairProc {...props} />;
}

export function Nightstand(props: { night: boolean }) {
  return <NightstandProc {...props} />;
}

export function CeilingFan({ y = 2.9 }: { y?: number }) {
  return (
    <group position={[0, y, 0]}>
      <Real id="ceiling_fan" w={1.3} h={0.45} d={1.3} anchor="ceiling" shadows={false} fallback={<CeilingFanProc y={0} />} />
    </group>
  );
}

const PLANT_MODEL = { flower: "potted_plant_02", bushy: "potted_plant_02", money: "calathea_orbifolia_01", areca: "pachira_aquatica_01", snake: "potted_plant_04" } as const;

export function PottedPlant(props: { kind?: "bushy" | "snake" | "areca" | "flower" | "money"; size?: number; p?: V3; pot?: "ceramic" | "terracotta" | "black"; flowers?: string }) {
  const kind = props.kind ?? "bushy";
  const s = props.size ?? 1;
  const H = (kind === "areca" ? 1.35 : kind === "snake" ? 0.75 : 1.0) * s;
  return (
    <group position={props.p ?? [0, 0, 0]}>
      <Real id={PLANT_MODEL[kind]} w={0.75 * s} h={H} d={0.75 * s} fallback={<PottedPlantProc {...props} p={[0, 0, 0]} />} />
    </group>
  );
}

export function LoungeChair(props: { cushion?: string }) {
  return <Real id="mid_century_lounge_chair" w={0.75} h={0.85} d={0.8} fallback={<LoungeChairProc {...props} />} />;
}

export function SideTable(props: { tea?: boolean }) {
  return <Real id="side_table_01" w={0.5} h={0.55} d={0.5} fallback={<SideTableProc {...props} />} />;
}
