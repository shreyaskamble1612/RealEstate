import * as THREE from "three";
import { rng, fbm } from "./noise";

const cache = new Map<string, THREE.Texture>();

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return { c, g: c.getContext("2d")! };
}

function finish(key: string, c: HTMLCanvasElement, srgb = true, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  cache.set(key, t);
  return t;
}

/** greyscale-ish tileable detail (grass / soil speckle) — multiplied with vertex colours */
export function groundDetail() {
  const hit = cache.get("ground");
  if (hit) return hit;
  const S = 512;
  const { c, g } = canvas(S, S);
  const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      // tileable fbm via torus mapping
      const a = (x / S) * Math.PI * 2, b = (y / S) * Math.PI * 2;
      const n = fbm(Math.cos(a) * 3 + 10, Math.sin(a) * 3 + Math.cos(b) * 3 + Math.sin(b) * 3, 5);
      const fine = Math.random();
      const v = 0.86 + (n - 0.5) * 0.08 + (fine - 0.5) * 0.14;
      const i = (y * S + x) * 4;
      img.data[i] = Math.min(255, v * 238);
      img.data[i + 1] = Math.min(255, v * 246);
      img.data[i + 2] = Math.min(255, v * 226);
      img.data[i + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  // blades / pebbles
  const r = rng(3);
  for (let k = 0; k < 2600; k++) {
    g.fillStyle = r() > 0.5 ? "rgba(40,60,20,0.18)" : "rgba(255,250,220,0.12)";
    g.fillRect(r() * S, r() * S, 1 + r() * 2, 1 + r() * 3);
  }
  return finish("ground", c);
}

export function asphalt() {
  const hit = cache.get("asphalt");
  if (hit) return hit;
  const S = 256;
  const { c, g } = canvas(S, S);
  g.fillStyle = "#56575a";
  g.fillRect(0, 0, S, S);
  const r = rng(9);
  for (let k = 0; k < 9000; k++) {
    const v = 60 + r() * 70;
    g.fillStyle = `rgba(${v},${v},${v + 3},${0.25 + r() * 0.4})`;
    g.fillRect(r() * S, r() * S, 1 + r() * 1.5, 1 + r() * 1.5);
  }
  // patches / tyre polish
  for (let k = 0; k < 14; k++) {
    g.fillStyle = `rgba(30,30,32,${0.06 + r() * 0.08})`;
    g.beginPath();
    g.ellipse(r() * S, r() * S, 10 + r() * 40, 6 + r() * 20, r() * 3, 0, Math.PI * 2);
    g.fill();
  }
  return finish("asphalt", c);
}

export function paving() {
  const hit = cache.get("paving");
  if (hit) return hit;
  const S = 256;
  const { c, g } = canvas(S, S);
  const r = rng(17);
  const n = 8;
  const cs = S / n;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const v = 150 + r() * 30;
      g.fillStyle = `rgb(${v},${v - 6},${v - 14})`;
      g.fillRect(i * cs, j * cs, cs, cs);
    }
  g.strokeStyle = "rgba(60,55,50,0.6)";
  g.lineWidth = 1.5;
  for (let i = 0; i <= n; i++) {
    g.beginPath();
    g.moveTo(i * cs, 0);
    g.lineTo(i * cs, S);
    g.moveTo(0, i * cs);
    g.lineTo(S, i * cs);
    g.stroke();
  }
  return finish("paving", c);
}

/** alpha-masked cluster of leaves, used on crown cards */
export function leafCard(variant: number) {
  const key = `leaf-${variant}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const S = 256;
  const { c, g } = canvas(S, S);
  const r = rng(101 + variant * 13);
  const greens =
    variant === 3
      ? ["#d9412b", "#e8572a", "#c23222", "#f07a2e", "#5f7d32", "#d9412b", "#4d6b2b"] // gulmohar in bloom
      : variant === 2
      ? ["#3f5a2a", "#4d6b31", "#5c7c3a", "#6e8f45", "#2f4720"] // dark, glossy (mango/ashoka)
      : variant === 1
        ? ["#58792f", "#6b8c38", "#7d9c44", "#4a6a2a", "#8ba84f"] // light (neem/rain tree)
        : ["#4b6b2c", "#5f8034", "#71923e", "#3d5a25", "#82a048"];
  // twigs
  g.strokeStyle = "rgba(70,55,40,0.9)";
  g.lineWidth = 2;
  for (let k = 0; k < 6; k++) {
    g.beginPath();
    g.moveTo(S / 2 + (r() - 0.5) * 30, S * 0.95);
    g.quadraticCurveTo(r() * S, S * 0.5, r() * S, r() * S * 0.4);
    g.stroke();
  }
  for (let k = 0; k < 520; k++) {
    // leaves clustered in a rough disc
    const a = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * S * 0.46;
    const x = S / 2 + Math.cos(a) * d;
    const y = S / 2 + Math.sin(a) * d * 0.92;
    const len = 9 + r() * 10;
    g.save();
    g.translate(x, y);
    g.rotate(r() * Math.PI * 2);
    const base = greens[Math.floor(r() * greens.length)];
    g.fillStyle = base;
    g.beginPath();
    g.ellipse(0, 0, len, len * 0.38, 0, 0, Math.PI * 2);
    g.fill();
    // highlight on top half of leaf
    g.fillStyle = "rgba(255,255,220,0.12)";
    g.beginPath();
    g.ellipse(0, -len * 0.1, len * 0.8, len * 0.16, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  return finish(key, c);
}

/** a coconut-palm frond: central rib with leaflets, alpha masked */
export function frondCard() {
  const hit = cache.get("frond");
  if (hit) return hit;
  const W = 512, H = 128;
  const { c, g } = canvas(W, H);
  const r = rng(55);
  g.strokeStyle = "#7d7a3e";
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(0, H / 2);
  g.lineTo(W, H / 2);
  g.stroke();
  for (let x = 6; x < W - 6; x += 5) {
    const t = x / W;
    const len = (H / 2 - 4) * Math.sin(Math.PI * Math.min(1, t * 1.15)) * (0.75 + r() * 0.25);
    for (const s of [-1, 1]) {
      g.strokeStyle = ["#5d7d2f", "#6d8c36", "#4f6d28", "#7b9a42"][Math.floor(r() * 4)];
      g.lineWidth = 2.6;
      g.beginPath();
      g.moveTo(x, H / 2);
      g.lineTo(x + len * 0.55, H / 2 + s * len);
      g.stroke();
    }
  }
  return finish("frond", c);
}

export function bark() {
  const hit = cache.get("bark");
  if (hit) return hit;
  const W = 64, H = 256;
  const { c, g } = canvas(W, H);
  g.fillStyle = "#6b5a49";
  g.fillRect(0, 0, W, H);
  const r = rng(77);
  for (let k = 0; k < 140; k++) {
    g.fillStyle = r() > 0.5 ? "rgba(40,30,22,0.35)" : "rgba(170,150,120,0.25)";
    g.fillRect(r() * W, r() * H, 1 + r() * 3, 6 + r() * 30);
  }
  return finish("bark", c);
}

/** ripple normal map for the lake (tileable) */
export function waterNormals() {
  const hit = cache.get("waterN");
  if (hit) return hit;
  const S = 256;
  const h = new Float32Array(S * S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const a = (x / S) * Math.PI * 2, b = (y / S) * Math.PI * 2;
      h[y * S + x] =
        Math.sin(a * 3 + Math.cos(b * 2) * 1.5) * 0.5 +
        Math.sin(b * 5 + a * 2) * 0.3 +
        Math.sin(a * 9 - b * 7) * 0.15 +
        Math.sin(a * 17 + b * 13) * 0.08;
    }
  const { c, g } = canvas(S, S);
  const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const dx = h[y * S + ((x + 1) % S)] - h[y * S + ((x - 1 + S) % S)];
      const dy = h[((y + 1) % S) * S + x] - h[((y - 1 + S) % S) * S + x];
      const n = new THREE.Vector3(-dx * 2, -dy * 2, 1).normalize();
      const i = (y * S + x) * 4;
      img.data[i] = (n.x * 0.5 + 0.5) * 255;
      img.data[i + 1] = (n.y * 0.5 + 0.5) * 255;
      img.data[i + 2] = (n.z * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  return finish("waterN", c, false);
}

export function cloudSprite(variant: number) {
  const key = `cloud-${variant}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const W = 512, H = 256;
  const { c, g } = canvas(W, H);
  const r = rng(300 + variant * 31);
  for (let k = 0; k < 60; k++) {
    const x = W * (0.15 + r() * 0.7);
    const y = H * (0.45 + (r() - 0.5) * 0.35);
    const rad = 30 + r() * 70;
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    const shade = 245 + r() * 10;
    grd.addColorStop(0, `rgba(${shade},${shade},${shade},0.45)`);
    grd.addColorStop(0.6, `rgba(${shade},${shade},${shade},0.18)`);
    grd.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grd;
    g.beginPath();
    g.arc(x, y, rad, 0, Math.PI * 2);
    g.fill();
  }
  return finish(key, c, true, false);
}
