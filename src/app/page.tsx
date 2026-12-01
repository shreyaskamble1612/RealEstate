import Link from "next/link";
import { AMENITIES, HIGHLIGHTS, LOCATIONS, PROJECT, RENDERS, TOWERS, floorList } from "@/data/project";
import { FloorPlans } from "@/components/site/FloorPlans";
import { EnquiryForm } from "@/components/site/EnquiryForm";
import { Gallery } from "@/components/site/Gallery";
import { HeroVideo } from "@/components/site/HeroVideo";

const NAV = [
  ["Overview", "#overview"],
  ["3D Explorer", "#explorer"],
  ["Virtual Tour", "#tour"],
  ["Gallery", "#gallery"],
  ["Amenities", "#amenities"],
  ["Floor Plans", "#plans"],
  ["Location", "#location"],
];

const JOURNEY = [
  ["01", "Township", "Fly over the 9-acre campus: commercial frontage, entrance, courtyard and towers."],
  ["02", "Building", "Pick a tower or the commercial block and scan its floors by availability."],
  ["03", "Floor", "The floor opens up so you can see every home or office on it."],
  ["04", "Home", "Enter a home: dollhouse cutaway and room-by-room walkthrough."],
  ["05", "The view", "Stand on the balcony and see the real view from that height."],
];

/* eslint-disable @next/next/no-img-element */
export default function Home() {
  return (
    <main>
      {/* NAV */}
      <header className="fixed top-0 inset-x-0 z-50 text-white bg-gradient-to-b from-black/60 to-transparent">
        <div className="mx-auto max-w-7xl flex items-center justify-between px-4 md:px-8 py-4">
          <a href="#top" className="font-display text-2xl tracking-wide">
            Highstreet <span className="text-[var(--gold)]">CBD</span>
          </a>
          <nav className="hidden lg:flex gap-7 text-sm text-white/85">
            {NAV.map(([l, h]) => (
              <a key={h} href={h} className="hover:text-[var(--gold)] transition">
                {l}
              </a>
            ))}
          </nav>
          <a href="#enquire" className="btn-gold !py-2 !px-5 text-sm">
            Enquire
          </a>
        </div>
      </header>

      {/* HERO */}
      <section id="top" className="relative h-[100svh] min-h-[600px] overflow-hidden bg-[var(--ink)] text-white">
        <img src={RENDERS.commercialCorner} alt="" className="absolute inset-0 h-full w-full object-cover" />
        <HeroVideo poster={RENDERS.commercialCorner} />
        {/* the source clip is only 720p: a fine screen texture + vignette hide the upscaling softness */}
        <div className="hero-grain absolute inset-0" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_35%,rgba(0,0,0,0.55)_100%)]" />
        <div className="absolute inset-0 bg-gradient-to-t from-[var(--ink)] via-black/25 to-black/45" />
        <div className="relative z-10 h-full mx-auto max-w-7xl px-4 md:px-8 flex flex-col justify-end pb-24">
          <p className="eyebrow rise">Welcome to</p>
          <h1 className="font-display text-6xl sm:text-8xl md:text-[9rem] leading-[0.9] rise" style={{ animationDelay: ".1s" }}>
            Highstreet CBD
          </h1>
          <p className="mt-3 text-lg text-white/85 rise" style={{ animationDelay: ".2s" }}>
            {PROJECT.tagline} · by {PROJECT.by} · {PROJECT.sub}
          </p>
          <div className="mt-8 flex flex-wrap gap-3 rise" style={{ animationDelay: ".3s" }}>
            <Link href="/explore" className="btn-gold">
              Explore in 3D →
            </Link>
            <a href="#tour" className="btn-ghost">
              ▶ Watch virtual tour
            </a>
          </div>
        </div>
        <a href="#overview" className="absolute bottom-6 left-1/2 -translate-x-1/2 z-10 text-[11px] tracking-[0.3em] text-white/60">
          SCROLL
        </a>
      </section>

      {/* STATS */}
      <section className="bg-[var(--ink)] text-white">
        <div className="mx-auto max-w-7xl px-4 md:px-8 grid grid-cols-2 md:grid-cols-6 gap-px bg-white/10 border-y border-white/10">
          {PROJECT.stats.map((s) => (
            <div key={s.label} className="bg-[var(--ink)] py-6 px-4">
              <p className="text-[10px] uppercase tracking-[0.2em] text-white/45">{s.label}</p>
              <p className="font-display text-2xl mt-1">{s.value}</p>
            </div>
          ))}
        </div>
      </section>

      {/* OVERVIEW */}
      <section id="overview" className="mx-auto max-w-7xl px-4 md:px-8 py-24">
        <div className="grid md:grid-cols-2 gap-12 items-center">
          <div>
            <p className="eyebrow">Overview</p>
            <h2 className="font-display text-5xl md:text-6xl leading-[1] mb-6">A city within the city.</h2>
            <div className="text-[var(--muted)] text-lg leading-relaxed space-y-4">
              <p>
                Highstreet CBD brings high-street retail, business suites and six residential towers together on 9 landscaped acres opposite Hockey Stadium Chowk,
                Kolhapur. Double-height shopfronts line the main road; behind a planted entrance gate, a palm-lined driveway leads to a private courtyard of pool,
                courts and gardens.
              </p>
              <p className="text-sm">{PROJECT.address}</p>
            </div>
          </div>
          <div className="relative">
            <img src={RENDERS.aerialDay} alt="Highstreet CBD aerial view" className="w-full rounded-2xl shadow-xl" />
            <img src={RENDERS.entrance} alt="Entrance gate" className="hidden md:block absolute -bottom-10 -left-10 w-1/2 rounded-xl border-4 border-[var(--ivory)] shadow-xl" />
          </div>
        </div>
        <div className="grid md:grid-cols-3 gap-6 mt-24">
          {HIGHLIGHTS.map((h, i) => (
            <div key={h.title} className="rounded-2xl bg-white overflow-hidden border border-black/5">
              <img src={h.image} alt={h.title} className="w-full aspect-[16/10] object-cover" />
              <div className="p-7">
                <p className="font-display text-4xl text-[var(--gold)]">0{i + 1}</p>
                <h3 className="font-display text-2xl mt-2 mb-2">{h.title}</h3>
                <p className="text-sm text-[var(--muted)]">{h.body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3D EXPLORER */}
      <section id="explorer" className="relative bg-[var(--ink)] text-white py-24 overflow-hidden">
        <img src={RENDERS.aerialNight} alt="" className="absolute inset-0 h-full w-full object-cover opacity-30" />
        <div className="absolute inset-0 bg-gradient-to-b from-[var(--ink)] via-[var(--ink)]/70 to-[var(--ink)]" />
        <div className="relative mx-auto max-w-7xl px-4 md:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
            <div>
              <p className="eyebrow">Interactive 3D</p>
              <h2 className="font-display text-5xl md:text-6xl leading-[1]">
                Walk the township
                <br />
                before it&apos;s built.
              </h2>
            </div>
            <Link href="/explore" className="btn-gold self-start md:self-auto">
              Launch 3D explorer →
            </Link>
          </div>
          <ol className="grid md:grid-cols-5 gap-px bg-white/10 rounded-2xl overflow-hidden">
            {JOURNEY.map(([n, t, b]) => (
              <li key={n} className="bg-[var(--ink-2)]/90 p-6">
                <p className="text-[var(--gold)] text-sm">{n}</p>
                <p className="font-display text-2xl mt-6">{t}</p>
                <p className="text-sm text-white/55 mt-2">{b}</p>
              </li>
            ))}
          </ol>
          <div className="mt-10 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
            {TOWERS.map((t) => (
              <Link key={t.id} href={`/explore?tower=${t.id}`} className="group rounded-xl overflow-hidden border border-white/10 bg-white/5 hover:border-[var(--gold)] transition">
                <img src={t.image} alt={t.name} className="w-full aspect-[4/3] object-cover group-hover:scale-105 transition duration-500" />
                <div className="p-3">
                  <p className="font-display text-xl leading-tight">{t.name}</p>
                  <p className="text-[11px] text-white/55 mt-1">
                    {t.use} · {floorList(t).length} floors
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* VIRTUAL TOUR */}
      <section id="tour" className="mx-auto max-w-7xl px-4 md:px-8 py-24">
        <p className="eyebrow">Virtual tour</p>
        <h2 className="font-display text-5xl md:text-6xl mb-10">See it in motion.</h2>
        <video className="w-full rounded-2xl bg-black aspect-video" src="/media/virtual-tour.mp4" poster={RENDERS.aerialDay} controls preload="metadata" playsInline />
      </section>

      {/* GALLERY */}
      <section id="gallery" className="bg-[var(--ink)] text-white py-24">
        <div className="mx-auto max-w-7xl px-4 md:px-8">
          <p className="eyebrow">Gallery</p>
          <h2 className="font-display text-5xl md:text-6xl mb-10">Every corner, rendered.</h2>
          <Gallery />
        </div>
      </section>

      {/* AMENITIES */}
      <section id="amenities" className="bg-[var(--sand)] py-24">
        <div className="mx-auto max-w-7xl px-4 md:px-8">
          <p className="eyebrow">Amenities</p>
          <h2 className="font-display text-5xl md:text-6xl mb-12">30+ ways to live well.</h2>
          <div className="grid md:grid-cols-3 gap-6">
            {AMENITIES.map((g) => (
              <div key={g.group} className="rounded-2xl bg-[var(--ivory)] overflow-hidden">
                <img src={g.image} alt={g.group} className="w-full aspect-[16/10] object-cover" />
                <div className="p-8">
                  <h3 className="font-display text-3xl mb-5">{g.group}</h3>
                  <ul className="space-y-2">
                    {g.items.map((i) => (
                      <li key={i} className="flex items-center gap-3 text-[15px]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[var(--gold)]" />
                        {i}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FLOOR PLANS */}
      <section id="plans" className="mx-auto max-w-7xl px-4 md:px-8 py-24">
        <p className="eyebrow">Floor plans</p>
        <h2 className="font-display text-5xl md:text-6xl mb-10">Find your layout.</h2>
        <FloorPlans />
      </section>

      {/* LOCATION */}
      <section id="location" className="bg-[var(--ink)] text-white py-24">
        <div className="mx-auto max-w-7xl px-4 md:px-8 grid md:grid-cols-2 gap-12">
          <div>
            <p className="eyebrow">Location</p>
            <h2 className="font-display text-5xl md:text-6xl mb-8">Explore the location.</h2>
            <ul className="divide-y divide-white/10">
              {LOCATIONS.map((l) => (
                <li key={l.name} className="flex justify-between py-3">
                  <span className="text-white/80">{l.name}</span>
                  <span className="text-[var(--gold)]">{l.km} km</span>
                </li>
              ))}
            </ul>
            <p className="text-sm text-white/50 mt-6">{PROJECT.address}</p>
          </div>
          <iframe
            title="Highstreet CBD location"
            className="w-full h-[420px] md:h-full min-h-[380px] rounded-2xl grayscale-[40%]"
            loading="lazy"
            src="https://www.google.com/maps?q=Hockey+Stadium+Chowk+Kalamba+Kolhapur+416007&output=embed"
          />
        </div>
      </section>

      {/* ENQUIRE */}
      <section id="enquire" className="relative bg-[var(--ink-2)] text-white py-24 overflow-hidden">
        <img src={RENDERS.poolNight} alt="" className="absolute inset-0 h-full w-full object-cover opacity-15" />
        <div className="relative mx-auto max-w-5xl px-4 md:px-8 grid md:grid-cols-[1fr_1.4fr] gap-12">
          <div>
            <p className="eyebrow">Enquire</p>
            <h2 className="font-display text-5xl mb-6">Start your journey with us.</h2>
            <div className="space-y-4 text-sm text-white/70">
              <p>
                <span className="block text-white/40 text-xs uppercase tracking-widest">Call</span>
                {PROJECT.phone} · {PROJECT.office}
              </p>
              <p>
                <span className="block text-white/40 text-xs uppercase tracking-widest">Email</span>
                {PROJECT.email}
              </p>
              <p>
                <span className="block text-white/40 text-xs uppercase tracking-widest">Corporate office</span>
                {PROJECT.corporate}
              </p>
            </div>
          </div>
          <EnquiryForm />
        </div>
      </section>

      <footer className="bg-[var(--ink)] text-white/45 text-xs py-10">
        <div className="mx-auto max-w-7xl px-4 md:px-8 flex flex-col md:flex-row gap-4 justify-between">
          <p>
            © {new Date().getFullYear()} AMGOC Group · Highstreet CBD — Elevate Your Dreams. Renders, layouts and prices are indicative.
          </p>
          <p>{PROJECT.credits.map(([k, v]) => `${k}: ${v}`).join(" · ")}</p>
        </div>
      </footer>
    </main>
  );
}
