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
export function residentialFacade(variant: number, emissive = false, surface = false) {
  const key = `res-${variant}-${emissive}-${surface}`;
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

  if (surface) {
    // glTF-style surface map: G = roughness, B = metalness. Glass is smooth & mirror-like, cladding matte.
    const GLASS = "rgb(0,18,235)", CLAD = "rgb(0,175,0)", FRAME = "rgb(0,90,200)";
    g.fillStyle = CLAD;
    g.fillRect(0, 0, W, H);
    bays.forEach((b, i) => {
      const x = i * bw;
      if (b === "win" || b === "tall") {
        const top = b === "tall" ? 16 : 30, bottom = b === "tall" ? 12 : 30;
        g.fillStyle = FRAME;
        g.fillRect(x + 8, top - 6, bw - 16, H - top - bottom + 12);
        g.fillStyle = GLASS;
        g.fillRect(x + 14, top, bw - 28, H - top - bottom);
      } else if (b === "bal") {
        g.fillStyle = "rgb(0,215,0)";
        g.fillRect(x + 4, 6, bw - 8, H - 14);
        g.fillStyle = GLASS;
        g.fillRect(x + 16, 22, bw - 32, H - 50);
      }
    });
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.NoColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.anisotropy = 4;
    cache.set(key, t);
    return t;
  }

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
        const gl = g.createLinearGradient(0, top, 0, H - bottom);
        gl.addColorStop(0, "#5d6b76");
        gl.addColorStop(1, "#3a444d");
        g.fillStyle = gl;
        g.fillRect(x + 14, top, bw - 28, H - top - bottom);
        // half-drawn curtain behind the glass
        g.fillStyle = r() > 0.5 ? "rgba(225,212,190,0.35)" : "rgba(200,190,175,0.22)";
        g.fillRect(x + 14 + (r() > 0.5 ? 0 : (bw - 28) * 0.6), top, (bw - 28) * 0.4, H - top - bottom);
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
    // timber-look HPL grain and fine weathering so the cladding doesn't read as flat paint
    const rn = rng(97 + variant);
    for (let k = 0; k < 900; k++) {
      g.fillStyle = rn() > 0.5 ? "rgba(40,25,15,0.07)" : "rgba(255,235,210,0.06)";
      g.fillRect(rn() * W, rn() * H, 1, 6 + rn() * 30);
    }
    for (let k = 0; k < 14; k++) {
      g.fillStyle = "rgba(30,25,20,0.05)";
      g.fillRect(rn() * W, H - 8, 2 + rn() * 4, -(20 + rn() * 60));
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = emissive ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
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

/** storefront glazing with lit shop interiors (fascia sign, shelving, downlights, people, glass reflections) */
export function storefront() {
  const key = "shop";
  const hit = cache.get(key);
  if (hit) return hit;
  // 44 m × ~6 m of frontage → keep the canvas close to that aspect so nothing stretches
  const W = 2048, H = 280;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const r = rng(21);
  const shops = 6;
  const sw = W / shops;
  const SHOPS = [
    { name: "CAFÉ AROMA", wall: "#c99a6a", floor: "#8a6a4e", sign: "#f3e2c0", goods: ["#6b4a33", "#e9d9bf", "#3a2a20"] },
    { name: "STYLE HUB", wall: "#efe9e1", floor: "#cfc8be", sign: "#ffffff", goods: ["#2f3a4a", "#b5524a", "#d9c9a8", "#1e1e22"] },
    { name: "OPTICA", wall: "#e6e2dc", floor: "#bfb9b0", sign: "#9ec5e8", goods: ["#1e1e22", "#8a8a8f", "#c9a45c"] },
    { name: "GADGET ZONE", wall: "#d8dde2", floor: "#9aa0a6", sign: "#ffffff", goods: ["#111114", "#3a3f46", "#5d8fc9"] },
    { name: "BOOK NOOK", wall: "#b88d62", floor: "#7d5f45", sign: "#e0c27a", goods: ["#8c2f2a", "#2f4858", "#c2703d", "#e8dcc4"] },
    { name: "PHARMA+", wall: "#f2f4f2", floor: "#d7dcd8", sign: "#7fd18b", goods: ["#ffffff", "#5aa86a", "#d9534f"] },
  ];
  const TOP = 62; // glass starts below the fascia
  for (let i = 0; i < shops; i++) {
    const x = i * sw;
    const S = SHOPS[i % SHOPS.length];
    // --- interior (seen through glass): back wall, ceiling, floor
    const wall = g.createLinearGradient(0, TOP, 0, H);
    wall.addColorStop(0, "#f7f1e6");
    wall.addColorStop(0.18, S.wall);
    wall.addColorStop(0.72, S.wall);
    wall.addColorStop(1, S.floor);
    g.fillStyle = wall;
    g.fillRect(x, TOP, sw, H - TOP);
    g.fillStyle = S.floor;
    g.fillRect(x, H - 46, sw, 46);
    // downlights
    for (let k = 0; k < 6; k++) {
      const lx = x + 22 + k * ((sw - 44) / 5);
      const lg = g.createRadialGradient(lx, TOP + 10, 0, lx, TOP + 10, 26);
      lg.addColorStop(0, "rgba(255,248,225,0.95)");
      lg.addColorStop(1, "rgba(255,248,225,0)");
      g.fillStyle = lg;
      g.fillRect(lx - 26, TOP, 52, 40);
    }
    // wall shelving with products
    for (let row = 0; row < 3; row++) {
      const y = TOP + 50 + row * 42;
      g.fillStyle = "rgba(60,45,35,0.55)";
      g.fillRect(x + 18, y + 26, sw - 36, 3);
      for (let px = x + 22; px < x + sw - 26; px += 7 + r() * 9) {
        const ph = 10 + r() * 14;
        g.fillStyle = S.goods[Math.floor(r() * S.goods.length)];
        g.fillRect(px, y + 26 - ph, 4 + r() * 6, ph);
      }
    }
    // counter / display table
    g.fillStyle = "rgba(40,32,26,0.85)";
    g.fillRect(x + sw * 0.55, H - 86, sw * 0.32, 40);
    g.fillStyle = "rgba(255,255,255,0.25)";
    g.fillRect(x + sw * 0.55, H - 86, sw * 0.32, 4);
    // shoppers (soft silhouettes)
    for (let k = 0; k < 2 + Math.floor(r() * 2); k++) {
      const px = x + 30 + r() * (sw - 60);
      const ph = 86 + r() * 16;
      const body = ["#2b3440", "#6b3a3a", "#3d4a3a", "#e0d6c8", "#1f2228"][Math.floor(r() * 5)];
      g.fillStyle = body;
      g.beginPath();
      g.ellipse(px, H - 10 - ph * 0.42, 9, ph * 0.36, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#6b4c3a";
      g.beginPath();
      g.arc(px, H - 10 - ph * 0.86, 7, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#1d1d20";
      g.fillRect(px - 6, H - 12 - ph * 0.12, 4, ph * 0.12);
      g.fillRect(px + 2, H - 12 - ph * 0.12, 4, ph * 0.12);
    }
    // glass: slight blue-grey tint + sky reflection streaks
    g.fillStyle = "rgba(150,175,190,0.12)";
    g.fillRect(x, TOP, sw, H - TOP);
    const refl = g.createLinearGradient(x, TOP, x + sw, H);
    refl.addColorStop(0, "rgba(255,255,255,0.22)");
    refl.addColorStop(0.35, "rgba(255,255,255,0)");
    refl.addColorStop(0.62, "rgba(255,255,255,0.10)");
    refl.addColorStop(0.7, "rgba(255,255,255,0)");
    g.fillStyle = refl;
    g.fillRect(x, TOP, sw, H - TOP);
    // aluminium mullions, transom and a central glass door
    g.fillStyle = "#2a2b2e";
    for (const mx of [0.33, 0.67]) g.fillRect(x + sw * mx - 2, TOP, 4, H - TOP);
    g.fillRect(x, TOP + 44, sw, 3);
    g.fillStyle = "#c9ccd0";
    g.fillRect(x + sw * 0.5 - 1, TOP + 120, 2, 50);
    // --- fascia: charcoal panel with backlit lettering
    const fas = g.createLinearGradient(0, 0, 0, TOP);
    fas.addColorStop(0, "#2a2a2c");
    fas.addColorStop(1, "#1c1c1e");
    g.fillStyle = fas;
    g.fillRect(x, 0, sw, TOP);
    g.font = "600 26px Arial, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.shadowColor = S.sign;
    g.shadowBlur = 10;
    g.fillStyle = S.sign;
    g.fillText(S.name, x + sw / 2, TOP / 2 + 2);
    g.shadowBlur = 0;
    // column between shops
    g.fillStyle = "#18191b";
    g.fillRect(x, 0, 10, H);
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
