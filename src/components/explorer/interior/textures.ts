import * as THREE from "three";
import { rng } from "../world/noise";

const cache = new Map<string, THREE.Texture>();

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return { c, g: c.getContext("2d")! };
}

function done(key: string, c: HTMLCanvasElement, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  cache.set(key, t);
  return t;
}

function hit(key: string) {
  return cache.get(key);
}

/** wood grain; `planks` adds floor-board seams */
export function woodTex(base: string, planks = false) {
  const key = `wood-${base}-${planks}`;
  const h = hit(key);
  if (h) return h;
  const S = 512;
  const { c, g } = canvas(S, S);
  const r = rng(base.length * 31 + (planks ? 7 : 1));
  const col = new THREE.Color(base);
  const rows = planks ? 6 : 1;
  const rh = S / rows;
  for (let k = 0; k < rows; k++) {
    const shade = planks ? 0.86 + r() * 0.24 : 1;
    const cc = col.clone().multiplyScalar(shade);
    g.fillStyle = `#${cc.getHexString()}`;
    g.fillRect(0, k * rh, S, rh);
    // grain streaks
    for (let i = 0; i < 70; i++) {
      const y = k * rh + r() * rh;
      const dark = r() > 0.5;
      g.strokeStyle = dark ? `rgba(40,22,10,${0.06 + r() * 0.12})` : `rgba(255,235,200,${0.04 + r() * 0.08})`;
      g.lineWidth = 0.6 + r() * 1.6;
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= S; x += 32) g.lineTo(x, y + Math.sin(x / (40 + r() * 60) + i) * (2 + r() * 3));
      g.stroke();
    }
    // knots
    if (r() > 0.6) {
      g.fillStyle = "rgba(50,28,12,0.25)";
      g.beginPath();
      g.ellipse(r() * S, k * rh + rh / 2, 10 + r() * 8, 4 + r() * 3, 0, 0, Math.PI * 2);
      g.fill();
    }
    if (planks) {
      g.fillStyle = "rgba(30,18,10,0.55)";
      g.fillRect(0, k * rh, S, 2);
      const off = r() * S;
      g.fillRect(off, k * rh, 2, rh);
    }
  }
  return done(key, c);
}

export function fabricTex(base: string) {
  const key = `fab-${base}`;
  const h = hit(key);
  if (h) return h;
  const S = 256;
  const { c, g } = canvas(S, S);
  g.fillStyle = base;
  g.fillRect(0, 0, S, S);
  const r = rng(13);
  for (let y = 0; y < S; y += 2) {
    g.fillStyle = `rgba(0,0,0,${0.04 + r() * 0.05})`;
    g.fillRect(0, y, S, 1);
  }
  for (let x = 0; x < S; x += 2) {
    g.fillStyle = `rgba(255,255,255,${0.03 + r() * 0.04})`;
    g.fillRect(x, 0, 1, S);
  }
  for (let k = 0; k < 1500; k++) {
    g.fillStyle = r() > 0.5 ? "rgba(0,0,0,0.06)" : "rgba(255,255,255,0.05)";
    g.fillRect(r() * S, r() * S, 2, 2);
  }
  return done(key, c);
}

/** polished marble / vitrified tile with soft veins and tile joints */
export function marbleTex(base = "#ece6dc", vein = "rgba(120,110,100,0.35)", tiles = 1) {
  const key = `marble-${base}-${tiles}`;
  const h = hit(key);
  if (h) return h;
  const S = 512;
  const { c, g } = canvas(S, S);
  g.fillStyle = base;
  g.fillRect(0, 0, S, S);
  const r = rng(29);
  for (let i = 0; i < 14; i++) {
    g.strokeStyle = vein;
    g.lineWidth = 0.5 + r() * 2;
    g.beginPath();
    let x = r() * S, y = r() * S;
    g.moveTo(x, y);
    for (let k = 0; k < 12; k++) {
      x += (r() - 0.3) * 60;
      y += (r() - 0.5) * 60;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  for (let k = 0; k < 3000; k++) {
    g.fillStyle = `rgba(0,0,0,${r() * 0.03})`;
    g.fillRect(r() * S, r() * S, 3, 3);
  }
  if (tiles > 1) {
    g.fillStyle = "rgba(90,80,70,0.45)";
    const step = S / tiles;
    for (let i = 0; i <= tiles; i++) {
      g.fillRect(i * step - 1, 0, 2, S);
      g.fillRect(0, i * step - 1, S, 2);
    }
  }
  return done(key, c);
}

export function graniteTex(base = "#2a2826") {
  const key = `granite-${base}`;
  const h = hit(key);
  if (h) return h;
  const S = 256;
  const { c, g } = canvas(S, S);
  g.fillStyle = base;
  g.fillRect(0, 0, S, S);
  const r = rng(41);
  for (let k = 0; k < 6000; k++) {
    const v = r();
    g.fillStyle = v > 0.8 ? "rgba(200,190,175,0.5)" : v > 0.5 ? "rgba(90,70,60,0.5)" : "rgba(0,0,0,0.4)";
    g.fillRect(r() * S, r() * S, 1 + r() * 2.5, 1 + r() * 2.5);
  }
  return done(key, c);
}

/** square tiles with grout (bathroom / kitchen dado / balcony) */
export function tileTex(base: string, n: number, grout = "rgba(120,115,108,0.8)", glossy = false) {
  const key = `tile-${base}-${n}-${glossy}`;
  const h = hit(key);
  if (h) return h;
  const S = 512;
  const { c, g } = canvas(S, S);
  const r = rng(n * 7 + base.length);
  const step = S / n;
  const col = new THREE.Color(base);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const cc = col.clone().multiplyScalar(0.93 + r() * 0.12);
      g.fillStyle = `#${cc.getHexString()}`;
      g.fillRect(i * step, j * step, step, step);
      if (glossy) {
        g.fillStyle = "rgba(255,255,255,0.08)";
        g.fillRect(i * step + step * 0.1, j * step + step * 0.1, step * 0.35, step * 0.8);
      }
    }
  g.fillStyle = grout;
  for (let i = 0; i <= n; i++) {
    g.fillRect(i * step - 1.5, 0, 3, S);
    g.fillRect(0, i * step - 1.5, S, 3);
  }
  return done(key, c);
}

export function rugTex(variant: number) {
  const key = `rug-${variant}`;
  const h = hit(key);
  if (h) return h;
  const W = 512, H = 384;
  const { c, g } = canvas(W, H);
  const pals = [
    ["#d9cbb2", "#8c6d52", "#3e4a5c", "#b89b74"],
    ["#c9bfae", "#5c6b73", "#a3503c", "#e6dccb"],
    ["#e4dacb", "#7a8a7c", "#c2a37a", "#4e4a46"],
  ];
  const p = pals[variant % pals.length];
  g.fillStyle = p[0];
  g.fillRect(0, 0, W, H);
  g.strokeStyle = p[1];
  g.lineWidth = 14;
  g.strokeRect(22, 22, W - 44, H - 44);
  g.lineWidth = 4;
  g.strokeStyle = p[2];
  g.strokeRect(46, 46, W - 92, H - 92);
  g.fillStyle = p[3];
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 3; j++) {
      g.save();
      g.translate(110 + i * 75, 120 + j * 72);
      g.rotate(Math.PI / 4);
      g.fillRect(-16, -16, 32, 32);
      g.restore();
    }
  const r = rng(5);
  for (let k = 0; k < 5000; k++) {
    g.fillStyle = r() > 0.5 ? "rgba(0,0,0,0.05)" : "rgba(255,255,255,0.05)";
    g.fillRect(r() * W, r() * H, 2, 2);
  }
  return done(key, c);
}

/** a bright landscape on the TV / monitors */
export function screenTex(variant: number) {
  const key = `screen-${variant}`;
  const h = hit(key);
  if (h) return h;
  const W = 512, H = 288;
  const { c, g } = canvas(W, H);
  if (variant === 1) {
    // spreadsheet / dashboard look for office monitors
    g.fillStyle = "#f4f6f8";
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#2f6fb5";
    g.fillRect(0, 0, W, 26);
    g.fillStyle = "#dfe6ee";
    for (let y = 40; y < H; y += 18) g.fillRect(14, y, W - 28, 1);
    const r = rng(3);
    for (let i = 0; i < 9; i++) {
      g.fillStyle = ["#4a90d9", "#e3a33b", "#5cb270"][i % 3];
      const bh = 30 + r() * 90;
      g.fillRect(300 + i * 20, 250 - bh, 14, bh);
    }
  } else {
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#3a7bd5");
    sky.addColorStop(0.55, "#9fd0f0");
    sky.addColorStop(0.56, "#4f8a3a");
    sky.addColorStop(1, "#2f5e24");
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);
    g.fillStyle = "#5c6f86";
    g.beginPath();
    g.moveTo(0, 165);
    g.lineTo(120, 90);
    g.lineTo(210, 140);
    g.lineTo(330, 70);
    g.lineTo(512, 160);
    g.lineTo(512, 170);
    g.lineTo(0, 170);
    g.fill();
    g.fillStyle = "#f7f3e8";
    g.beginPath();
    g.moveTo(312, 82);
    g.lineTo(330, 70);
    g.lineTo(350, 84);
    g.fill();
    g.fillStyle = "#3d7bb0";
    g.fillRect(0, 200, W, 22);
  }
  return done(key, c);
}

export function artTex(variant: number) {
  const key = `art-${variant}`;
  const h = hit(key);
  if (h) return h;
  const W = 384, H = 256;
  const { c, g } = canvas(W, H);
  const r = rng(77 + variant * 9);
  const pals = [
    ["#e9dfcf", "#c2703d", "#2f4858", "#d9a441"],
    ["#f0ebe3", "#5d7b6f", "#a3b18a", "#3a5a40"],
    ["#efe6dd", "#9a3b3b", "#d4a373", "#1d3557"],
  ];
  const p = pals[variant % pals.length];
  g.fillStyle = p[0];
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 9; i++) {
    g.fillStyle = p[1 + (i % 3)];
    g.globalAlpha = 0.55 + r() * 0.4;
    g.beginPath();
    g.ellipse(r() * W, r() * H, 20 + r() * 90, 14 + r() * 50, r() * 3, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  g.strokeStyle = p[3];
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(0, H * 0.7);
  for (let x = 0; x <= W; x += 24) g.lineTo(x, H * 0.62 + Math.sin(x / 40) * 18);
  g.stroke();
  return done(key, c);
}

/** laminate with a subtle linen texture (wardrobes, workstation panels) */
export function laminateTex(base: string) {
  const key = `lam-${base}`;
  const h = hit(key);
  if (h) return h;
  const S = 256;
  const { c, g } = canvas(S, S);
  g.fillStyle = base;
  g.fillRect(0, 0, S, S);
  const r = rng(91);
  for (let k = 0; k < 2200; k++) {
    g.fillStyle = r() > 0.5 ? "rgba(0,0,0,0.035)" : "rgba(255,255,255,0.04)";
    g.fillRect(r() * S, r() * S, 1 + r() * 6, 1);
  }
  return done(key, c);
}

export function carpetTex(base: string) {
  const key = `carpet-${base}`;
  const h = hit(key);
  if (h) return h;
  const S = 256;
  const { c, g } = canvas(S, S);
  g.fillStyle = base;
  g.fillRect(0, 0, S, S);
  const r = rng(17);
  for (let k = 0; k < 9000; k++) {
    g.fillStyle = r() > 0.5 ? "rgba(0,0,0,0.07)" : "rgba(255,255,255,0.05)";
    g.fillRect(r() * S, r() * S, 1.5, 1.5);
  }
  g.fillStyle = "rgba(0,0,0,0.12)";
  for (let i = 0; i <= 4; i++) {
    g.fillRect(i * 64 - 1, 0, 2, S);
    g.fillRect(0, i * 64 - 1, S, 2);
  }
  return done(key, c);
}
