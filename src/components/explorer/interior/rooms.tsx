"use client";
import type { Room, UnitType } from "@/data/project";
import { roomSides, freeSpot, isOpenPair, doorHinge, type Seg, type Side, type SideInfo, WALL_T } from "../layout";
import { M, B, tiled } from "./kit";
import * as P from "./pieces";
import { CoveCeiling, BedPanel, ArcLamp, OpenWardrobe, Ottoman } from "./luxury";

const IN = WALL_T + 0.01; // inner face of a wall, measured from the room edge

type Rect = [number, number, number, number]; // x0 z0 x1 z1

/** world-ish (unit-local) transform for something of `depth` pushed against `side` at `along` */
function place(r: Room, side: Side, along: number, depth: number) {
  switch (side) {
    case "z0":
      return { x: along, z: r.z + IN + depth / 2, ry: 0 };
    case "z1":
      return { x: along, z: r.z + r.d - IN - depth / 2, ry: Math.PI };
    case "x0":
      return { x: r.x + IN + depth / 2, z: along, ry: Math.PI / 2 };
    case "x1":
      return { x: r.x + r.w - IN - depth / 2, z: along, ry: -Math.PI / 2 };
  }
}

function rectOf(r: Room, side: Side, along: number, len: number, depth: number): Rect {
  const p = place(r, side, along, depth);
  const alongX = side === "z0" || side === "z1";
  const hw = (alongX ? len : depth) / 2, hd = (alongX ? depth : len) / 2;
  return [p.x - hw, p.z - hd, p.x + hw, p.z + hd];
}

const hits = (a: Rect, b: Rect) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

/** unit-local x along a wall → the piece's own local x (pieces run along their local +x) */
function localAlong(side: Side, a: number, centre: number) {
  return side === "z0" || side === "x1" ? a - centre : -(a - centre);
}

const opposite: Record<Side, Side> = { z0: "z1", z1: "z0", x0: "x1", x1: "x0" };
const sideLen = (r: Room, s: Side) => (s === "z0" || s === "z1" ? r.w : r.d);
const perp = (r: Room, s: Side) => (s === "z0" || s === "z1" ? r.d : r.w);

/** free stretches along a side (no doors, optionally no glass) */
function freeIntervals(s: SideInfo, avoidGlass: boolean): [number, number][] {
  const block = [...s.doors.map(([a, b]) => [a - 0.12, b + 0.12] as [number, number]), ...(avoidGlass ? s.glass : [])].sort((p, q) => p[0] - q[0]);
  const out: [number, number][] = [];
  let cur = s.from + 0.14;
  for (const [a, b] of block) {
    if (a > cur + 0.3) out.push([cur, a]);
    cur = Math.max(cur, b);
  }
  if (s.to - 0.14 > cur + 0.3) out.push([cur, s.to - 0.14]);
  return out;
}
const longest = (iv: [number, number][]) => iv.reduce<[number, number] | null>((best, i) => (!best || i[1] - i[0] > best[1] - best[0] ? i : best), null);

function Piece({ r, side, along, depth, children, y = 0 }: { r: Room; side: Side; along: number; depth: number; children: React.ReactNode; y?: number }) {
  const p = place(r, side, along, depth);
  return (
    <group position={[p.x, y, p.z]} rotation={[0, p.ry, 0]}>
      {children}
    </group>
  );
}

function Free({ x, z, ry = 0, children }: { x: number; z: number; ry?: number; children: React.ReactNode }) {
  return (
    <group position={[x, 0, z]} rotation={[0, ry, 0]}>
      {children}
    </group>
  );
}

/* ================================================================== living & dining */

function Living({ r, s, night, ceiling }: { r: Room; s: Record<Side, SideInfo>; night: boolean; ceiling: boolean }) {
  const out: React.ReactNode[] = [];
  const zMid = r.z + r.d * 0.42;
  const canDine = r.d >= 5.5 && r.w >= 3.2;
  const zL = canDine ? (zMid + 1.0 + r.z + r.d) / 2 : r.z + r.d / 2;
  // TV on the more solid of the two side walls
  const tvLen = Math.min(2.4, r.d * 0.45);
  const cands: Side[] = ["x0", "x1"];
  let tvSide: Side | null = null, tvAt: number | null = null;
  for (const sd of cands.sort((a, b) => freeIntervals(s[b], true).reduce((n, i) => n + i[1] - i[0], 0) - freeIntervals(s[a], true).reduce((n, i) => n + i[1] - i[0], 0))) {
    const at = freeSpot(s[sd], tvLen, { avoidGlass: true, prefer: zL });
    if (at !== null && Math.abs(at - zL) < r.d * 0.3) {
      tvSide = sd;
      tvAt = at;
      break;
    }
  }
  if (tvSide && tvAt !== null) {
    out.push(
      <Piece key="tv" r={r} side={tvSide} along={tvAt} depth={0.45}>
        <P.TVUnit w={tvLen} night={night} />
      </Piece>,
    );
    // sofa floats facing the TV, coffee table and rug between
    const dir = tvSide === "x0" ? 1 : -1;
    const wallX = tvSide === "x0" ? r.x + IN : r.x + r.w - IN;
    const dist = Math.min(r.w - IN * 2 - 0.55, 3.2);
    const sofaLen = Math.min(2.3, r.d * 0.42);
    out.push(
      <Free key="sofa" x={wallX + dir * (dist - 0.46)} z={tvAt} ry={dir > 0 ? -Math.PI / 2 : Math.PI / 2}>
        <P.Sofa len={sofaLen} />
      </Free>,
      <Free key="ct" x={wallX + dir * (dist - 1.55)} z={tvAt} ry={Math.PI / 2}>
        <P.CoffeeTable w={1.1} d={0.6} />
      </Free>,
      <Free key="rug" x={wallX + dir * (dist - 1.3)} z={tvAt} ry={Math.PI / 2}>
        <P.Rug w={2.4} d={1.9} v={0} />
      </Free>,
    );
    // brass arc lamp at one end of the sofa, its shade over the sofa arm
    const sofaX = wallX + dir * (dist - 0.46);
    for (const k of [1, -1]) {
      const lz = tvAt + k * (sofaLen / 2 + 0.28);
      if (lz - 0.2 < r.z + IN || lz + 0.2 > r.z + r.d - IN) continue;
      out.push(
        <Free key="lamp" x={sofaX + dir * 0.15} z={lz} ry={k > 0 ? Math.PI : 0}>
          <ArcLamp night={night} reach={0.55} />
        </Free>,
      );
      break;
    }
    // art on the wall behind the sofa, if it is solid there
    const back = opposite[tvSide];
    const artAt = freeSpot(s[back], 1.3, { avoidGlass: true, prefer: tvAt });
    if (artAt !== null && Math.abs(artAt - tvAt) < 0.8)
      out.push(
        <Piece key="art" r={r} side={back} along={artAt} depth={0.03} y={1.65}>
          <P.WallArt w={1.1} h={0.75} v={0} />
        </Piece>,
      );
  }
  if (!tvSide) {
    // no solid side wall for a TV: put the sofa against the most solid wall, facing into the room,
    // with the coffee table, rug and lamp in front and the TV on the opposite wall if it is solid
    let best: { sd: Side; iv: [number, number]; score: number } | null = null;
    for (const sd of ["x0", "x1", "z0", "z1"] as Side[]) {
      if (perp(r, sd) - IN * 2 < 2.8 || (canDine && sd === "z0")) continue; // the dining table takes the z0 end
      // a sofa may back onto a window (not onto a door or the balcony slider)
      const solid = clearOfDoors(r, s, sd, longest(freeIntervals(s[sd], true)), 1.0);
      const iv = solid && solid[1] - solid[0] >= 1.7 ? solid : clearOfDoors(r, s, sd, longest(freeIntervals(s[sd], false)), 1.0);
      if (!iv || iv[1] - iv[0] < 1.7) continue;
      const opp = longest(freeIntervals(s[opposite[sd]], true));
      const score = iv[1] - iv[0] + (iv === solid ? 3 : 0) + (opp && opp[1] - opp[0] >= 1.6 ? 2 : 0);
      if (!best || score > best.score) best = { sd, iv, score };
    }
    if (best) {
      const { sd, iv } = best;
      const c = (iv[0] + iv[1]) / 2;
      const sofaLen = Math.min(2.4, iv[1] - iv[0] - 0.2);
      out.push(
        <Piece key="sofa" r={r} side={sd} along={c} depth={0.95}>
          <P.Sofa len={sofaLen} />
        </Piece>,
        <Piece key="rug" r={r} side={sd} along={c} depth={3.0}>
          <P.Rug w={Math.min(2.6, sofaLen + 0.4)} d={1.9} v={0} />
        </Piece>,
        <Piece key="ct" r={r} side={sd} along={c} depth={3.5}>
          <P.CoffeeTable w={1.1} d={0.6} />
        </Piece>,
      );
      const lampAt = [c + sofaLen / 2 + 0.3, c - sofaLen / 2 - 0.3].find((a) => a - 0.2 > iv[0] && a + 0.2 < iv[1]);
      if (lampAt !== undefined)
        out.push(
          <Piece key="lamp" r={r} side={sd} along={lampAt} depth={0.5}>
            <ArcLamp night={night} reach={0.55} />
          </Piece>,
        );
      const opp = longest(freeIntervals(s[opposite[sd]], true));
      if (opp && opp[1] - opp[0] >= 1.6 && perp(r, sd) >= 3.6) {
        const at = Math.min(Math.max(c, opp[0] + 0.9), opp[1] - 0.9);
        out.push(
          <Piece key="tv" r={r} side={opposite[sd]} along={at} depth={0.45}>
            <P.TVUnit w={Math.min(2.4, opp[1] - opp[0] - 0.1)} night={night} />
          </Piece>,
        );
      }
    }
  }
  if (canDine) {
    const seats = r.w >= 4.6 && r.d >= 6 ? 6 : 4;
    out.push(
      <Free key="dine" x={r.x + r.w / 2} z={r.z + IN + 1.45}>
        <P.DiningSet seats={seats} night={night} />
      </Free>,
    );
  }
  // plants in the corners by the balcony
  out.push(
    <P.PottedPlant key="pl1" kind="areca" size={1.15} p={[r.x + IN + 0.32, 0, r.z + r.d - IN - 0.35]} />,
    <P.PottedPlant key="pl2" kind="money" size={0.9} p={[r.x + r.w - IN - 0.3, 0, r.z + r.d - IN - 0.32]} pot="black" />,
  );
  if (ceiling) out.push(<CoveCeiling key="cove" r={r} night={night} />);
  return <>{out}</>;
}

/* ================================================================== bedrooms */

export type BedItem = { kind: "bed" | "stand" | "wardrobe" | "dresser" | "desk"; side: Side; along: number; w: number; depth: number };
const BED_SIZES = [1.8, 1.5, 1.2]; // king, queen, double

/**
 * Furniture plan for a bedroom. Every piece stands against a wall, out of the door swing and off the windows,
 * and keeps walking space in front of it:
 * bed (headboard on a solid wall, bedside tables with lamps both sides), wardrobe in a corner,
 * dressing table + stool (master) or study desk (other bedrooms).
 */
export function bedroomLayout(r: Room, s: Record<Side, SideInfo>, master: boolean, leafHere: (sd: Side, a: number, b: number) => boolean = () => true, walkin = false) {
  const SIDES: Side[] = ["z0", "z1", "x0", "x1"];
  const along0 = (sd: Side) => (sd[0] === "z" ? r.x : r.z);
  const short = Math.min(r.w, r.d);
  const bwPref = master && short >= 3.4 ? 1.8 : short >= 3 ? 1.5 : 1.2;
  const bl = 2.15; // mattress + headboard
  // standing room in every doorway, plus the open leaf where it swings into this room
  const doorZones: Rect[] = SIDES.flatMap((sd) =>
    s[sd].doors.flatMap(([a, b]) => [
      rectOf(r, sd, (a + b) / 2, b - a + 0.1, 0.8),
      ...(leafHere(sd, a, b) ? [rectOf(r, sd, doorHinge(s[sd], a, b), 0.2, b - a + 0.05)] : []),
    ]),
  );
  const inRoom = (rc: Rect) => rc[0] >= r.x + IN - 0.01 && rc[1] >= r.z + IN - 0.01 && rc[2] <= r.x + r.w - IN + 0.01 && rc[3] <= r.z + r.d - IN + 0.01;
  const onWall = (sd: Side, c: number, len: number, glassOk = false) => {
    const lo = c - len / 2, hi = c + len / 2;
    const inner0 = along0(sd) + IN, inner1 = along0(sd) + sideLen(r, sd) - IN;
    if (lo < inner0 - 0.01 || hi > inner1 + 0.01) return false;
    if (s[sd].doors.some(([a, b]) => lo < b + 0.08 && hi > a - 0.08)) return false;
    if (!glassOk && s[sd].glass.some(([a, b]) => lo < b && hi > a)) return false;
    return true;
  };
  const steps = (sd: Side, len: number) => {
    const out: number[] = [];
    for (let c = along0(sd) + IN + len / 2; c <= along0(sd) + sideLen(r, sd) - IN - len / 2 + 1e-6; c += 0.05) out.push(c);
    return out;
  };
  const doorSides = SIDES.filter((sd) => s[sd].doors.length);
  type Plan = { items: BedItem[]; bodies: Rect[]; clears: Rect[]; score: number };
  const ok = (P: Plan, body: Rect, clear: Rect[]) =>
    inRoom(body) && ![...P.bodies, ...P.clears, ...doorZones].some((b) => hits(body, b)) && !clear.some((c) => !inRoom(c) || P.bodies.some((b) => hits(c, b)));
  const commit = (P: Plan, it: BedItem, body: Rect, clear: Rect[]) => {
    P.items.push(it);
    P.bodies.push(body);
    P.clears.push(...clear);
  };

  // 1. bed candidates: every wall position with two / one / no bedside tables
  type BedCand = { sd: Side; c: number; bw: number; stands: number[]; score: number };
  const beds: BedCand[] = [];
  const STAND = 0.48;
  for (const bw of BED_SIZES.filter((b) => b <= bwPref && b >= bwPref - 0.3)) {
  const sOff = bw / 2 + 0.2 + STAND / 2;
  for (const sd of SIDES) {
    if (perp(r, sd) - IN * 2 < bl + 0.5) continue;
    for (const c of steps(sd, bw + 0.34)) {
      if (!onWall(sd, c, bw + 0.34)) continue;
      const body = rectOf(r, sd, c, bw + 0.1, bl);
      if (!inRoom(body) || doorZones.some((d) => hits(body, d))) continue;
      if (!inRoom(rectOf(r, sd, c, bw + 0.1, bl + 0.5))) continue; // room to walk past the foot
      const sideRoom = [-1, 1].filter((k) => inRoom(rectOf(r, sd, c + k * (bw / 2 + 0.3), 0.5, bl)));
      if (!sideRoom.length) continue;
      const stands = [-1, 1].filter((k) => onWall(sd, c + k * sOff, STAND, true) && inRoom(rectOf(r, sd, c + k * sOff, STAND, 0.42)) && !doorZones.some((d) => hits(rectOf(r, sd, c + k * sOff, STAND, 0.42), d)));
      const mid = along0(sd) + sideLen(r, sd) / 2;
      const score =
        stands.length * 60 +
        (s[sd].doors.length ? 0 : 20) +
        (s[sd].glass.length ? 0 : 12) +
        (doorSides.includes(opposite[sd]) ? 0 : 6) + // not facing straight into the door (privacy)
        sideRoom.length * 8 +
        (bw === bwPref ? 25 : 0) -
        Math.abs(c - mid) * 15;
      beds.push({ sd, c, bw, stands, score });
    }
  }
  }
  beds.sort((a, b) => b.score - a.score);

  // 2–3. for each of the best bed positions, fit the wardrobe and the dressing table / desk; keep the best whole room
  const fill = (bed: BedCand | null): Plan => {
    const P: Plan = { items: [], bodies: [], clears: [], score: bed?.score ?? -500 };
    if (bed) {
      const { sd, c, bw } = bed;
      const sOff = bw / 2 + 0.2 + STAND / 2;
      commit(P, { kind: "bed", side: sd, along: c, w: bw, depth: bl }, rectOf(r, sd, c, bw + 0.1, bl), [rectOf(r, sd, c, bw + 0.1, bl + 0.5)]);
      for (const k of bed.stands) {
        const a = c + k * sOff;
        commit(P, { kind: "stand", side: sd, along: a, w: STAND, depth: 0.42 }, rectOf(r, sd, a, STAND, 0.42), []);
      }
    }
    // wardrobe: the widest that fits, into a corner
    let wd: { it: BedItem; body: Rect; clear: Rect[]; score: number } | null = null;
    // (not needed when the room has its own walk-in wardrobe)
    for (const ww of walkin ? [] : [2.1, 1.8, 1.5, 1.2, 0.9]) {
      for (const sd of SIDES)
        for (const c of steps(sd, ww)) {
          if (!onWall(sd, c, ww)) continue;
          const body = rectOf(r, sd, c, ww, 0.6);
          const clear = [rectOf(r, sd, c, ww, 1.15)];
          if (!ok(P, body, clear)) continue;
          const toCorner = Math.min(c - ww / 2 - (along0(sd) + IN), along0(sd) + sideLen(r, sd) - IN - (c + ww / 2));
          const sc = 100 + ww * 40 - toCorner * 15;
          if (!wd || sc > wd.score) wd = { it: { kind: "wardrobe", side: sd, along: c, w: ww, depth: 0.6 }, body, clear, score: sc };
        }
      if (wd) break;
    }
    const wdBest = wd as { it: BedItem; body: Rect; clear: Rect[]; score: number } | null;
    if (wdBest) {
      commit(P, wdBest.it, wdBest.body, wdBest.clear);
      P.score += wdBest.score;
    }
    // dressing table + stool (master) or study desk + chair
    const dd = master ? 0.45 : 0.55;
    let dk: { it: BedItem; body: Rect; clear: Rect[]; score: number } | null = null;
    for (const dw of master ? [1.0, 0.8] : [1.2, 1.0])
    for (const sd of SIDES)
      for (const c of steps(sd, dw)) {
        if (!onWall(sd, c, dw)) continue;
        const body = rectOf(r, sd, c, dw, dd);
        const clear = [rectOf(r, sd, c, dw, dd + 0.7)];
        if (!ok(P, body, clear)) continue;
        const bedC = bed ? place(r, bed.sd, bed.c, bl) : null;
        const p = place(r, sd, c, dd);
        const dist = bedC ? Math.hypot(p.x - bedC.x, p.z - bedC.z) : 0;
        const sc = 80 + dw * 10 - dist * 3 + (s[sd].doors.length ? -3 : 0);
        if (!dk || sc > dk.score) dk = { it: { kind: master ? "dresser" : "desk", side: sd, along: c, w: dw, depth: dd }, body, clear, score: sc };
      }
    const dkBest = dk as { it: BedItem; body: Rect; clear: Rect[]; score: number } | null;
    if (dkBest) {
      commit(P, dkBest.it, dkBest.body, dkBest.clear);
      P.score += dkBest.score;
    }
    return P;
  };
  // distinct-enough bed positions (every 15 cm), best first
  const tried: BedCand[] = [];
  for (const b of beds) {
    if (tried.length >= 90) break;
    if (tried.some((t) => t.sd === b.sd && t.bw === b.bw && Math.abs(t.c - b.c) < 0.14 && t.stands.length === b.stands.length)) continue;
    tried.push(b);
  }
  let bestPlan = fill(null);
  for (const b of tried) {
    const P = fill(b);
    if (P.score > bestPlan.score) bestPlan = P;
  }
  const { items, bodies, clears } = bestPlan;
  return { items, bodies, clears, doorZones };
}

/** does this room open straight into a walk-in wardrobe? */
export function hasWalkin(t: UnitType, room: Room) {
  const ids = new Set(t.rooms.filter((o) => o.kind === "walkin").map((o) => o.id));
  return [...(t.plan?.doors ?? []), ...(t.plan?.open ?? [])].some(([a, b]) => (a === room.id && ids.has(b)) || (b === room.id && ids.has(a)));
}

function Bedroom({ r, s, night, ceiling, master, leafHere, walkin }: { r: Room; s: Record<Side, SideInfo>; night: boolean; ceiling: boolean; master: boolean; leafHere: (sd: Side, a: number, b: number) => boolean; walkin: boolean }) {
  const out: React.ReactNode[] = [];
  const L = bedroomLayout(r, s, master, leafHere, walkin);
  for (const it of L.items) {
    const key = `${it.kind}${it.along.toFixed(2)}`;
    if (it.kind === "bed")
      out.push(
        <Piece key={key} r={r} side={it.side} along={it.along} depth={it.depth}>
          <group position={[0, 0, 0.05]}>
            <P.Bed w={it.w} duvet={master ? "#8f8a84" : "#c9c2b8"} />
          </group>
        </Piece>,
        (() => {
          // fluted panel across the bed wall, within the stretch of solid wall the bed stands on
          const iv = freeIntervals(s[it.side], true).find(([a, b]) => it.along > a && it.along < b);
          if (!iv) return null;
          const want = it.w + 1.7;
          const a = Math.max(iv[0] + 0.02, it.along - want / 2), b = Math.min(iv[1] - 0.02, it.along + want / 2);
          if (b - a < it.w + 0.3) return null;
          return (
            <Piece key="panel" r={r} side={it.side} along={(a + b) / 2} depth={0.03}>
              <group position={[it.along - (a + b) / 2, 0, 0]}>
                <BedPanel w={b - a} bedW={it.w} night={night} />
              </group>
            </Piece>
          );
        })(),
      );
    else if (it.kind === "stand")
      out.push(
        <Piece key={key} r={r} side={it.side} along={it.along} depth={0.4}>
          <P.Nightstand night={night} />
        </Piece>,
      );
    else if (it.kind === "wardrobe")
      out.push(
        <Piece key={key} r={r} side={it.side} along={it.along} depth={0.6}>
          <P.Wardrobe w={it.w} color={master ? "#5a3e2b" : "#6b4a33"} night={night} wKey={`wr:${r.id}${it.along.toFixed(2)}`} />
        </Piece>,
      );
    else
      out.push(
        <Piece key={key} r={r} side={it.side} along={it.along} depth={it.depth}>
          {it.kind === "dresser" ? <P.Dresser night={night} w={it.w} /> : <P.StudyDesk night={night} w={it.w} />}
        </Piece>,
      );
  }
  // plant in a free corner
  const corners: [number, number][] = [
    [r.x + IN + 0.3, r.z + r.d - IN - 0.3],
    [r.x + r.w - IN - 0.3, r.z + r.d - IN - 0.3],
    [r.x + r.w - IN - 0.3, r.z + IN + 0.3],
    [r.x + IN + 0.3, r.z + IN + 0.3],
  ];
  const c = corners.find(([x, z]) => {
    const rc: Rect = [x - 0.3, z - 0.3, x + 0.3, z + 0.3];
    return ![...L.bodies, ...L.clears, ...L.doorZones].some((p) => hits(p, rc));
  });
  if (c) out.push(<P.PottedPlant key="pl" kind={master ? "areca" : "snake"} size={master ? 1 : 0.9} p={[c[0], 0, c[1]]} />);
  if (ceiling) out.push(<CoveCeiling key="cove" r={r} night={night} />);
  return <>{out}</>;
}

/* ================================================================== kitchen / pantry */

/**
 * Shorten a run of fitted furniture (`depth` deep along wall `sd`) so it leaves 0.9 m of standing room in front
 * of every doorway in the walls it runs into. null if nothing useful is left.
 */
function clearOfDoors(r: Room, s: Record<Side, SideInfo>, sd: Side, iv: [number, number] | null, depth: number): [number, number] | null {
  if (!iv) return null;
  const doorAreas: Rect[] = (["z0", "z1", "x0", "x1"] as Side[]).flatMap((q) => s[q].doors.map(([a, b]) => rectOf(r, q, (a + b) / 2, b - a + 0.15, 0.9)));
  let [a, b] = iv;
  const blocked = () => doorAreas.some((d) => hits(rectOf(r, sd, (a + b) / 2, b - a, depth), d));
  for (let k = 0; k < 80 && b - a > 0.3 && blocked(); k++) {
    // shave from whichever end is touching a doorway
    if (doorAreas.some((d) => hits(rectOf(r, sd, a + 0.15, 0.3, depth), d))) a += 0.05;
    else b -= 0.05;
  }
  return blocked() ? null : [a, b];
}

function Kitchen({ r, s, night, pantry }: { r: Room; s: Record<Side, SideInfo>; night: boolean; pantry?: boolean }) {
  const out: React.ReactNode[] = [];
  // counters stop short of any doorway in the walls they run into
  const trim = (sd: Side, iv: [number, number] | null) => clearOfDoors(r, s, sd, iv, 0.7);
  const opts = (["z0", "x0", "x1", "z1"] as Side[])
    .map((sd) => ({ sd, iv: trim(sd, longest(freeIntervals(s[sd], false))) }))
    .filter((o): o is { sd: Side; iv: [number, number] } => !!o.iv && o.iv[1] - o.iv[0] >= 1.2)
    .sort((a, b) => b.iv[1] - b.iv[0] - (a.iv[1] - a.iv[0]));
  if (!opts.length) return null;
  const A = opts[0];
  const runA = (sd: Side, iv: [number, number], withHob: boolean, withSink: boolean, key: string) => {
    const len = iv[1] - iv[0];
    const c = (iv[0] + iv[1]) / 2;
    const hob = withHob ? localAlong(sd, iv[0] + Math.min(len * 0.6, len - 0.5), c) : undefined;
    const sink = withSink ? localAlong(sd, iv[0] + Math.max(0.45, len * 0.25), c) : undefined;
    out.push(
      <Piece key={key} r={r} side={sd} along={c} depth={0.62}>
        <P.KitchenRun len={len} hobAt={hob} sinkAt={sink} night={night} color={pantry ? "#e3ddd2" : "#7f8f86"} uppers={s[sd].glass.length === 0} extras={key === "runA"} />
      </Piece>,
    );
  };
  // fridge takes the end of the main run
  let ivA: [number, number] = [...A.iv];
  const fridgeAt = ivA[1] - 0.38;
  if (ivA[1] - ivA[0] > 2.4) {
    out.push(
      <Piece key="fr" r={r} side={A.sd} along={fridgeAt} depth={0.7}>
        <P.Fridge />
      </Piece>,
    );
    ivA = [ivA[0], ivA[1] - 0.8];
  }
  const B2 = opts.find((o) => o.sd !== A.sd && o.sd !== opposite[A.sd]);
  runA(A.sd, ivA, !pantry, !B2 || !!pantry, "runA");
  if (B2 && !pantry) {
    // L-shape: shorten the second run where it meets the corner of the first
    let [a, b] = B2.iv;
    const cornerAtFrom = A.sd === "z0" || A.sd === "x0";
    if (cornerAtFrom && Math.abs(a - s[B2.sd].from) < 0.3) a += 0.62;
    if (!cornerAtFrom && Math.abs(b - s[B2.sd].to) < 0.3) b -= 0.62;
    if (b - a >= 0.9) runA(B2.sd, [a, b], false, true, "runB");
  }
  if (pantry) {
    const p = place(r, A.sd, (ivA[0] + ivA[1]) / 2 + 0.3, 0.62);
    out.push(
      <group key="cm" position={[p.x, 0.9, p.z]} rotation={[0, p.ry, 0]}>
        <P.CoffeeMachine />
      </group>,
    );
    if (r.w >= 2.6 && r.d >= 3)
      out.push(
        <Free key="cafe" x={r.x + r.w / 2} z={r.z + r.d / 2 + 0.5}>
          <P.CafeTable chairs={2} />
        </Free>,
      );
  }
  return <>{out}</>;
}

/* ================================================================== bathroom (with wall tiles) */

function Bath({ r, s, night, commercial }: { r: Room; s: Record<Side, SideInfo>; night: boolean; commercial: boolean }) {
  const out: React.ReactNode[] = [];
  // tiled walls to 2.1 m, interrupted by doors
  for (const sd of ["z0", "z1", "x0", "x1"] as Side[]) {
    for (const [a, b] of freeIntervals({ ...s[sd], from: s[sd].from - 0.14, to: s[sd].to + 0.14, doors: s[sd].doors.map(([p, q]) => [p + 0.12, q - 0.12] as [number, number]) }, false)) {
      const len = b - a;
      out.push(
        <Piece key={`t${sd}${a}`} r={r} side={sd} along={(a + b) / 2} depth={0.012} y={1.05}>
          <B p={[0, 0, 0]} s={[len, 2.1, 0.012]} m={tiled("bath-wall", len, 2.1)} />
        </Piece>,
      );
    }
  }
  const L = bathLayout(r, s, commercial);
  if (L.shower)
    out.push(
      <Piece key="sh" r={r} side={L.shower.side} along={L.shower.along} depth={L.shower.depth}>
        <P.ShowerZone w={L.shower.w} d={L.shower.depth} night={night} glass={L.shower.glass} />
      </Piece>,
    );
  if (L.vanity)
    out.push(
      <Piece key="van" r={r} side={L.vanity.side} along={L.vanity.along} depth={0.46}>
        <P.Vanity night={night} w={L.vanity.w} />
      </Piece>,
    );
  out.push(
    <Piece key="wc" r={r} side={L.wc.side} along={L.wc.along} depth={0.62}>
      <P.WC />
    </Piece>,
  );
  if (L.rail)
    out.push(
      <Piece key="tr" r={r} side={L.rail.side} along={L.rail.along} depth={0.06}>
        <P.TowelRail color={commercial ? "#e6e1d4" : "#4f8a8b"} />
      </Piece>,
    );
  return <>{out}</>;
}

type BathItem = { side: Side; along: number; w: number; depth: number; glass?: boolean };

/**
 * Where the shower, vanity, WC and towel rail go in a bathroom (positions along walls, unit-local).
 * Real Indian bathrooms are tight (often 1.45 m wide), so this searches every wall for a layout where nothing
 * overlaps: not the shower, not each other, not the door swing, and the WC and basin keep room in front of them.
 * Preferences: shower across a short end away from the door, WC far from the door, basin near the door.
 */
export function bathLayout(r: Room, s: Record<Side, SideInfo>, commercial: boolean) {
  const SIDES: Side[] = ["z0", "z1", "x0", "x1"];
  const along0 = (sd: Side) => (sd[0] === "z" ? r.x : r.z);
  const inner = (sd: Side) => sideLen(r, sd) - IN * 2;
  const box = (it: BathItem, extra = 0): Rect => rectOf(r, it.side, it.along, it.w, it.depth + extra);
  // the open door leaf stands ~perpendicular into the room at its hinge (see P.Door), plus standing room in the doorway
  const doorZones: Rect[] = SIDES.flatMap((sd) =>
    s[sd].doors.flatMap(([a, b]) => [rectOf(r, sd, (a + b) / 2, b - a, 0.45), rectOf(r, sd, doorHinge(s[sd], a, b), 0.16, b - a + 0.05)]),
  );
  const doorCentres = SIDES.flatMap((sd) =>
    s[sd].doors.map(([a, b]) => {
      const p = place(r, sd, (a + b) / 2, 0);
      return [p.x, p.z] as [number, number];
    }),
  );
  const distToDoor = (rc: Rect) => {
    const cx = (rc[0] + rc[2]) / 2, cz = (rc[1] + rc[3]) / 2;
    return doorCentres.length ? Math.min(...doorCentres.map(([x, z]) => Math.hypot(x - cx, z - cz))) : 0;
  };
  const free = (rc: Rect, blocked: Rect[]) => !blocked.some((b) => hits(rc, b));
  const fits = (rc: Rect) => rc[0] >= r.x + IN - 0.01 && rc[1] >= r.z + IN - 0.01 && rc[2] <= r.x + r.w - IN + 0.01 && rc[3] <= r.z + r.d - IN + 0.01;
  /** every position along every door-free stretch of wall, 5 cm apart */
  const spots = (w: number, depth: number) => {
    const out: BathItem[] = [];
    for (const sd of SIDES) {
      if (perp(r, sd) - IN * 2 < depth) continue;
      const lo = along0(sd) + IN + w / 2, hi = along0(sd) + sideLen(r, sd) - IN - w / 2;
      for (let c = lo; c <= hi + 1e-6; c += 0.05) out.push({ side: sd, along: c, w, depth });
    }
    return out;
  };

  // 1. shower options: a glass-screened zone across a whole wall without a door, as deep as fits (≥ 0.7 m)
  const showerCands: (BathItem | null)[] = [];
  if (!commercial) {
    const L = Math.max(r.w, r.d);
    const want = Math.max(0.8, Math.min(1.0, L * 0.35));
    const cands: BathItem[] = [];
    for (const sd of SIDES) {
      if (s[sd].doors.length) continue;
      for (const depth of [want, 0.9, 0.8, 0.7]) {
        if (depth > want) continue;
        const it = { side: sd, along: along0(sd) + sideLen(r, sd) / 2, w: inner(sd), depth, glass: true };
        if (free(box(it), doorZones) && perp(r, sd) - IN * 2 - depth >= 0.9) {
          cands.push(it);
          break;
        }
      }
    }
    // short end first, then deeper, then farther from the door
    const short = (sd: Side) => sideLen(r, sd) <= perp(r, sd);
    cands.sort((a, b) => Number(short(b.side)) - Number(short(a.side)) || b.depth - a.depth || distToDoor(box(b)) - distToDoor(box(a)));
    showerCands.push(...cands);
  }
  showerCands.push(null);

  // 2–3. for each shower option, fit the WC, then the vanity, then (if no glazed shower) an open wet corner;
  //      keep the option that fits the most, in the preference order above
  const fill = (sh: BathItem | null) => {
    const bodies: Rect[] = sh ? [box(sh)] : [];
    const keepClear: Rect[] = [...doorZones, ...bodies];
    // WC (0.72 wide, 0.7 deep, ~0.45 m clear in front), as far from the door as possible
    const wc = spots(0.72, 0.7)
      .filter((it) => fits(box(it, 0.45)) && free(box(it), keepClear) && free(box(it, 0.45), bodies))
      .sort((p, q) => distToDoor(box(q)) - distToDoor(box(p)))[0];
    if (!wc) return null;
    bodies.push(box(wc));
    keepClear.push(box(wc, 0.45));
    // vanity: widest that fits, close to the door
    let vanity: BathItem | null = null;
    for (const w of [0.75, 0.6, 0.5]) {
      const c = spots(w, 0.46)
        .filter((it) => fits(box(it, 0.35)) && free(box(it), keepClear) && free(box(it, 0.35), bodies))
        .sort((p, q) => distToDoor(box(p)) - distToDoor(box(q)));
      if (c.length) {
        vanity = c[0];
        break;
      }
    }
    if (vanity) {
      bodies.push(box(vanity));
      keepClear.push(box(vanity, 0.35));
    }
    // open wet corner (rain shower, mixer, bucket) on a free stretch of wall, clear of the door leaf
    let shower = sh;
    if (!shower && !commercial) {
      for (const [w, d] of [[0.9, 0.5], [0.75, 0.42]]) {
        const c = spots(w, d)
          .filter((it) => fits(box(it)) && free(box(it), [...bodies, ...doorZones.filter((_, i) => i % 2 === 1)]))
          .sort((p, q) => distToDoor(box(q)) - distToDoor(box(p)));
        if (c[0]) {
          shower = { ...c[0], glass: false };
          break;
        }
      }
    }
    if (shower) bodies.push(box(shower));
    return { shower, vanity, wc, bodies, score: 2 + (vanity ? 1 : 0) + (shower || commercial ? 1 : 0) };
  };
  let best: NonNullable<ReturnType<typeof fill>> | null = null;
  for (const sh of showerCands) {
    const f = fill(sh);
    if (f && (!best || f.score > best.score)) best = f;
  }
  const fallbackWc: BathItem = { side: "z1", along: r.x + r.w / 2, w: 0.72, depth: 0.7 };
  const { shower, vanity, wc, bodies } = best ?? { shower: null, vanity: null, wc: fallbackWc, bodies: [box(fallbackWc)] };

  // 4. towel rail on a free bit of wall
  let rail: { side: Side; along: number } | null = null;
  for (const sd of SIDES) {
    if (sd === wc.side || sd === vanity?.side || sd === shower?.side) continue;
    const at = freeSpot(s[sd], 0.6, { avoidGlass: true });
    if (at !== null && free(rectOf(r, sd, at, 0.6, 0.06), bodies)) {
      rail = { side: sd, along: at };
      break;
    }
  }
  return { shower, vanity, wc, rail };
}

/* ================================================================== foyer / reception */

function Foyer({ r, s, night, commercial }: { r: Room; s: Record<Side, SideInfo>; night: boolean; commercial: boolean }) {
  const out: React.ReactNode[] = [];
  if (commercial) {
    out.push(
      <Free key="rd" x={r.x + r.w / 2} z={r.z + IN + 1.7} ry={Math.PI}>
        <P.ReceptionDesk w={Math.min(1.8, r.w - 1.2)} night={night} />
      </Free>,
    );
    const at = freeSpot(s.x0, 1.4, { avoidGlass: true });
    if (at !== null)
      out.push(
        <Piece key="wait" r={r} side="x0" along={at} depth={0.92}>
          <P.Sofa len={1.4} color="#3b4a5c" />
        </Piece>,
      );
    out.push(<P.PottedPlant key="pl" kind="areca" size={1.2} p={[r.x + r.w - IN - 0.35, 0, r.z + IN + 0.35]} pot="black" />);
    return <>{out}</>;
  }
  for (const sd of ["x0", "x1", "z1"] as Side[]) {
    const at = freeSpot(s[sd], 1.0, { avoidGlass: true });
    if (at === null) continue;
    out.push(
      <Piece key="shoe" r={r} side={sd} along={at} depth={0.35}>
        <P.ShoeCabinet night={night} />
      </Piece>,
    );
    break;
  }
  const main = s.z0.doors[0];
  if (main)
    out.push(
      <Free key="mat" x={(main[0] + main[1]) / 2} z={r.z + IN + 0.45}>
        <P.DoorMat w={main[1] - main[0] - 0.1} />
      </Free>,
    );
  out.push(<P.PottedPlant key="pl" kind="flower" size={0.8} p={[r.x + r.w - IN - 0.3, 0, r.z + r.d - IN - 0.3]} flowers="#d6252f" />);
  return <>{out}</>;
}

/* ================================================================== balcony / deck */

function Balcony({ r, commercial }: { r: Room; commercial: boolean }) {
  const out: React.ReactNode[] = [];
  const zr = r.z + r.d - IN - 0.16;
  if (commercial) {
    const n = Math.floor(r.w / 2.2);
    for (let i = 0; i < n; i++) {
      const x = r.x + 1.1 + i * 2.2;
      out.push(<P.PottedPlant key={i} kind={i % 3 === 0 ? "areca" : "bushy"} size={1.2} p={[x, 0, r.z + r.d / 2]} pot="black" />);
    }
    return <>{out}</>;
  }
  // railing planters with marigold / hibiscus
  out.push(
    <Free key="rp" x={r.x + r.w / 2} z={zr}>
      <P.RailPlanter w={r.w - 0.5} />
    </Free>,
  );
  if (r.d >= 1.45 && r.w >= 3.5) {
    const cz = r.z + IN + 0.42;
    out.push(
      <Free key="c1" x={r.x + 0.75} z={cz} ry={0.25}>
        <P.LoungeChair />
      </Free>,
      <Free key="c2" x={r.x + 1.95} z={cz} ry={-0.25}>
        <P.LoungeChair cushion="#b9774a" />
      </Free>,
      <Free key="st" x={r.x + 1.35} z={cz + 0.25}>
        <P.SideTable />
      </Free>,
    );
  }
  out.push(
    <Free key="tulsi" x={r.x + r.w - 0.45} z={r.z + r.d / 2}>
      <P.Tulsi />
    </Free>,
    <P.PottedPlant key="p1" kind="flower" size={0.8} p={[r.x + r.w - 1.15, 0, r.z + IN + 0.3]} pot="terracotta" flowers="#e8731f" />,
    <P.PottedPlant key="p2" kind="bushy" size={0.9} p={[r.x + r.w - 1.7, 0, r.z + IN + 0.3]} pot="terracotta" />,
    <P.PottedPlant key="p3" kind="snake" size={0.7} p={[r.x + 2.7, 0, r.z + IN + 0.3]} />,
  );
  return <>{out}</>;
}

/* ================================================================== utility */

function Utility({ r, s }: { r: Room; s: Record<Side, SideInfo> }) {
  const out: React.ReactNode[] = [];
  const used: Side[] = [];
  for (const [key, len, el] of [
    ["wm", 0.62, <P.WashingMachine key="wm" />],
    ["sink", 0.62, <P.UtilitySink key="sink" />],
  ] as [string, number, React.ReactNode][]) {
    for (const sd of ["z0", "x0", "x1", "z1"] as Side[]) {
      if (used.includes(sd) && key === "wm") continue;
      const at = freeSpot(s[sd], len + (used.includes(sd) ? 0.8 : 0), { avoidGlass: false, prefer: used.includes(sd) ? s[sd].to : s[sd].from });
      if (at === null) continue;
      out.push(
        <Piece key={key} r={r} side={sd} along={at} depth={0.6}>
          {el}
        </Piece>,
      );
      used.push(sd);
      break;
    }
  }
  return <>{out}</>;
}

/* ================================================================== offices */

function OpenOffice({ r, night, ceiling }: { r: Room; night: boolean; ceiling: boolean }) {
  const out: React.ReactNode[] = [];
  const x0 = r.x + 1.4, x1 = r.x + r.w - 1.4;
  const z0 = r.z + 1.9, z1 = r.z + r.d - 1.6;
  // desk columns across the floor, with an aisle after every 4 desks
  const xs: number[] = [];
  for (let x = x0 + 0.7, k = 0; x <= x1 - 0.7; k++) {
    xs.push(x);
    x += (k + 1) % 4 === 0 ? 1.4 + 1.3 : 1.4;
  }
  const rows = Math.max(1, Math.floor((z1 - z0) / 3.3));
  for (let row = 0; row < rows; row++) {
    const zc = z0 + 1.0 + row * 3.3;
    xs.forEach((x, k) => {
      out.push(
        <Free key={`a${row}${k}`} x={x} z={zc - 0.34} ry={Math.PI}>
          <P.Workstation night={night} />
        </Free>,
        <Free key={`b${row}${k}`} x={x} z={zc + 0.34}>
          <P.Workstation night={night} />
        </Free>,
      );
    });
  }
  // breakout corner + planters by the glass
  out.push(
    <Free key="bo" x={r.x + r.w - 1.3} z={r.z + r.d - 1.2} ry={Math.PI}>
      <P.Sofa len={1.9} color="#3b4a5c" />
    </Free>,
    <Free key="bot" x={r.x + r.w - 1.3} z={r.z + r.d - 2.3}>
      <P.CoffeeTable w={0.9} d={0.5} />
    </Free>,
  );
  for (let x = r.x + 0.6; x < r.x + r.w - 2.8; x += 2.6) out.push(<P.PottedPlant key={`pl${x}`} kind={Math.round(x) % 2 ? "areca" : "bushy"} size={1.2} p={[x, 0, r.z + r.d - IN - 0.35]} pot="black" />);
  if (ceiling)
    for (let x = r.x + 1.5; x < r.x + r.w; x += 3)
      for (let z = r.z + 1.5; z < r.z + r.d; z += 3)
        out.push(
          <group key={`dl${x}${z}`} position={[x, 0, z]}>
            <P.DownLight night={night} />
          </group>,
        );
  return <>{out}</>;
}

function Cabin({ r, s, night }: { r: Room; s: Record<Side, SideInfo>; night: boolean }) {
  const out: React.ReactNode[] = [];
  if (r.w * r.d > 25) return <Conference r={r} s={s} night={night} />;
  // desk faces the door side (z1), director sits with the solid wall behind
  out.push(
    <Free key="desk" x={r.x + r.w / 2} z={r.z + IN + 1.15}>
      <P.ExecutiveDesk night={night} />
    </Free>,
    <Piece key="art" r={r} side="z0" along={r.x + r.w / 2} depth={0.03} y={1.7}>
      <P.WallArt w={1.2} h={0.7} v={2} />
    </Piece>,
  );
  for (const sd of ["x0", "x1"] as Side[]) {
    const at = freeSpot(s[sd], 1.2, { avoidGlass: true, prefer: r.z + 0.9 });
    if (at === null) continue;
    out.push(
      <Piece key={`bs${sd}`} r={r} side={sd} along={at} depth={0.34}>
        <P.Bookshelf w={1.2} />
      </Piece>,
    );
    break;
  }
  out.push(<P.PottedPlant key="pl" kind="areca" size={1.1} p={[r.x + r.w - IN - 0.35, 0, r.z + r.d - IN - 0.4]} pot="black" />);
  return <>{out}</>;
}

function Conference({ r, s, night }: { r: Room; s: Record<Side, SideInfo>; night: boolean }) {
  const alongZ = r.d >= r.w;
  const len = Math.max(1.6, (alongZ ? r.d : r.w) - 2.8);
  const seats = Math.max(4, Math.floor(len / 0.8) * 2);
  const out: React.ReactNode[] = [
    <Free key="t" x={r.x + r.w / 2} z={r.z + r.d / 2} ry={alongZ ? 0 : Math.PI / 2}>
      <P.ConferenceTable len={len} night={night} seats={seats} />
    </Free>,
  ];
  // screen on a solid short wall
  for (const sd of (alongZ ? ["z0", "z1"] : ["x0", "x1"]) as Side[]) {
    const at = freeSpot(s[sd], 2.0, { avoidGlass: true });
    if (at === null) continue;
    out.push(
      <Piece key="scr" r={r} side={sd} along={at} depth={0.05}>
        <P.WallScreen night={night} />
      </Piece>,
    );
    break;
  }
  out.push(
    <P.PottedPlant key="p1" kind="areca" size={1.1} p={[r.x + IN + 0.35, 0, r.z + r.d - IN - 0.35]} pot="black" />,
    <P.PottedPlant key="p2" kind="snake" size={0.9} p={[r.x + r.w - IN - 0.35, 0, r.z + r.d - IN - 0.35]} pot="black" />,
  );
  return <>{out}</>;
}

function Showroom({ r, s, night, ceiling }: { r: Room; s: Record<Side, SideInfo>; night: boolean; ceiling: boolean }) {
  const out: React.ReactNode[] = [];
  for (const sd of ["x0", "x1", "z0"] as Side[]) {
    for (const [a, b] of freeIntervals(s[sd], true)) {
      const len = b - a;
      if (len < 1.2) continue;
      const n = Math.floor(len / 2.1);
      for (let i = 0; i < n; i++)
        out.push(
          <Piece key={`sh${sd}${a}${i}`} r={r} side={sd} along={a + 1.05 + i * 2.1 + (len - n * 2.1) / 2} depth={0.4}>
            <P.ProductShelf w={2.0} />
          </Piece>,
        );
    }
  }
  const cols = Math.floor((r.w - 5) / 3.2);
  for (let i = 0; i < cols; i++)
    for (const z of [r.z + r.d * 0.42, r.z + r.d * 0.7])
      out.push(
        <Free key={`dt${i}${z}`} x={r.x + 2.6 + i * 3.2 + 1.6} z={z}>
          <P.DisplayTable night={night} />
        </Free>,
      );
  out.push(
    <Free key="cash" x={r.x + r.w - 2.4} z={r.z + 1.8} ry={Math.PI}>
      <P.CashCounter night={night} />
    </Free>,
    <P.PottedPlant key="p1" kind="areca" size={1.3} p={[r.x + 1, 0, r.z + r.d - 0.8]} pot="black" />,
    <P.PottedPlant key="p2" kind="areca" size={1.3} p={[r.x + r.w - 1, 0, r.z + r.d - 0.8]} pot="black" />,
  );
  if (ceiling)
    for (let x = r.x + 1.5; x < r.x + r.w; x += 2.5)
      for (let z = r.z + 1.5; z < r.z + r.d; z += 2.5)
        out.push(
          <group key={`dl${x}${z}`} position={[x, 0, z]}>
            <P.DownLight night={night} />
          </group>,
        );
  return <>{out}</>;
}

function Storage({ r, s }: { r: Room; s: Record<Side, SideInfo> }) {
  const out: React.ReactNode[] = [];
  for (const sd of (r.w >= r.d ? ["z0", "z1"] : ["x0", "x1"]) as Side[]) {
    const iv = longest(freeIntervals(s[sd], false));
    if (!iv || iv[1] - iv[0] < 1) continue;
    const w = Math.min(2.4, iv[1] - iv[0]);
    out.push(
      <Piece key={sd} r={r} side={sd} along={(iv[0] + iv[1]) / 2} depth={0.5}>
        <P.StorageRack w={w} />
      </Piece>,
    );
  }
  return <>{out}</>;
}

/* ================================================================== dining zone, passage, walk-in wardrobe */

function Dining({ r, s, night, ceiling }: { r: Room; s: Record<Side, SideInfo>; night: boolean; ceiling: boolean }) {
  const out: React.ReactNode[] = [];
  const alongX = r.w >= r.d;
  const long = Math.max(r.w, r.d), short = Math.min(r.w, r.d);
  // dining rooms are walked through: keep ~0.7 m around the table and chairs (6-seater 1.8 × 1.8 m, 4-seater 1.3 × 1.8 m)
  const seats = long >= 3.4 && short >= 2.9 ? 6 : 4;
  // place the table (with chairs pulled out) where it leaves every doorway a clear walkway
  const [fl, fd] = seats === 6 ? [1.8, 1.8] : [1.3, 1.8];
  const doorAreas: Rect[] = (["z0", "z1", "x0", "x1"] as Side[]).flatMap((sd) => s[sd].doors.map(([a, b]) => rectOf(r, sd, (a + b) / 2, b - a + 0.2, 0.95)));
  const gapTo = (q: Rect, d: Rect) => Math.hypot(Math.max(0, d[0] - q[2], q[0] - d[2]), Math.max(0, d[1] - q[3], q[1] - d[3]));
  let spot = { x: r.x + r.w / 2, z: r.z + r.d / 2, rot: !alongX, score: -Infinity };
  for (const rot of [!alongX, alongX]) {
    const hx = (rot ? fd : fl) / 2, hz = (rot ? fl : fd) / 2;
    for (let x = r.x + IN + hx; x <= r.x + r.w - IN - hx + 1e-6; x += 0.05)
      for (let z = r.z + IN + hz; z <= r.z + r.d - IN - hz + 1e-6; z += 0.05) {
        const q: Rect = [x - hx, z - hz, x + hx, z + hz];
        const doorGap = doorAreas.length ? Math.min(...doorAreas.map((d) => gapTo(q, d))) : 1;
        const score = Math.min(doorGap, 0.7) * 40 - Math.hypot(x - r.x - r.w / 2, z - r.z - r.d / 2) * 3 + (rot === !alongX ? 1 : 0);
        if (score > spot.score) spot = { x, z, rot, score };
      }
  }
  out.push(
    <Free key="dine" x={spot.x} z={spot.z} ry={spot.rot ? Math.PI / 2 : 0}>
      <P.DiningSet seats={seats} night={night} />
    </Free>,
  );
  // art on the most solid wall
  const best = (["z0", "z1", "x0", "x1"] as Side[])
    .map((sd) => ({ sd, iv: longest(freeIntervals(s[sd], true)) }))
    .filter((o): o is { sd: Side; iv: [number, number] } => !!o.iv && o.iv[1] - o.iv[0] >= 1.2)
    .sort((a, b) => b.iv[1] - b.iv[0] - (a.iv[1] - a.iv[0]))[0];
  if (best)
    out.push(
      <Piece key="art" r={r} side={best.sd} along={(best.iv[0] + best.iv[1]) / 2} depth={0.03} y={1.6}>
        <P.WallArt w={Math.min(1.2, best.iv[1] - best.iv[0] - 0.3)} h={0.75} v={1} />
      </Piece>,
    );
  if (ceiling) out.push(<CoveCeiling key="cove" r={r} night={night} band={0.4} />);
  return <>{out}</>;
}

function Passage({ r, night, ceiling }: { r: Room; night: boolean; ceiling: boolean }) {
  if (!ceiling) return null;
  const alongX = r.w >= r.d;
  const len = alongX ? r.w : r.d;
  const n = Math.max(1, Math.round(len / 2.2));
  return (
    <>
      {Array.from({ length: n }, (_, i) => {
        const t = (i + 0.5) / n;
        return (
          <group key={i} position={[alongX ? r.x + t * r.w : r.x + r.w / 2, 0, alongX ? r.z + r.d / 2 : r.z + t * r.d]}>
            <P.DownLight night={night} />
          </group>
        );
      })}
    </>
  );
}

function WalkIn({ r, s, night, ceiling }: { r: Room; s: Record<Side, SideInfo>; night: boolean; ceiling: boolean }) {
  const out: React.ReactNode[] = [];
  // wardrobes along the solid walls, keeping a 0.75 m aisle
  const room = Math.min(r.w, r.d);
  const sides = (["z0", "z1", "x0", "x1"] as Side[]).filter((sd) => perp(r, sd) >= 0.6 + 0.75);
  let used = 0;
  for (const sd of sides.sort((a, b) => sideLen(r, b) - sideLen(r, a))) {
    if (used >= (room >= 2.0 ? 2 : 1)) break;
    if (used === 1 && room < 2.0) break;
    const iv = clearOfDoors(r, s, sd, longest(freeIntervals(s[sd], true)), 0.6);
    if (!iv || iv[1] - iv[0] < 0.7) continue;
    const w = Math.min(2.4, iv[1] - iv[0]);
    out.push(
      <Piece key={sd} r={r} side={sd} along={(iv[0] + iv[1]) / 2} depth={0.6}>
        <OpenWardrobe w={w} night={night} />
      </Piece>,
    );
    used++;
  }
  if (r.w >= 2.4 && r.d >= 2.4)
    out.push(
      <Free key="pouf" x={r.x + r.w / 2} z={r.z + r.d / 2}>
        <Ottoman r={0.32} />
      </Free>,
    );
  if (ceiling)
    out.push(
      <group key="dl" position={[r.x + r.w / 2, 0, r.z + r.d / 2]}>
        <P.DownLight night={night} />
        <pointLight position={[0, 2.5, 0]} intensity={night ? 4 : 1.5} distance={4} decay={2} color="#ffd6a0" />
      </group>,
    );
  return <>{out}</>;
}

/* ================================================================== doors, sliding doors & curtains for the whole unit */

const PRIORITY: Record<string, number> = { walkin: 3, bath: 5, bedroom: 4, master: 4, cabin: 4, conference: 4, storage: 3, pantry: 3, utility: 3, kitchen: 2 };

/** the room on the other side of a door in `room`'s `sd` wall (undefined = the common lobby) */
function across(t: UnitType, room: Room, sd: Side, a: number, b: number) {
  const c = (a + b) / 2;
  const edge = sd === "z0" ? room.z : sd === "z1" ? room.z + room.d : sd === "x0" ? room.x : room.x + room.w;
  return t.rooms.find((o) => {
    if (o === room) return false;
    const oe = sd === "z0" ? o.z + o.d : sd === "z1" ? o.z : sd === "x0" ? o.x + o.w : o.x;
    if (Math.abs(oe - edge) > 1e-3) return false;
    const [lo, hi] = sd[0] === "z" ? [o.x, o.x + o.w] : [o.z, o.z + o.d];
    return c > lo && c < hi;
  });
}

/** does this doorway have a hinged leaf, and does it swing into `room`? (the higher-priority room draws it, inward) */
export function leafSwingsInto(t: UnitType, room: Room, sd: Side, a: number, b: number) {
  const other = across(t, room, sd, a, b);
  if (!other) return !t.commercial; // the front door opens into the flat
  if (other.kind === "balcony" || room.kind === "balcony" || isOpenPair(t, room.id, other.id)) return false;
  if (other.kind === "walkin" || room.kind === "walkin") return false; // walk-in wardrobes: an open arch
  const mine = PRIORITY[room.kind] ?? 1, theirs = PRIORITY[other.kind] ?? 1;
  return !(mine < theirs || (mine === theirs && room.id > other.id));
}

/** baked: the flat's curtains and balcony slider come from its Blender openings instead (BakedOpenings) */
export function Openings({ t, segs, night, baked = false }: { t: UnitType; segs: Seg[]; night: boolean; baked?: boolean }) {
  const out: React.ReactNode[] = [];
  for (const room of t.rooms) {
    if (room.kind === "balcony") continue;
    const s = roomSides(t, room, segs);
    for (const sd of ["z0", "z1", "x0", "x1"] as Side[]) {
      const info = s[sd];
      for (const [a, b] of info.doors) {
        const c = (a + b) / 2;
        const edge = sd === "z0" ? room.z : sd === "z1" ? room.z + room.d : sd === "x0" ? room.x : room.x + room.w;
        const other = across(t, room, sd, a, b);
        const ry = sd === "z0" ? 0 : sd === "z1" ? Math.PI : sd === "x0" ? Math.PI / 2 : -Math.PI / 2;
        const pos: [number, number, number] = sd[0] === "z" ? [c, 0, edge] : [edge, 0, c];
        const w = b - a;
        // open-plan connection: no door leaf
        if (other && isOpenPair(t, room.id, other.id)) continue;
        if (other?.kind === "balcony") {
          if (baked) continue;
          out.push(
            <group key={`${room.id}${sd}${a}`} position={pos} rotation={[0, ry, 0]}>
              <P.SlidingDoor w={w} />
            </group>,
          );
          continue;
        }
        if (other && !leafSwingsInto(t, room, sd, a, b)) continue; // drawn from the other side, or an open arch
        const main = !other;
        if (main && t.commercial) {
          // glass double door to the common corridor
          out.push(
            <group key={`${room.id}${sd}${a}`} position={pos} rotation={[0, ry, 0]}>
              <B p={[-w / 4, 1.1, 0]} s={[w / 2 - 0.02, 2.2, 0.012]} m={M.glass()} />
              <B p={[w / 4, 1.1, 0]} s={[w / 2 - 0.02, 2.2, 0.012]} m={M.glass()} />
              <B p={[-0.06, 1.1, 0.04]} s={[0.02, 0.6, 0.02]} m={M.chrome()} />
              <B p={[0.06, 1.1, 0.04]} s={[0.02, 0.6, 0.02]} m={M.chrome()} />
              <B p={[0, 2.22, 0]} s={[w + 0.1, 0.05, 0.1]} m={M.plain("#3a3a3d", 0.4, 0.6)} />
            </group>,
          );
          continue;
        }
        // P.Door hinges at its local -x end, which is the low end of the gap on z0/x1 and the high end on z1/x0;
        // mirror it when the hinge belongs at the other end (next to the nearer corner)
        const naturalHinge = sd === "z0" || sd === "x1" ? a : b;
        const mirror = doorHinge(info, a, b) !== naturalHinge;
        out.push(
          <group key={`${room.id}${sd}${a}`} position={pos} rotation={[0, ry, 0]} scale={mirror ? [-1, 1, 1] : 1}>
            <P.Door w={w - 0.04} main={main} color={main ? "#2c221c" : "#3d3029"} open={main ? 1.2 : 1.53} doorKey={`${t.id}:${room.id}${sd}${a.toFixed(2)}`} />
          </group>,
        );
      }
      // curtains across each glazed wall of living rooms, bedrooms and cabins
      if (!baked && ["living", "bedroom", "master", "cabin", "conference"].includes(room.kind) && info.glass.length) {
        const lo = Math.min(...info.glass.map((g) => g[0])), hi = Math.max(...info.glass.map((g) => g[1]));
        if (hi - lo > 0.8) {
          const p = place(room, sd, (lo + hi) / 2, 0);
          out.push(
            <group key={`cur${room.id}${sd}`} position={[p.x, 0, p.z]} rotation={[0, p.ry, 0]}>
              <P.Curtains w={hi - lo} color={room.kind === "master" ? "#d6cec3" : "#e9e3d9"} cKey={`cu:${t.id}:${room.id}${sd}`} />
            </group>,
          );
        }
      }
    }
  }
  void night;
  return <>{out}</>;
}

/* ================================================================== entry point */

export function RoomFurniture({ t, room, segs, night, ceiling }: { t: UnitType; room: Room; segs: Seg[]; night: boolean; ceiling: boolean }) {
  const s = roomSides(t, room, segs);
  const commercial = !!t.commercial;
  switch (room.kind) {
    case "living":
      return <Living r={room} s={s} night={night} ceiling={ceiling} />;
    case "bedroom":
    case "master":
      return <Bedroom r={room} s={s} night={night} ceiling={ceiling} master={room.kind === "master"} leafHere={(sd, a, b) => leafSwingsInto(t, room, sd, a, b)} walkin={hasWalkin(t, room)} />;
    case "kitchen":
      return <Kitchen r={room} s={s} night={night} />;
    case "pantry":
      return <Kitchen r={room} s={s} night={night} pantry />;
    case "bath":
      return <Bath r={room} s={s} night={night} commercial={commercial} />;
    case "foyer":
      return <Foyer r={room} s={s} night={night} commercial={commercial} />;
    case "balcony":
      return <Balcony r={room} commercial={commercial} />;
    case "utility":
      return <Utility r={room} s={s} />;
    case "office":
      return <OpenOffice r={room} night={night} ceiling={ceiling} />;
    case "cabin":
      return <Cabin r={room} s={s} night={night} />;
    case "conference":
      return <Conference r={room} s={s} night={night} />;
    case "showroom":
      return <Showroom r={room} s={s} night={night} ceiling={ceiling} />;
    case "storage":
      return <Storage r={room} s={s} />;
    case "dining":
      return <Dining r={room} s={s} night={night} ceiling={ceiling} />;
    case "passage":
      return <Passage r={room} night={night} ceiling={ceiling} />;
    case "walkin":
      return <WalkIn r={room} s={s} night={night} ceiling={ceiling} />;
  }
  return null;
}
