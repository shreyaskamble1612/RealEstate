/**
 * Flat interiors built and lit in Blender (blender-tour/<id>/ → public/tours/<id>/): Cycles lighting baked into
 * textures, one Draco-compressed .glb per time of day, furniture footprints in nav.json.
 * Keyed by unit type id: the selected flat of that type shows the baked interior instead of the coded rooms,
 * inside the same explorer (balcony view, click-to-walk, doors, curtains, day/sunset/night all keep working).
 */
import type { TimeOfDay } from "@/components/explorer/store";

export interface BakedFlat {
  id: string;
  base: string;
  models: Record<TimeOfDay, string>;
  /**
   * Blender plan metres (x east, y north) → unit-local metres: lx = sx·x + ox, lz = sz·y + oz.
   * Least-squares fit of the Blender trace's room edges onto the coded plan's (walls agree within 3–5 cm).
   */
  frame: { sx: number; ox: number; sz: number; oz: number };
  /** coded room ids whose furniture comes from Blender (other rooms keep their coded furniture) */
  furnishedRooms: string[];
  /**
   * the interactive pieces on the real Blender openings, unit-local metres: curtains (local +z faces into the room,
   * w covers the opening plus 15 cm each side) and the balcony slider panels (the frame and tracks are baked)
   */
  curtains: { room: string; x: number; z: number; ry: number; w: number }[];
  slider: { x: number; z: number; ry: number; w: number; h: number };
  /** deep link for /tour/<id>: a flat of this type, opened in the walkthrough */
  link: { tower: string; floor: number; unit: number };
}

export const BAKED: Record<string, BakedFlat> = {
  // C Tower, 2 series: flats 102, 202, 502, 602, 902, 1002, 1302, 1402
  "3bhk": {
    id: "c-3bhk",
    base: "/tours/c-3bhk",
    models: { day: "house_day.glb", sunset: "house.glb", night: "house_night.glb" },
    frame: { sx: 0.9737, ox: -0.0958, sz: -0.9838, oz: 8.9771 },
    furnishedRooms: ["foy", "liv", "din", "kit", "ut", "bal", "wash", "ct", "psg", "bed2", "bed3", "wd3", "tl3", "mbr", "dr", "tlm", "mbay", "b2bay"],
    // from blender-tour/c-3bhk/scripts/to_site_plan.py
    curtains: [
      { room: "liv", x: 1.664, z: 6.864, ry: 3.1416, w: 2.978 },
      { room: "bed3", x: 14.608, z: 1.236, ry: -1.5708, w: 1.672 },
      { room: "mbr", x: 14.608, z: 7.59, ry: -1.5708, w: 1.102 },
      { room: "mbr", x: 13.945, z: 7.946, ry: 3.1416, w: 1.754 },
      { room: "bed2", x: 8.503, z: 7.994, ry: 3.1416, w: 1.735 },
    ],
    slider: { x: 1.664, z: 6.977, ry: 3.1416, w: 2.678, h: 2.34 },
    link: { tower: "C", floor: 5, unit: 2 },
  },
};

export const bakedFor = (unitTypeId: string | undefined | null) => (unitTypeId ? BAKED[unitTypeId] ?? null : null);
