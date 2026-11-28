import { notFound } from "next/navigation";
import { redirect } from "@/i18n/navigation";
import { hubGridHref, hubKeyOf, isHubFacet } from "@/lib/hub-href";

type Params = Promise<{ locale: string; facet: string; value: string }>;

export const metadata = { robots: { index: false } };

/** An anime trait page on a TV: the anime grid with the trait as its filter (the TV shell has no such page). */
export default async function TvAnimeTraitPage({ params }: { params: Params }) {
  const { locale, facet, value } = await params;
  if (!isHubFacet(facet) || !/^[a-z0-9-]{2,40}$/.test(value)) notFound();
  redirect({ href: hubGridHref("anime", facet, hubKeyOf(facet, value)), locale });
}
