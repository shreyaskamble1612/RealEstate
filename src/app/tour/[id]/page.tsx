import { notFound, redirect } from "next/navigation";
import { BAKED } from "@/components/tour/tours";

/** share link for a flat: /tour/c-3bhk opens the full explorer, already walking inside that flat */
export function generateStaticParams() {
  return Object.values(BAKED).map((t) => ({ id: t.id }));
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const flat = Object.values(BAKED).find((t) => t.id === id);
  if (!flat) notFound();
  const { tower, floor, unit } = flat.link;
  redirect(`/explore?tower=${tower}&floor=${floor}&unit=${unit}&view=walk`);
}
