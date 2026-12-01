"use client";
import { useEffect, useState } from "react";

export function EnquiryForm() {
  const [unit, setUnit] = useState("");
  const [sent, setSent] = useState(false);

  useEffect(() => {
    const u = new URLSearchParams(window.location.search).get("unit");
    if (u) setUnit(u);
  }, []);

  if (sent)
    return (
      <div className="rounded-2xl bg-white/5 border border-white/10 p-10 text-center">
        <p className="font-display text-3xl mb-2">Thank you.</p>
        <p className="text-white/60">Our sales team will call you shortly{unit ? ` about ${unit}` : ""}.</p>
      </div>
    );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        // TODO: connect to CRM / email API route
        setSent(true);
      }}
      className="grid sm:grid-cols-2 gap-4"
    >
      {[
        ["First name", "text", true],
        ["Last name", "text", true],
        ["Email", "email", true],
        ["Phone", "tel", true],
      ].map(([label, type, req]) => (
        <label key={label as string} className="block">
          <span className="text-xs uppercase tracking-widest text-white/50">{label}</span>
          <input required={req as boolean} type={type as string} className="mt-1 w-full rounded-lg bg-white/5 border border-white/15 px-4 py-3 outline-none focus:border-[var(--gold)]" />
        </label>
      ))}
      <label className="block">
        <span className="text-xs uppercase tracking-widest text-white/50">Interested in</span>
        <select className="mt-1 w-full rounded-lg bg-[var(--ink-2)] border border-white/15 px-4 py-3 outline-none focus:border-[var(--gold)]">
          <option>2 BHK</option>
          <option>3 BHK</option>
          <option>4 BHK</option>
          <option>4 BHK Penthouse</option>
          <option>Retail / Office</option>
        </select>
      </label>
      <label className="block">
        <span className="text-xs uppercase tracking-widest text-white/50">Unit (optional)</span>
        <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="e.g. C-1401" className="mt-1 w-full rounded-lg bg-white/5 border border-white/15 px-4 py-3 outline-none focus:border-[var(--gold)]" />
      </label>
      <label className="block sm:col-span-2">
        <span className="text-xs uppercase tracking-widest text-white/50">Message</span>
        <textarea rows={3} className="mt-1 w-full rounded-lg bg-white/5 border border-white/15 px-4 py-3 outline-none focus:border-[var(--gold)]" />
      </label>
      <label className="sm:col-span-2 flex gap-2 text-xs text-white/50">
        <input type="checkbox" required defaultChecked className="mt-0.5 accent-[var(--gold)]" />I authorise the team to contact me via Email, SMS, WhatsApp or call.
      </label>
      <button className="btn-gold sm:col-span-2 justify-center">Submit enquiry</button>
    </form>
  );
}
