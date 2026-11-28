import { notFound } from "next/navigation";
import { HubRoute, hubMetadata } from "@/components/browse/hub-route";

type Params = Promise<{ locale: string; kind: string; facet: string; value: string }>;

export async function generateMetadata({ params }: { params: Params }) {
  const { locale, kind, facet, value } = await params;
  if (kind !== "movie" && kind !== "tv") return {};
  return hubMetadata(locale, kind, facet, value);
}

/** Films or series narrowed by one trait: a genre, a theme, a mood, a country, a decade or a year. */
export default async function SectionTraitPage({ params }: { params: Params }) {
  const { locale, kind, facet, value } = await params;
  if (kind !== "movie" && kind !== "tv") notFound();
  return <HubRoute locale={locale} section={kind} facet={facet} value={value} />;
}
