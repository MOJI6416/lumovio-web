import { HubRoute, hubMetadata } from "@/components/browse/hub-route";

type Params = Promise<{ locale: string; facet: string; value: string }>;

export async function generateMetadata({ params }: { params: Params }) {
  const { locale, facet, value } = await params;
  return hubMetadata(locale, "anime", facet, value);
}

/** Anime narrowed by one trait: a genre, a theme, a decade or a year. */
export default async function AnimeTraitPage({ params }: { params: Params }) {
  const { locale, facet, value } = await params;
  return <HubRoute locale={locale} section="anime" facet={facet} value={value} />;
}
