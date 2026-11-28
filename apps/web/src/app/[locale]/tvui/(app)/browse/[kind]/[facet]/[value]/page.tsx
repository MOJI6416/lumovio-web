import { notFound } from "next/navigation";
import { redirect } from "@/i18n/navigation";
import { hubGridHref, hubKeyOf, isHubFacet } from "@/lib/hub-href";

type Params = Promise<{ locale: string; kind: string; facet: string; value: string }>;

export const metadata = { robots: { index: false } };

/** A section's trait page on a TV: the section's grid with the trait as its filter (the TV shell has no such page). */
export default async function TvSectionTraitPage({ params }: { params: Params }) {
  const { locale, kind, facet, value } = await params;
  if ((kind !== "movie" && kind !== "tv") || !isHubFacet(facet) || !/^[a-z0-9-]{2,40}$/.test(value)) notFound();
  redirect({ href: hubGridHref(kind, facet, hubKeyOf(facet, value)), locale });
}
