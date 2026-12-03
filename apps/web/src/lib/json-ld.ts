import type { AwardGroup, PersonDetails, PersonSummary, TitleDetails } from "@lumovio/contracts";
import { tmdbImage } from "@/lib/images";
import { SITE_URL } from "@/lib/seo";
import { collectionHref, companyHref } from "@/lib/hub-href";
import { personHref } from "@/lib/slug";

/*
 * schema.org markup of the title and person pages (JSON-LD): each names itself by its canonical address (`@id`,
 * `url`) and the same entity on IMDb, Wikidata and TMDB (`sameAs`); people in a title's credits link their own page.
 */

/** An address of the site, absolute and percent-encoded (a slug may be Cyrillic). */
const absolute = (path: string) => `${SITE_URL}${encodeURI(path)}`;

const personRef = (p: PersonSummary) => ({ "@type": "Person", name: p.name, ...(p.code ? { url: absolute(personHref(p)) } : {}) });

/** The awards won, as schema.org's `award` text: «Academy Awards — Best Sound (2011)», the first 20. */
const awardsWon = (awards: AwardGroup[] | undefined) => {
  const won = (awards ?? []).flatMap((g) => g.entries.filter((e) => e.won).map((e) => `${g.name}${e.category ? ` — ${e.category}` : ""} (${e.year})`)).slice(0, 20);
  return won.length > 0 ? { award: won } : {};
};

/** `path`: the page's canonical address in its language. */
export function titleJsonLd(d: TitleDetails, path: string) {
  const url = absolute(path);
  const sameAs = [
    d.externalIds.imdb ? `https://www.imdb.com/title/${d.externalIds.imdb}/` : null,
    d.externalIds.wikidata ? `https://www.wikidata.org/wiki/${d.externalIds.wikidata}` : null,
    d.tmdbId > 0 ? `https://www.themoviedb.org/${d.kind}/${d.tmdbId}` : null,
  ].filter((x): x is string => x !== null);
  return {
    "@context": "https://schema.org",
    "@type": d.kind === "movie" ? "Movie" : "TVSeries",
    "@id": url,
    url,
    name: d.title,
    alternateName: d.originalTitle ?? undefined,
    datePublished: d.releaseDate ?? undefined,
    description: d.overview ?? undefined,
    image: tmdbImage(d.posterPath, "w500") ?? undefined,
    genre: d.genres.map((g) => g.name),
    director: d.crew.filter((c) => c.job === "Director").map(personRef),
    ...(d.kind === "tv" && d.creators.length > 0 ? { creator: d.creators.map(personRef) } : {}),
    actor: d.cast.slice(0, 8).map(personRef),
    // The film series it is a part of, the studios that made it, the countries it comes from — by their own pages.
    ...(d.collection?.code ? { isPartOf: { "@type": "CreativeWorkSeries", name: d.collection.name, url: absolute(collectionHref({ code: d.collection.code, name: d.collection.name })) } } : {}),
    ...(d.traits && d.traits.companies.some((c) => c.role === "production")
      ? {
          productionCompany: d.traits.companies
            .filter((c) => c.role === "production")
            .slice(0, 5)
            .map((c) => ({ "@type": "Organization", name: c.name, ...(c.page ? { url: absolute(companyHref(c)) } : {}) })),
        }
      : {}),
    ...(d.countries.length > 0 ? { countryOfOrigin: d.countries.map((c) => ({ "@type": "Country", name: c })) } : {}),
    ...awardsWon(d.awards),
    sameAs,
  };
}

/** `path`: the page's canonical address in its language; `description`: the biography as the page shows it. */
export function personJsonLd(p: PersonDetails, path: string, description: string | null) {
  const url = absolute(path);
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    "@id": url,
    url,
    name: p.name,
    image: tmdbImage(p.profilePath, "h632") ?? undefined,
    description: description ? description.slice(0, 300) : undefined,
    birthDate: p.birthday ?? undefined,
    deathDate: p.deathday ?? undefined,
    birthPlace: p.placeOfBirth ? { "@type": "Place", name: p.placeOfBirth } : undefined,
    gender: p.gender === "female" ? "Female" : p.gender === "male" ? "Male" : undefined,
    ...awardsWon(p.awards),
    // The person's own site and profiles elsewhere, TMDB, IMDb and Wikidata among them.
    sameAs: (p.links ?? []).map((l) => l.url),
  };
}

/** A page's trail from the home page: names and canonical paths (BreadcrumbList; the last is the page itself). */
export function breadcrumbJsonLd(trail: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: absolute(c.path) })),
  };
}

/** A list of titles a page is made of (a trait page's, a series' parts in order, a company's), by their own addresses. */
function titleList(items: { name: string; path: string }[], ordered: boolean) {
  return {
    "@type": "ItemList",
    ...(ordered ? { itemListOrder: "https://schema.org/ItemListOrderAscending" } : {}),
    numberOfItems: items.length,
    itemListElement: items.map((x, i) => ({ "@type": "ListItem", position: i + 1, url: absolute(x.path), name: x.name })),
  };
}

/** A trait page or a film series: a collection page whose main entity is its list of titles. */
export function collectionPageJsonLd(name: string, path: string, items: { name: string; path: string }[], ordered = false, description?: string) {
  const url = absolute(path);
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": url,
    url,
    name,
    ...(description ? { description } : {}),
    mainEntity: titleList(items, ordered),
  };
}

/** A studio's or a network's page: the organization, and what it made as a list. */
export function companyJsonLd(c: { name: string; logo: string | null; tmdb?: { id: number; network: boolean } | null }, path: string, items: { name: string; path: string }[]) {
  const url = absolute(path);
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": url,
    url,
    name: c.name,
    ...(c.logo ? { logo: c.logo } : {}),
    subjectOf: { "@type": "CollectionPage", url, mainEntity: titleList(items, false) },
  };
}
