"use client";
import { create } from "zustand";

export type Level = "site" | "tower" | "floor" | "unit";
export type ViewMode = "dollhouse" | "walk" | "balcony" | "outside";
export type TimeOfDay = "day" | "sunset" | "night";

interface ExplorerState {
  level: Level;
  towerId: string | null;
  floor: number | null;
  unitPos: number | null;
  view: ViewMode;
  roomId: string | null;
  hoverTower: string | null;
  hoverFloor: number | null;
  hoverUnit: number | null;
  time: TimeOfDay;
  photo: { src: string; title: string } | null;
  preset: string;
  heading: number;
  /** first-person walk: room you are standing in, position on the plan, on-screen controls */
  walkRoom: string | null;
  walkPos: { x: number; z: number; yaw: number } | null;
  walkKeys: Record<string, boolean>;
  /** walkthrough doors (keyed by doorway) and wardrobes (keyed by piece): true = open. Reset on every walk. */
  doorOpen: Record<string, boolean>;
  /** the flat's main door has a smart lock: locked when a walkthrough starts outside it */
  mainLocked: boolean;
  setDoor: (key: string, open: boolean) => void;
  toggleDoor: (key: string) => void;
  unlockMain: () => void;
  setWalk: (room: string | null, pos: { x: number; z: number; yaw: number } | null) => void;
  setWalkKey: (k: string, down: boolean) => void;
  camReal: [number, number];
  camY: number;
  setCam: (h: number, p: [number, number], y: number) => void;
  setPreset: (p: string) => void;
  setPhoto: (p: { src: string; title: string } | null) => void;
  setTime: (t: TimeOfDay) => void;
  goSite: () => void;
  goTower: (id: string) => void;
  goFloor: (f: number) => void;
  goUnit: (p: number) => void;
  setView: (v: ViewMode, roomId?: string | null) => void;
  setHoverTower: (id: string | null) => void;
  setHoverFloor: (f: number | null) => void;
  setHoverUnit: (p: number | null) => void;
  back: () => void;
}

export const useExplorer = create<ExplorerState>((set, get) => ({
  level: "site",
  towerId: null,
  floor: null,
  unitPos: null,
  view: "dollhouse",
  roomId: null,
  hoverTower: null,
  hoverFloor: null,
  hoverUnit: null,
  time: "day",
  photo: null,
  preset: "aerial",
  heading: 0,
  walkRoom: null,
  walkPos: null,
  walkKeys: {},
  doorOpen: {},
  mainLocked: true,
  setDoor: (key, open) => set((st) => (st.doorOpen[key] === open ? st : { doorOpen: { ...st.doorOpen, [key]: open } })),
  toggleDoor: (key) => set((st) => ({ doorOpen: { ...st.doorOpen, [key]: !st.doorOpen[key] } })),
  unlockMain: () => set({ mainLocked: false }),
  setWalk: (walkRoom, walkPos) => set({ walkRoom, walkPos }),
  setWalkKey: (k, down) => set((st) => ({ walkKeys: { ...st.walkKeys, [k]: down } })),
  camReal: [0, 0],
  camY: 0,
  setCam: (heading, camReal, camY) => set({ heading, camReal, camY }),
  setPreset: (preset) => set({ preset, level: "site", towerId: null, floor: null, unitPos: null, view: "dollhouse", roomId: null }),
  setPhoto: (photo) => set({ photo }),
  setTime: (time) => set({ time }),
  goSite: () => set({ level: "site", preset: "aerial", towerId: null, floor: null, unitPos: null, view: "dollhouse", roomId: null, hoverFloor: null }),
  goTower: (id) => set({ level: "tower", towerId: id, floor: null, unitPos: null, view: "dollhouse", roomId: null, hoverTower: null }),
  goFloor: (f) => set({ level: "floor", floor: f, unitPos: null, view: "dollhouse", roomId: null, hoverFloor: null }),
  goUnit: (p) => set({ level: "unit", unitPos: p, view: "dollhouse", roomId: null, hoverUnit: null }),
  // a fresh walkthrough starts with every door and wardrobe shut and the main door locked
  setView: (view, roomId = null) => set(view === "walk" && get().view !== "walk" ? { view, roomId, doorOpen: {}, mainLocked: roomId === null } : { view, roomId }),
  setHoverTower: (hoverTower) => set({ hoverTower }),
  setHoverFloor: (hoverFloor) => set({ hoverFloor }),
  setHoverUnit: (hoverUnit) => set({ hoverUnit }),
  back: () => {
    const s = get();
    if (s.level === "unit" && s.view !== "dollhouse") return set({ view: "dollhouse", roomId: null });
    if (s.level === "unit") return set({ level: "floor", unitPos: null, view: "dollhouse" });
    if (s.level === "floor") return set({ level: "tower", floor: null });
    if (s.level === "tower") return get().goSite();
  },
}));

// dev-only handle so headless screenshot scripts can drive the explorer
if (typeof window !== "undefined" && process.env.NODE_ENV !== "production") (window as unknown as { __explorer: typeof useExplorer }).__explorer = useExplorer;
