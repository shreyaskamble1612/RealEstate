"use client";
import Link from "next/link";
import { useState } from "react";
import { UNIT_TYPES, TOWERS, formatPrice } from "@/data/project";
import { FloorPlan2D } from "../FloorPlan2D";

const SAMPLE: Record<string, string> = {
  "2bhk": "/explore?tower=E&floor=9&unit=1",
  "2bhk-end": "/explore?tower=E&floor=9&unit=2",
  "2bhk-d": "/explore?tower=D&floor=9&unit=8",
  "3bhk-b": "/explore?tower=B&floor=10&unit=3",
  "3bhk": "/explore?tower=C&floor=10&unit=2",
  "4bhk": "/explore?tower=B&floor=10&unit=1",
  shop: "/explore?tower=A&floor=0&unit=1",
  office: "/explore?tower=A&floor=5&unit=2",
};

export function FloorPlans() {
  const ids = Object.keys(UNIT_TYPES);
  const [active, setActive] = useState(ids[0]);
  const t = UNIT_TYPES[active];
  const towersOf = (id: string) => TOWERS.filter((tw) => tw.layout.slots.some((q) => q.type === id) || (id === "penthouse" && tw.penthouseFrom) || (id === "shop" && tw.shopFloorsBelow));
  const towers = towersOf(active);

  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-8">
        {ids.map((id) => (
          <button
            key={id}
            onClick={() => setActive(id)}
            className={`rounded-full px-5 py-2 text-sm border transition ${active === id ? "bg-[var(--ink)] text-white border-[var(--ink)]" : "border-black/15 hover:border-black/40"}`}
          >
            {UNIT_TYPES[id].short}
            {!UNIT_TYPES[id].commercial && <span className="opacity-60"> · {towersOf(id).map((tw) => tw.id).join(", ")}</span>}
          </button>
        ))}
      </div>
      <div className="grid md:grid-cols-[1.3fr_1fr] gap-10 items-start">
        <div className="rounded-2xl bg-white p-4 md:p-6 shadow-sm border border-black/5">
          <FloorPlan2D type={t} />
        </div>
        <div>
          <p className="eyebrow">{t.commercial ? "Commercial" : "Residential"}</p>
          <h3 className="font-display text-4xl mb-4">{t.label}</h3>
          <dl className="grid grid-cols-3 gap-3 mb-6">
            {[
              ["Carpet", `${t.carpetSqft} sq.ft`],
              ["Super built-up", `${t.superSqft} sq.ft`],
              ["Starting", formatPrice(t.priceLakh)],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-[var(--sand)] p-3">
                <dt className="text-[10px] uppercase tracking-widest text-[var(--muted)]">{k}</dt>
                <dd className="font-semibold mt-1">{v}</dd>
              </div>
            ))}
          </dl>
          <ul className="text-sm text-[var(--muted)] space-y-1 mb-6">
            {t.rooms.map((r) => (
              <li key={r.id} className="flex justify-between border-b border-black/5 py-1">
                <span>{r.name}</span>
                <span>
                  {(r.w * 3.281).toFixed(1)}′ × {(r.d * 3.281).toFixed(1)}′
                </span>
              </li>
            ))}
          </ul>
          {t.plan && <p className="text-xs text-[var(--muted)] mb-2">Layout traced from the {t.plan.source}.</p>}
          <p className="text-sm text-[var(--muted)] mb-5">Available in {towers.map((x) => x.name).join(", ")}.</p>
          <Link href={SAMPLE[active]} className="btn-gold">
            Walk through this home in 3D →
          </Link>
        </div>
      </div>
    </div>
  );
}
