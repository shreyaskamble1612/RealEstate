"use client";
import type { Room, UnitType } from "@/data/project";
import { roomSides, freeSpot, type Seg, type Side, type SideInfo, WALL_T } from "../layout";
import { M, B, tiled } from "./kit";
import * as P from "./pieces";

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
    if (r.w >= 5) {
      out.push(
        <Free key="arm" x={wallX + dir * (dist - 1.55)} z={tvAt + (sofaLen / 2 + 0.55) * (tvAt > r.z + r.d / 2 ? -1 : 1)} ry={tvAt > r.z + r.d / 2 ? 0 : Math.PI}>
          <P.Sofa len={0.95} color="#b9a588" />
        </Free>,
      );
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
  if (ceiling)
    out.push(
      <group key="fan" position={[r.x + r.w / 2, 0, zL]}>
        <P.CeilingFan />
      </group>,
      ...[-1, 1].map((k) => (
        <group key={`dl${k}`} position={[r.x + r.w / 2 + k * r.w * 0.3, 0, zL]}>
          <P.DownLight night={night} />
        </group>
      )),
    );
  return <>{out}</>;
}

/* ================================================================== bedrooms */

function Bedroom({ r, s, night, ceiling, master }: { r: Room; s: Record<Side, SideInfo>; night: boolean; ceiling: boolean; master: boolean }) {
  const out: React.ReactNode[] = [];
  const placed: Rect[] = [];
  const bw = master && Math.min(r.w, r.d) >= 3.6 ? 1.8 : Math.min(r.w, r.d) >= 3 ? 1.5 : 1.2;
  const bl = 2.05;
  let bed: { side: Side; at: number; stands: boolean } | null = null;
  for (const sd of ["z0", "x0", "x1", "z1"] as Side[]) {
    if (perp(r, sd) < bl + 0.75) continue;
    for (const stands of [true, false]) {
      const len = bw + 0.4 + (stands ? 1.0 : 0);
      const at = freeSpot(s[sd], len, { avoidGlass: true });
      if (at !== null) {
        bed = { side: sd, at, stands };
        break;
      }
    }
    if (bed) break;
  }
  if (bed) {
    const { side, at, stands } = bed;
    out.push(
      <Piece key="bed" r={r} side={side} along={at} depth={bl + 0.1}>
        <group position={[0, 0, 0.05]}>
          <P.Bed w={bw} duvet={master ? "#8c6d5a" : "#5f7d8c"} />
        </group>
      </Piece>,
    );
    placed.push(rectOf(r, side, at, bw + 0.4, bl + 0.5));
    if (stands)
      for (const k of [-1, 1]) {
        const a = at + k * (bw / 2 + 0.45);
        out.push(
          <Piece key={`ns${k}`} r={r} side={side} along={a} depth={0.4}>
            <P.Nightstand night={night} />
          </Piece>,
        );
        placed.push(rectOf(r, side, a, 0.5, 0.45));
      }
    out.push(
      <Piece key="art" r={r} side={side} along={at} depth={0.03} y={1.72}>
        <P.WallArt w={Math.min(1.2, bw * 0.7)} h={0.5} v={master ? 2 : 1} />
      </Piece>,
    );
  }
  // wardrobe on the best remaining solid wall
  let wardrobeDone = false;
  for (const sd of (["x1", "x0", "z0", "z1"] as Side[]).filter((x) => x !== bed?.side)) {
    for (const ww of [2.1, 1.8, 1.5, 1.2]) {
      if (ww > sideLen(r, sd) - 0.3) continue;
      const at = freeSpot(s[sd], ww, { avoidGlass: true });
      if (at === null) continue;
      const rc = rectOf(r, sd, at, ww, 0.6 + 0.6);
      if (placed.some((p) => hits(p, rc))) continue;
      out.push(
        <Piece key="wd" r={r} side={sd} along={at} depth={0.6}>
          <P.Wardrobe w={ww} color={master ? "#d9cbb5" : "#e7e1d6"} />
        </Piece>,
      );
      placed.push(rc);
      wardrobeDone = true;
      break;
    }
    if (wardrobeDone) break;
  }
  // study desk (kids/guest) or dresser (master)
  for (const sd of ["x0", "x1", "z1", "z0"] as Side[]) {
    const len = master ? 1.0 : 1.2;
    const at = freeSpot(s[sd], len, { avoidGlass: !master });
    if (at === null) continue;
    const rc = rectOf(r, sd, at, len, master ? 0.5 : 1.25);
    if (placed.some((p) => hits(p, rc))) continue;
    out.push(
      <Piece key="desk" r={r} side={sd} along={at} depth={master ? 0.45 : 0.55}>
        {master ? <P.Dresser /> : <P.StudyDesk night={night} />}
      </Piece>,
    );
    placed.push(rc);
    break;
  }
  // plant in a free corner
  const corners: [number, number][] = [
    [r.x + IN + 0.3, r.z + r.d - IN - 0.3],
    [r.x + r.w - IN - 0.3, r.z + r.d - IN - 0.3],
    [r.x + r.w - IN - 0.3, r.z + IN + 0.3],
    [r.x + IN + 0.3, r.z + IN + 0.3],
  ];
  const c = corners.find(([x, z]) => !placed.some((p) => hits(p, [x - 0.3, z - 0.3, x + 0.3, z + 0.3])) && !Object.values(s).some((sd) => sd.doors.some(([a, b]) => (sd.side[0] === "z" ? x : z) > a - 0.5 && (sd.side[0] === "z" ? x : z) < b + 0.5)));
  if (c) out.push(<P.PottedPlant key="pl" kind={master ? "areca" : "snake"} size={master ? 1 : 0.9} p={[c[0], 0, c[1]]} />);
  if (ceiling)
    out.push(
      <group key="fan" position={[r.x + r.w / 2, 0, r.z + r.d / 2]}>
        <P.CeilingFan />
      </group>,
    );
  return <>{out}</>;
}

/* ================================================================== kitchen / pantry */

function Kitchen({ r, s, night, pantry }: { r: Room; s: Record<Side, SideInfo>; night: boolean; pantry?: boolean }) {
  const out: React.ReactNode[] = [];
  const opts = (["z0", "x0", "x1", "z1"] as Side[])
    .map((sd) => ({ sd, iv: longest(freeIntervals(s[sd], false)) }))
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
  const longZ = r.d >= r.w;
  const longSides: Side[] = longZ ? ["x0", "x1"] : ["z0", "z1"];
  const shortSides: Side[] = longZ ? ["z0", "z1"] : ["x0", "x1"];
  const doorOf = (sd: Side) => s[sd].doors.length > 0;
  const far = shortSides.find((sd) => !doorOf(sd)) ?? shortSides[1];
  const near = opposite[far];
  const L = longZ ? r.d : r.w;
  const start = longZ ? r.z : r.x;
  const farEnd = far === "z1" || far === "x1";
  const showerDepth = commercial ? 0 : Math.min(1.1, L * 0.32);
  // along-coordinate helpers measured from the door end
  const fromNear = (d: number) => (farEnd ? start + d : start + L - d);
  const wallA = longSides.find((sd) => !doorOf(sd)) ?? longSides[0];
  if (!commercial)
    out.push(
      <Piece key="sh" r={r} side={far} along={longZ ? r.x + r.w / 2 : r.z + r.d / 2} depth={showerDepth}>
        <P.ShowerZone w={(longZ ? r.w : r.d) - IN * 2} d={showerDepth} night={night} />
      </Piece>,
    );
  const usable = L - showerDepth - IN * 2;
  out.push(
    <Piece key="van" r={r} side={wallA} along={fromNear(IN + Math.min(0.75, usable * 0.3))} depth={0.46}>
      <P.Vanity night={night} w={Math.min(0.75, (longZ ? r.w : r.d) - 0.6)} />
    </Piece>,
    <Piece key="wc" r={r} side={wallA} along={fromNear(IN + Math.min(usable - 0.35, 1.55))} depth={0.62}>
      <P.WC />
    </Piece>,
  );
  const wallB = opposite[wallA];
  if (!doorOf(wallB) || commercial)
    out.push(
      <Piece key="tr" r={r} side={wallB} along={fromNear(IN + usable * 0.55)} depth={0.06}>
        <P.TowelRail color={commercial ? "#e6e1d4" : "#4f8a8b"} />
      </Piece>,
    );
  void near;
  return <>{out}</>;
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

/* ================================================================== doors, sliding doors & curtains for the whole unit */

const PRIORITY: Record<string, number> = { bath: 5, bedroom: 4, master: 4, cabin: 4, conference: 4, storage: 3, pantry: 3, utility: 3, kitchen: 2 };

export function Openings({ t, segs, night }: { t: UnitType; segs: Seg[]; night: boolean }) {
  const out: React.ReactNode[] = [];
  for (const room of t.rooms) {
    if (room.kind === "balcony") continue;
    const s = roomSides(t, room, segs);
    for (const sd of ["z0", "z1", "x0", "x1"] as Side[]) {
      const info = s[sd];
      for (const [a, b] of info.doors) {
        const c = (a + b) / 2;
        const edge = sd === "z0" ? room.z : sd === "z1" ? room.z + room.d : sd === "x0" ? room.x : room.x + room.w;
        const other = t.rooms.find((o) => {
          if (o === room) return false;
          const oe = sd === "z0" ? o.z + o.d : sd === "z1" ? o.z : sd === "x0" ? o.x + o.w : o.x;
          if (Math.abs(oe - edge) > 1e-3) return false;
          const [lo, hi] = sd[0] === "z" ? [o.x, o.x + o.w] : [o.z, o.z + o.d];
          return c > lo && c < hi;
        });
        const ry = sd === "z0" ? 0 : sd === "z1" ? Math.PI : sd === "x0" ? Math.PI / 2 : -Math.PI / 2;
        const pos: [number, number, number] = sd[0] === "z" ? [c, 0, edge] : [edge, 0, c];
        const w = b - a;
        if (other?.kind === "balcony") {
          out.push(
            <group key={`${room.id}${sd}${a}`} position={pos} rotation={[0, ry, 0]}>
              <P.SlidingDoor w={w} />
            </group>,
          );
          continue;
        }
        if (other) {
          const mine = PRIORITY[room.kind] ?? 1, theirs = PRIORITY[other.kind] ?? 1;
          if (mine < theirs || (mine === theirs && room.id > other.id)) continue;
        }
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
        out.push(
          <group key={`${room.id}${sd}${a}`} position={pos} rotation={[0, ry, 0]}>
            <P.Door w={w - 0.04} main={main} color={main ? "#6e4a30" : "#a07650"} open={main ? 1.2 : 1.45} />
          </group>,
        );
      }
      // curtains across each glazed wall of living rooms, bedrooms and cabins
      if (["living", "bedroom", "master", "cabin", "conference"].includes(room.kind) && info.glass.length) {
        const lo = Math.min(...info.glass.map((g) => g[0])), hi = Math.max(...info.glass.map((g) => g[1]));
        if (hi - lo > 0.8) {
          const p = place(room, sd, (lo + hi) / 2, 0);
          out.push(
            <group key={`cur${room.id}${sd}`} position={[p.x, 0, p.z]} rotation={[0, p.ry, 0]}>
              <P.Curtains w={hi - lo} color={room.kind === "living" ? "#d9cbb5" : room.kind === "master" ? "#b9a588" : room.kind === "bedroom" ? "#c9d3d6" : "#8f969c"} />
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
      return <Bedroom r={room} s={s} night={night} ceiling={ceiling} master={room.kind === "master"} />;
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
  }
  return null;
}
