import * as THREE from "three";

const cache = new Map<string, THREE.Texture>();

function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

type Bay = "win" | "bal" | "solid" | "tall";

/**
 * One storey of the residential facade (as seen in the walkthrough video):
 * warm bronze cladding, tan-framed windows with white mullions, deep recessed balconies with planters.
 */
export function residentialFacade(variant: number, emissive = false) {
  const key = `res-${variant}-${emissive}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const W = 1024, H = 128;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const r = rng(11 + variant * 7);
  const pattern: Bay[][] = [
    ["win", "bal", "tall", "solid", "bal", "win", "tall", "bal", "win", "solid"],
    ["tall", "bal", "win", "bal", "solid", "tall", "win", "bal", "tall", "solid"],
  ];
  const bays = pattern[variant % 2];
  const bw = W / bays.length;

  g.fillStyle = emissive ? "#000" : "#86664d";
  g.fillRect(0, 0, W, H);

  bays.forEach((b, i) => {
    const x = i * bw;
    if (b === "win" || b === "tall") {
      const top = b === "tall" ? 16 : 30;
      const bottom = b === "tall" ? 12 : 30;
      if (!emissive) {
        g.fillStyle = "#c2a07a";
        g.fillRect(x + 8, top - 6, bw - 16, H - top - bottom + 12);
        g.fillStyle = "#24272c";
        g.fillRect(x + 14, top, bw - 28, H - top - bottom);
        g.fillStyle = "rgba(160,190,210,0.25)";
        g.fillRect(x + 14, top, (bw - 28) * 0.45, H - top - bottom);
        g.fillStyle = "#ece7dd";
        g.fillRect(x + bw / 2 - 1.5, top, 3, H - top - bottom);
        g.fillRect(x + 14, top + (H - top - bottom) * 0.38, bw - 28, 3);
      } else if (r() > 0.35) {
        g.fillStyle = r() > 0.5 ? "#ffcf8a" : "#ffe2b0";
        g.fillRect(x + 14, top, bw - 28, H - top - bottom);
      }
    } else if (b === "bal") {
      if (!emissive) {
        g.fillStyle = "#3a2d24";
        g.fillRect(x + 4, 6, bw - 8, H - 14);
        g.fillStyle = "#5a4538";
        g.fillRect(x + 4, 6, bw - 8, 6);
        // sliding door glimpse
        g.fillStyle = "#2a2d31";
        g.fillRect(x + 16, 22, bw - 32, H - 50);
        // railing
        g.fillStyle = "rgba(220,225,228,0.75)";
        g.fillRect(x + 4, H - 52, bw - 8, 3);
        // planters
        for (let k = 0; k < 4; k++) {
          g.fillStyle = k % 2 ? "#4f7a45" : "#5f8f4f";
          g.beginPath();
          g.arc(x + 14 + k * ((bw - 28) / 3), H - 30, 9 + r() * 4, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = "#4a3a2f";
        g.fillRect(x + 6, H - 26, bw - 12, 16);
      } else if (r() > 0.4) {
        g.fillStyle = "#8a6430";
        g.fillRect(x + 16, 22, bw - 32, H - 50);
      }
    } else if (!emissive) {
      g.fillStyle = "#a9876a";
      g.fillRect(x + 4, 4, bw - 8, H - 10);
      g.fillStyle = "rgba(0,0,0,0.12)";
      for (let k = 1; k < 4; k++) g.fillRect(x + 4 + k * ((bw - 8) / 4), 4, 2, H - 10);
    }
  });
  if (!emissive) {
    g.fillStyle = "#4e3c30";
    g.fillRect(0, H - 6, W, 6);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = emissive ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  cache.set(key, t);
  return t;
}

/** commercial upper floors: dark glazing with warm office light at night */
export function commercialGlass(emissive = false) {
  const key = `com-${emissive}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const W = 512, H = 64;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const r = rng(5);
  g.fillStyle = emissive ? "#000" : "#1d2126";
  g.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += 32) {
    if (emissive) {
      if (r() > 0.3) {
        g.fillStyle = "#ffe0a8";
        g.fillRect(x + 2, 8, 28, H - 18);
      }
    } else {
      g.fillStyle = "rgba(150,175,195,0.22)";
      g.fillRect(x + 2, 8, 12, H - 18);
      g.fillStyle = "#0f1114";
      g.fillRect(x, 0, 2, H);
    }
  }
  if (!emissive) {
    g.fillStyle = "#3b3b3e";
    g.fillRect(0, H - 8, W, 8);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = emissive ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  cache.set(key, t);
  return t;
}

/** storefront glazing with lit shop interiors */
export function storefront() {
  const key = "shop";
  const hit = cache.get(key);
  if (hit) return hit;
  const W = 1024, H = 256;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const r = rng(21);
  const shops = 6;
  const sw = W / shops;
  const tones = ["#d9b98a", "#e8d6b8", "#c99a66", "#efe4d0", "#d2a978", "#e6c9a2"];
  for (let i = 0; i < shops; i++) {
    const x = i * sw;
    const grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, "#2a2c30");
    grd.addColorStop(0.45, "#3a3632");
    grd.addColorStop(1, "#1d1e21");
    g.fillStyle = grd;
    g.fillRect(x, 0, sw, H);
    const lg = g.createLinearGradient(0, 70, 0, H);
    lg.addColorStop(0, tones[i % tones.length]);
    lg.addColorStop(1, "#5a4532");
    g.fillStyle = lg;
    g.fillRect(x + 14, 96, sw - 28, H - 108);
    g.fillStyle = "rgba(40,28,18,0.6)";
    for (let k = 0; k < 4; k++) g.fillRect(x + 20 + r() * (sw - 70), 130 + r() * 70, 26 + r() * 26, 30 + r() * 40);
    g.fillStyle = "rgba(170,195,215,0.18)";
    g.beginPath();
    g.moveTo(x + 10, 96);
    g.lineTo(x + sw * 0.55, 96);
    g.lineTo(x + sw * 0.25, H);
    g.lineTo(x + 10, H);
    g.fill();
    g.fillStyle = "#2b2c30";
    g.fillRect(x, 58, sw, 34);
    g.fillStyle = ["#f2efe8", "#e0c27a", "#ffffff", "#d9534f", "#f2efe8", "#9ec5e8"][i % 6];
    g.fillRect(x + sw * 0.3, 70, sw * 0.4, 10);
    g.fillStyle = "#30343a";
    g.fillRect(x, 0, sw, 58);
    g.fillStyle = "rgba(255,226,170,0.35)";
    g.fillRect(x + 12, 10, sw - 24, 38);
    g.fillStyle = "#18191b";
    g.fillRect(x, 0, 10, H);
    g.fillRect(x + sw / 2 - 3, 92, 6, H);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  cache.set(key, t);
  return t;
}

/** white/back-lit signage text */
export function textTexture(lines: { text: string; size: number; weight?: number; color?: string; font?: string }[], w = 1024, h = 256, bg = "transparent") {
  const key = `txt-${JSON.stringify(lines)}-${w}-${h}-${bg}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  if (bg !== "transparent") {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
  }
  const total = lines.reduce((s, l) => s + l.size * 1.15, 0);
  let y = (h - total) / 2;
  for (const l of lines) {
    g.font = `${l.weight ?? 700} ${l.size}px ${l.font ?? "Arial, Helvetica, sans-serif"}`;
    g.fillStyle = l.color ?? "#ffffff";
    g.textAlign = "center";
    g.textBaseline = "top";
    g.fillText(l.text, w / 2, y);
    y += l.size * 1.15;
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  cache.set(key, t);
  return t;
}
