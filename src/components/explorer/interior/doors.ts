"use client";
/**
 * Walkthrough interactions: hinged doors you open and close, the flat's smart-locked main door,
 * and wardrobes whose shutters swing open. Pieces register here so the walker can find the nearest
 * one for the E key, and so click-to-walk can open the doors it walks through.
 */
import * as THREE from "three";
import { useExplorer } from "../store";

export interface Openable {
  obj: THREE.Object3D;
  kind: "door" | "main" | "wardrobe" | "curtain";
}
export const openables = new Map<string, Openable>();

let audio: AudioContext | null = null;
/** two soft rising tones, like a smart lock accepting a code */
function chime() {
  try {
    audio ??= new AudioContext();
    const t0 = audio.currentTime;
    [880, 1320].forEach((f, i) => {
      const o = audio!.createOscillator(), g = audio!.createGain();
      o.type = "sine";
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t0 + i * 0.12);
      g.gain.linearRampToValueAtTime(0.12, t0 + i * 0.12 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + i * 0.12 + 0.35);
      o.connect(g).connect(audio!.destination);
      o.start(t0 + i * 0.12);
      o.stop(t0 + i * 0.12 + 0.4);
    });
  } catch {
    /* audio is optional */
  }
}

/** tap / E on a door, wardrobe or curtains (for curtains "open" in the store means drawn shut): the main door unlocks first (chime, LED turns green), then swings open */
export function activate(key: string) {
  const st = useExplorer.getState();
  if (st.view !== "walk") return;
  const it = openables.get(key);
  if (it?.kind === "main" && st.mainLocked) {
    st.unlockMain();
    chime();
    window.setTimeout(() => useExplorer.getState().setDoor(key, true), 650);
    return;
  }
  st.toggleDoor(key);
}

/** nearest door / wardrobe to a world position, within reach */
export function nearestOpenable(p: THREE.Vector3, reach = 1.9): string | null {
  const w = new THREE.Vector3();
  let best: string | null = null, bd = reach;
  for (const [key, it] of openables) {
    it.obj.getWorldPosition(w);
    if (Math.abs(w.y - p.y) > 2.5) continue;
    const d = Math.hypot(w.x - p.x, w.z - p.z);
    if (d < bd) {
      bd = d;
      best = key;
    }
  }
  return best;
}

// dev-only handle for headless screenshot scripts
if (typeof window !== "undefined" && process.env.NODE_ENV !== "production") (window as unknown as { __open: unknown }).__open = { openables, activate };
