"use client";
import { LANDMARKS, compass16, compass8Name } from "./world/geo";
import { useExplorer } from "./store";

export function fmtDist(m: number) {
  return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`;
}

function angDiff(a: number, b: number) {
  return ((a - b + 540) % 360) - 180;
}

/** landmarks seen from a real-world point within ±spread° of a compass heading, nearest first */
export function landmarksToward(from: [number, number], heading: number, spread: number) {
  return LANDMARKS.map((l) => {
    const de = l.e - from[0], dn = l.n - from[1];
    const b = ((Math.atan2(de, dn) * 180) / Math.PI + 360) % 360;
    return { ...l, b, d: Math.hypot(de, dn) };
  })
    .filter((l) => l.d > 30 && Math.abs(angDiff(l.b, heading)) <= spread)
    .sort((a, b) => a.d - b.d);
}

export function CompassHud() {
  const heading = useExplorer((s) => s.heading);
  const camReal = useExplorer((s) => s.camReal);
  const level = useExplorer((s) => s.level);
  const view = useExplorer((s) => s.view);
  const preset = useExplorer((s) => s.preset);
  const show = (level === "unit" && view !== "dollhouse") || (level === "site" && preset !== "aerial");
  if (!show) return null;

  const ticks: { deg: number; label: string; major: boolean }[] = [];
  for (let d = Math.ceil((heading - 75) / 15) * 15; d <= heading + 75; d += 15) {
    const n = ((d % 360) + 360) % 360;
    const major = n % 45 === 0;
    ticks.push({ deg: d, label: major ? ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][n / 45] : String(n), major });
  }
  const inView = landmarksToward(camReal, heading, 32).slice(0, 4);

  return (
    <div className="absolute z-20 top-16 left-1/2 -translate-x-1/2 w-[min(520px,92vw)] rounded-2xl bg-black/50 backdrop-blur px-3 pt-1 pb-2 text-white pointer-events-none">
      <div className="compass">
        {ticks.map((t) => (
          <span key={t.deg} className={t.major ? "major" : ""} style={{ left: `${50 + ((t.deg - heading) / 150) * 100}%` }}>
            {t.label}
          </span>
        ))}
        <i className="absolute left-1/2 top-0 h-2 w-px bg-[var(--gold)]" />
      </div>
      <p className="text-center text-[12px] text-white/85">
        Facing <strong className="text-[var(--gold)]">{compass8Name(heading)}</strong> ({heading}°)
        {inView.length > 0 && (
          <>
            {" · "}
            {inView.map((l, i) => (
              <span key={l.name}>
                {i > 0 && ", "}
                {l.name} <span className="text-white/55">{fmtDist(l.d)}</span>
              </span>
            ))}
          </>
        )}
      </p>
    </div>
  );
}

export { compass16 };
