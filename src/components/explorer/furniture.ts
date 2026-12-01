import type { Room } from "@/data/project";

export interface Item {
  p: [number, number, number];
  s: [number, number, number];
  c: string;
  shape?: "box" | "cyl" | "sph";
  ry?: number;
  glow?: boolean;
}

const WOOD = "#7a5a40";
const DARK = "#2f2f33";
const WHITE = "#f4f2ee";
const FABRIC = "#5f6f84";

function plant(x: number, z: number, h = 1.2): Item[] {
  return [
    { p: [x, 0.22, z], s: [0.36, 0.44, 0.36], c: "#8b6a4e", shape: "cyl" },
    { p: [x, 0.44 + h * 0.4, z], s: [0.6, h * 0.8, 0.6], c: "#4f7a45", shape: "sph" },
  ];
}

function chair(x: number, z: number, c = "#3e3a36"): Item[] {
  return [
    { p: [x, 0.45, z], s: [0.45, 0.06, 0.45], c },
    { p: [x, 0.22, z], s: [0.36, 0.44, 0.36], c: DARK },
  ];
}

export function furnish(r: Room): Item[] {
  const x0 = r.x, z0 = r.z, x1 = r.x + r.w, z1 = r.z + r.d;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const w = r.w, d = r.d;
  const out: Item[] = [];

  switch (r.kind) {
    case "living": {
      out.push({ p: [x1 - 1.6, 0.012, cz], s: [2.8, 0.02, 2.2], c: "#d8cdb9" });
      // sofa
      out.push({ p: [x1 - 0.6, 0.22, cz], s: [0.9, 0.44, 2.4], c: FABRIC });
      out.push({ p: [x1 - 0.2, 0.62, cz], s: [0.2, 0.5, 2.4], c: FABRIC });
      out.push({ p: [x1 - 0.6, 0.38, cz - 1.25], s: [0.9, 0.3, 0.15], c: FABRIC });
      out.push({ p: [x1 - 0.6, 0.38, cz + 1.25], s: [0.9, 0.3, 0.15], c: FABRIC });
      out.push({ p: [x1 - 0.55, 0.52, cz - 0.6], s: [0.5, 0.3, 0.1], c: "#c9a45c", ry: 0.2 });
      // coffee table
      out.push({ p: [x1 - 1.8, 0.2, cz], s: [0.65, 0.38, 1.15], c: WOOD });
      // tv wall
      out.push({ p: [x0 + 0.22, 0.25, cz], s: [0.42, 0.5, 2.1], c: "#3b3734" });
      out.push({ p: [x0 + 0.12, 1.25, cz], s: [0.05, 0.75, 1.35], c: "#0d0d10", glow: true });
      // dining
      if (d >= 6 && w >= 5) {
        const tx = x0 + Math.min(2.2, w * 0.35), tz = z0 + 1.5;
        out.push({ p: [tx, 0.74, tz], s: [1.7, 0.05, 0.95], c: "#5b4330" });
        out.push({ p: [tx, 0.36, tz], s: [1.2, 0.72, 0.5], c: "#3d2d21" });
        for (const dx of [-0.55, 0.55]) for (const dz of [-0.72, 0.72]) out.push(...chair(tx + dx, tz + dz, "#b39a7c"));
        out.push({ p: [tx, 2.2, tz], s: [0.5, 0.25, 0.5], c: "#e7d4a6", shape: "sph", glow: true });
      }
      out.push(...plant(x0 + 0.45, z1 - 0.45, 1.4));
      out.push(...plant(x1 - 0.4, z0 + 0.4, 1.0));
      break;
    }
    case "bedroom":
    case "master": {
      const bw = r.kind === "master" ? 1.9 : 1.6;
      const by = Math.min(cz, z1 - bw / 2 - 0.5);
      out.push({ p: [x0 + 1.15, 0.22, by], s: [2.1, 0.44, bw + 0.1], c: WOOD });
      out.push({ p: [x0 + 1.2, 0.52, by], s: [1.95, 0.18, bw - 0.05], c: WHITE });
      out.push({ p: [x0 + 1.55, 0.63, by], s: [1.2, 0.05, bw], c: r.kind === "master" ? "#8c6d5a" : "#6e8a8f" });
      for (const dz of [-0.42, 0.42]) out.push({ p: [x0 + 0.38, 0.68, by + dz * (bw / 1.8)], s: [0.32, 0.14, 0.62], c: WHITE });
      out.push({ p: [x0 + 0.08, 0.75, by], s: [0.08, 1.3, bw + 0.3], c: "#5e4636" });
      for (const s of [-1, 1]) {
        const nz = by + s * (bw / 2 + 0.35);
        if (nz > z0 + 0.3 && nz < z1 - 0.3) {
          out.push({ p: [x0 + 0.3, 0.25, nz], s: [0.45, 0.5, 0.45], c: "#6b4f3a" });
          out.push({ p: [x0 + 0.3, 0.65, nz], s: [0.22, 0.3, 0.22], c: "#f1dfb5", shape: "cyl", glow: true });
        }
      }
      if (w >= 3.3) out.push({ p: [x1 - 0.33, 1.1, z0 + Math.min(1.4, d / 2)], s: [0.6, 2.2, Math.min(2.2, d - 1.2)], c: "#d9cbb5" });
      if (r.kind === "master") out.push(...plant(x1 - 0.4, z1 - 0.4, 1.1));
      break;
    }
    case "kitchen": {
      out.push({ p: [x0 + (w - 0.9) / 2, 0.45, z0 + 0.32], s: [w - 0.9, 0.9, 0.6], c: "#e9e4dc" });
      out.push({ p: [x0 + (w - 0.9) / 2, 0.92, z0 + 0.32], s: [w - 0.9, 0.04, 0.64], c: DARK });
      out.push({ p: [x0 + (w - 0.9) / 2, 1.95, z0 + 0.2], s: [w - 1.1, 0.7, 0.35], c: "#cdbba1" });
      out.push({ p: [x0 + 0.32, 0.45, z0 + 0.6 + (d - 1.4) / 2], s: [0.6, 0.9, d - 1.4], c: "#e9e4dc" });
      out.push({ p: [x0 + 0.32, 0.92, z0 + 0.6 + (d - 1.4) / 2], s: [0.64, 0.04, d - 1.4], c: DARK });
      out.push({ p: [x1 - 0.42, 0.95, z0 + 0.42], s: [0.72, 1.9, 0.7], c: "#c8ccd0" });
      out.push({ p: [x0 + 1.4, 0.95, z0 + 0.3], s: [0.6, 0.02, 0.45], c: "#111" });
      if (w * d > 13) out.push({ p: [cx + 0.3, 0.45, cz + 0.4], s: [1.4, 0.9, 0.7], c: "#8b6b50" });
      break;
    }
    case "bath": {
      out.push({ p: [x0 + 0.35, 0.2, z0 + 0.45], s: [0.4, 0.4, 0.6], c: WHITE });
      out.push({ p: [x0 + 0.18, 0.55, z0 + 0.45], s: [0.15, 0.4, 0.45], c: WHITE });
      out.push({ p: [x1 - 0.3, 0.42, z0 + 0.55], s: [0.5, 0.84, 0.8], c: "#6a5442" });
      out.push({ p: [x1 - 0.06, 1.5, z0 + 0.55], s: [0.02, 0.8, 0.7], c: "#c9d6dd" });
      out.push({ p: [cx, 0.03, z1 - 0.48], s: [w - 0.25, 0.06, 0.85], c: "#cfd5d8" });
      out.push({ p: [cx, 1.0, z1 - 0.95], s: [w - 0.25, 2.0, 0.03], c: "#bcd5e0" });
      break;
    }
    case "foyer": {
      out.push({ p: [x0 + 0.22, 0.42, cz], s: [0.38, 0.84, Math.min(1.4, d - 1)], c: "#5b4330" });
      out.push({ p: [x0 + 0.07, 1.5, cz], s: [0.03, 0.9, 0.7], c: "#c9d6dd" });
      out.push(...plant(x1 - 0.35, z1 - 0.4, 0.9));
      break;
    }
    case "balcony": {
      const n = Math.max(1, Math.floor(w / 3));
      for (let i = 0; i < n; i++) {
        const bx = x0 + (w / n) * (i + 0.5);
        out.push({ p: [bx - 0.5, 0.38, cz], s: [0.55, 0.76, 0.55], c: "#a27b52" });
        out.push({ p: [bx + 0.5, 0.38, cz], s: [0.55, 0.76, 0.55], c: "#a27b52" });
        out.push({ p: [bx, 0.28, cz], s: [0.5, 0.56, 0.5], c: "#e2dcd2", shape: "cyl" });
      }
      out.push(...plant(x0 + 0.35, cz, 0.8));
      out.push(...plant(x1 - 0.35, cz, 0.8));
      break;
    }
    case "utility": {
      out.push({ p: [x0 + 0.4, 0.43, z0 + 0.45], s: [0.6, 0.86, 0.6], c: WHITE });
      out.push({ p: [x1 - 0.35, 0.45, z0 + 0.6], s: [0.55, 0.9, 1.0], c: "#bdb7ad" });
      break;
    }
    case "office": {
      const cols = Math.max(1, Math.floor((w - 1) / 2.2));
      const rows = Math.max(1, Math.floor((d - 1.5) / 2.1));
      for (let i = 0; i < cols; i++)
        for (let j = 0; j < rows; j++) {
          const dx = x0 + 1.1 + i * 2.2 + 0.4, dz = z0 + 1.4 + j * 2.1;
          out.push({ p: [dx, 0.74, dz], s: [1.4, 0.04, 0.7], c: "#e8e2d6" });
          out.push({ p: [dx, 0.37, dz], s: [1.3, 0.72, 0.05], c: DARK });
          out.push({ p: [dx, 1.0, dz - 0.2], s: [0.55, 0.35, 0.03], c: "#111", glow: true });
          out.push(...chair(dx, dz + 0.55));
        }
      out.push(...plant(x1 - 0.4, z1 - 0.4, 1.4));
      break;
    }
    case "cabin": {
      out.push({ p: [cx, 0.74, cz], s: [1.6, 0.05, 0.8], c: "#5b4330" });
      out.push({ p: [cx, 0.37, cz], s: [1.4, 0.72, 0.6], c: "#3d2d21" });
      out.push({ p: [cx, 0.55, cz - 0.75], s: [0.6, 1.1, 0.6], c: "#222" });
      out.push(...chair(cx - 0.45, cz + 0.8, "#8b7355"), ...chair(cx + 0.45, cz + 0.8, "#8b7355"));
      out.push({ p: [x1 - 0.22, 1.0, cz], s: [0.35, 2.0, Math.min(2, d - 1)], c: "#6b4f3a" });
      break;
    }
    case "conference": {
      const tl = Math.max(1.5, d - 2.6);
      out.push({ p: [cx, 0.74, cz], s: [1.3, 0.06, tl], c: "#4a3627" });
      out.push({ p: [cx, 0.37, cz], s: [0.6, 0.72, tl - 0.6], c: DARK });
      const n = Math.floor(tl / 0.8);
      for (let i = 0; i < n; i++) {
        const zz = cz - tl / 2 + 0.4 + i * 0.8;
        out.push(...chair(cx - 0.95, zz), ...chair(cx + 0.95, zz));
      }
      out.push({ p: [cx, 1.4, z0 + 0.08], s: [2.0, 1.1, 0.05], c: "#0d0d10", glow: true });
      break;
    }
    case "pantry": {
      out.push({ p: [cx, 0.45, z0 + 0.32], s: [w - 0.3, 0.9, 0.6], c: "#e9e4dc" });
      out.push({ p: [cx, 0.92, z0 + 0.32], s: [w - 0.3, 0.04, 0.64], c: DARK });
      out.push({ p: [cx, 0.38, cz + 0.5], s: [0.8, 0.76, 0.8], c: "#8b6b50", shape: "cyl" });
      break;
    }
    case "showroom": {
      for (const sx of [x0 + 0.3, x1 - 0.3]) for (let k = 0; k < 3; k++) out.push({ p: [sx, 0.4 + k * 0.6, cz], s: [0.45, 0.06, d - 1.6], c: "#d8d2c6" });
      for (const sx of [x0 + 0.3, x1 - 0.3]) out.push({ p: [sx, 0.9, cz], s: [0.5, 1.8, 0.06], c: "#9c8d78" });
      for (const dx of [-2.2, 0, 2.2]) out.push({ p: [cx + dx, 0.45, cz + 0.4], s: [1.3, 0.9, 1.3], c: "#c9b28a" });
      out.push({ p: [cx, 0.55, z0 + 0.7], s: [2.6, 1.1, 0.6], c: "#3b3734" });
      out.push(...plant(x0 + 0.6, z1 - 0.5, 1.4), ...plant(x1 - 0.6, z1 - 0.5, 1.4));
      break;
    }
    case "storage": {
      for (let k = 0; k < 3; k++) out.push({ p: [x0 + 0.8 + k * 1.2, 0.9, cz], s: [0.5, 1.8, d - 1], c: "#8f8a82" });
      break;
    }
  }
  return out;
}
