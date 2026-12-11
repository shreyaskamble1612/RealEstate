"use client";
/**
 * Warm-luxury finishes for the walkthrough: false ceilings with cove LEDs and recessed lights, fluted walnut feature
 * walls behind the beds, brass floor lamps, lit open wardrobes. Pieces face +z with their back at -depth/2, like
 * everything in pieces.tsx.
 */
import type { Room } from "@/data/project";
import { WALL_H, WALL_T } from "../layout";
import { M, B, Cy, Sp, Tor } from "./kit";

const IN = WALL_T + 0.01;
const WALNUT = "#6b4a33";
const WALNUT_DARK = "#4a3324";

/* ------------------------------------------------------------------ ceiling */

/**
 * Gypsum false ceiling: a dropped band round the room with a warm LED cove washing the raised centre, recessed
 * downlights in the band, and one warm light for the room.
 */
export function CoveCeiling({ r, night, band = 0.5 }: { r: Room; night: boolean; band?: number }) {
  const x0 = r.x + IN, x1 = r.x + r.w - IN, z0 = r.z + IN, z1 = r.z + r.d - IN;
  const w = x1 - x0, d = z1 - z0;
  if (w < 1.6 || d < 1.6) return null;
  const bw = Math.min(band, w * 0.22, d * 0.22);
  const drop = 0.26, yB = WALL_H - drop; // underside of the band
  const g = M.gypsum();
  const led = M.led();
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  // recessed spots along the middle of the band
  const spots: [number, number][] = [];
  const run = (ax: number, az: number, bx: number, bz: number) => {
    const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 1.2));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      spots.push([ax + (bx - ax) * t, az + (bz - az) * t]);
    }
  };
  run(x0 + bw / 2, z0 + bw / 2, x1 - bw / 2, z0 + bw / 2);
  run(x0 + bw / 2, z1 - bw / 2, x1 - bw / 2, z1 - bw / 2);
  if (d > 3.2) {
    run(x0 + bw / 2, z0 + bw * 1.5, x0 + bw / 2, z1 - bw * 1.5);
    run(x1 - bw / 2, z0 + bw * 1.5, x1 - bw / 2, z1 - bw * 1.5);
  }
  const area = w * d;
  return (
    <group>
      {/* the band */}
      <B p={[cx, yB + drop / 2, z0 + bw / 2]} s={[w, drop, bw]} m={g} />
      <B p={[cx, yB + drop / 2, z1 - bw / 2]} s={[w, drop, bw]} m={g} />
      <B p={[x0 + bw / 2, yB + drop / 2, cz]} s={[bw, drop, d - bw * 2]} m={g} />
      <B p={[x1 - bw / 2, yB + drop / 2, cz]} s={[bw, drop, d - bw * 2]} m={g} />
      {/* LED cove: a glowing line along the inner top edge of the band */}
      <B p={[cx, WALL_H - 0.03, z0 + bw + 0.012]} s={[w - bw * 2, 0.045, 0.03]} m={led} />
      <B p={[cx, WALL_H - 0.03, z1 - bw - 0.012]} s={[w - bw * 2, 0.045, 0.03]} m={led} />
      <B p={[x0 + bw + 0.012, WALL_H - 0.03, cz]} s={[0.03, 0.045, d - bw * 2]} m={led} />
      <B p={[x1 - bw - 0.012, WALL_H - 0.03, cz]} s={[0.03, 0.045, d - bw * 2]} m={led} />
      {/* recessed spots */}
      {spots.map(([x, z], i) => (
        <group key={i}>
          <Cy p={[x, yB - 0.004, z]} rt={0.06} h={0.008} m={M.brass()} seg={16} />
          <Cy p={[x, yB - 0.01, z]} rt={0.04} h={0.008} m={M.led("#fff0d6")} seg={16} />
        </group>
      ))}
      <pointLight position={[cx, WALL_H - 0.45, cz]} intensity={(night ? 7 : 2.2) * Math.min(2.2, Math.max(0.8, area / 12))} distance={Math.max(w, d) * 1.6 + 1} decay={2} color="#ffd6a0" />
    </group>
  );
}

/* ------------------------------------------------------------------ bedroom */

/**
 * Feature wall behind the bed: fluted walnut veneer from floor to the ceiling band, concealed LED lines either side
 * of the headboard and along the top, brass wall sconces over the bedside tables. `w` = whole wall length to cover.
 */
export function BedPanel({ w, bedW, night }: { w: number; bedW: number; night: boolean }) {
  const H = WALL_H - 0.3;
  const n = Math.max(4, Math.round(w / 0.075));
  const fw = w / n;
  const led = M.led();
  return (
    <group>
      <B p={[0, H / 2, -0.015]} s={[w, H, 0.03]} m={M.wood(WALNUT_DARK)} />
      {Array.from({ length: n }, (_, i) => (
        <B key={i} p={[-w / 2 + fw * (i + 0.5), H / 2, 0.006]} s={[fw * 0.62, H, 0.024]} r={0.008} m={M.wood(WALNUT)} />
      ))}
      {/* LED lines framing the headboard and the top of the panel */}
      {[-1, 1].map((k) => (
        <B key={k} p={[k * (bedW / 2 + 0.22), 1.55, 0.022]} s={[0.018, 1.7, 0.012]} m={led} />
      ))}
      <B p={[0, H - 0.04, 0.03]} s={[w, 0.02, 0.03]} m={led} />
      {/* sconces */}
      {[-1, 1].map((k) => (
        <group key={`s${k}`} position={[k * (bedW / 2 + 0.47), 1.32, 0.03]}>
          <B p={[0, 0, 0.01]} s={[0.06, 0.18, 0.02]} m={M.brass()} />
          <Cy p={[0, 0, 0.09]} rt={0.01} h={0.16} m={M.brass()} rot={[Math.PI / 2, 0, 0]} seg={8} />
          <Cy p={[0, -0.02, 0.18]} rt={0.055} rb={0.08} h={0.14} m={M.shade(night)} open />
          <Sp p={[0, -0.03, 0.18]} r={0.03} m={M.lamp(night)} />
        </group>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ living */

/** brass arc floor lamp; the shade hangs `reach` in front of the base */
export function ArcLamp({ night, reach = 0.9 }: { night: boolean; reach?: number }) {
  return (
    <group>
      <Cy p={[0, 0.02, 0]} rt={0.17} h={0.04} m={M.marble()} seg={24} />
      <Cy p={[0, 0.9, 0]} rt={0.014} h={1.8} m={M.brass()} seg={8} />
      <Tor p={[0, 1.8, reach / 2]} R={reach / 2} t={0.013} m={M.brass()} rot={[0, Math.PI / 2, 0]} arc={Math.PI} />
      <Cy p={[0, 1.7, reach]} rt={0.09} rb={0.2} h={0.2} m={M.brass()} open />
      <Sp p={[0, 1.62, reach]} r={0.05} m={M.lamp(night)} />
      {/* always mounted (off by day): a light appearing at night would recompile every material */}
      <pointLight position={[0, 1.4, reach]} intensity={night ? 2.5 : 0} distance={4} decay={2} color="#ffcf90" />
    </group>
  );
}

/** round tufted ottoman / pouf */
export function Ottoman({ r = 0.42, color = "#c79a6b" }: { r?: number; color?: string }) {
  return (
    <group>
      <Cy p={[0, 0.2, 0]} rt={r} h={0.36} m={M.velvet(color)} seg={28} />
      <Cy p={[0, 0.385, 0]} rt={r - 0.03} h={0.03} m={M.velvet(color)} seg={28} />
      <Cy p={[0, 0.01, 0]} rt={r - 0.04} h={0.02} m={M.brass()} seg={28} />
    </group>
  );
}

/* ------------------------------------------------------------------ wardrobes */

const CLOTHES = ["#e8e1d6", "#2f3a4a", "#b98a5c", "#f3efe8", "#6d2f2a", "#8b8f7a", "#d5c3a5", "#3b3b3d", "#a7b4c2"];

/** the inside of a wardrobe bay: a hanging rail with clothes over two shelves of folded stacks, lit from the top */
export function WardrobeBay({ w, night, seed = 0 }: { w: number; night: boolean; seed?: number }) {
  const n = Math.max(3, Math.floor(w / 0.07));
  return (
    <group>
      <B p={[0, 1.1, -0.27]} s={[w, 2.2, 0.02]} m={M.glow(night)} />
      <Cy p={[0, 1.85, -0.02]} rt={0.012} h={w - 0.04} m={M.brass()} rot={[0, 0, Math.PI / 2]} seg={8} />
      {Array.from({ length: n }, (_, i) => {
        const c = CLOTHES[(i * 7 + seed) % CLOTHES.length];
        const long = (i + seed) % 4 === 0;
        const h = long ? 1.1 : 0.78;
        return <B key={i} p={[-w / 2 + 0.05 + (i * (w - 0.1)) / Math.max(1, n - 1), 1.84 - h / 2, -0.02]} s={[0.04, h, 0.46]} r={0.015} m={M.fabric(c)} />;
      })}
      {[0.32, 0.62].map((y, k) => (
        <group key={y}>
          <B p={[0, y, -0.02]} s={[w, 0.025, 0.5]} m={M.wood(WALNUT)} />
          {Array.from({ length: Math.max(1, Math.floor(w / 0.32)) }, (_, i) => (
            <B key={i} p={[-w / 2 + 0.18 + i * 0.32, y + 0.08, 0]} s={[0.26, 0.13, 0.3]} r={0.02} m={M.fabric(CLOTHES[(i * 3 + k + seed) % CLOTHES.length])} />
          ))}
        </group>
      ))}
      <B p={[0, 2.14, 0.0]} s={[w - 0.04, 0.012, 0.012]} m={M.led()} />
    </group>
  );
}

/** open walk-in shelving: walnut frame, lit bays with clothes, LED under each shelf */
export function OpenWardrobe({ w, night }: { w: number; night: boolean }) {
  const bays = Math.max(1, Math.round(w / 0.9));
  const bw = w / bays;
  const frame = M.wood(WALNUT_DARK);
  return (
    <group>
      <B p={[0, 2.27, 0]} s={[w, 0.06, 0.6]} m={frame} />
      <B p={[0, 0.03, 0]} s={[w, 0.06, 0.6]} m={frame} />
      {Array.from({ length: bays + 1 }, (_, i) => (
        <B key={`v${i}`} p={[-w / 2 + i * bw, 1.15, 0]} s={[0.035, 2.3, 0.6]} m={frame} />
      ))}
      {Array.from({ length: bays }, (_, i) => (
        <group key={i} position={[-w / 2 + bw * (i + 0.5), 0, 0]}>
          <WardrobeBay w={bw - 0.05} night={night} seed={i * 3} />
        </group>
      ))}
    </group>
  );
}
