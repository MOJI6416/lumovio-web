import type { AwardGroup, BasedOnWork, CompanyPage, PersonDetails, PersonSummary, TitleDetails, TitleV2 } from "@lumovio/contracts";
import { tmdbImage } from "@/lib/images";
import { regionName } from "@/lib/format";
import { localizedPath, SITE_URL } from "@/lib/seo";
import { collectionHref, companyHref } from "@/lib/hub-href";
import { personHref, titleHref } from "@/lib/slug";

/*
 * schema.org markup of the title and person pages (JSON-LD): each names itself by its canonical address (`@id`,
 * `url`) and the same entity on IMDb, Wikidata and TMDB (`sameAs`); people in a title's credits link their own page.
 */

/** An address of the site, absolute and percent-encoded (a slug may be Cyrillic). */
const absolute = (path: string) => `${SITE_URL}${encodeURI(path)}`;

/** Links to other pages of the site are in the page's own language (`lang`), as its own address is. */
const personRef = (p: PersonSummary, lang: string) => ({ "@type": "Person", name: p.name, ...(p.code ? { url: absolute(localizedPath(lang, personHref(p))) } : {}) });
const countries = (codes: string[], lang: string) => (codes.length > 0 ? { countryOfOrigin: codes.map((c) => ({ "@type": "Country", name: regionName(c, lang) ?? c })) } : {});

/** The awards won, as schema.org's `award` text: «Academy Awards — Best Sound (2011)», the first 20. */
const awardsWon = (awards: AwardGroup[] | undefined) => {
  const won = (awards ?? []).flatMap((g) => g.entries.filter((e) => e.won).map((e) => `${g.name}${e.category ? ` — ${e.category}` : ""} (${e.year})`)).slice(0, 20);
  return won.length > 0 ? { award: won } : {};
};

/** A series' seasons (specials aside): their number, name, episodes and first date — they have no pages of their own. */
const seasonsOf = (seasons: { seasonNumber: number; name: string; episodeCount: number; airDate: string | null }[]) => {
  const own = seasons.filter((s) => s.seasonNumber > 0);
  return own.length > 0
    ? {
        containsSeason: own.map((s) => ({
          "@type": "TVSeason",
          seasonNumber: s.seasonNumber,
          name: s.name,
          ...(s.episodeCount > 0 ? { numberOfEpisodes: s.episodeCount } : {}),
          ...(s.airDate ? { startDate: s.airDate } : {}),
        })),
      }
    : {};
};

/** What schema.org calls each kind of work a title is based on; a manga, a comic, a play or another is a CreativeWork. */
const WORK_TYPE: Partial<Record<BasedOnWork["kind"], string>> = { book: "Book", game: "VideoGame", film: "Movie", series: "TVSeries" };

/** What a title is based on: the work, its year, its authors by their pages; the catalog's film or series by its page. */
const basedOnOf = (works: BasedOnWork[] | undefined, lang: string) => {
  const list = (works ?? []).slice(0, 6).map((w) => ({
    "@type": WORK_TYPE[w.kind] ?? "CreativeWork",
    ...(w.title
      ? { name: w.title.name, url: absolute(localizedPath(lang, titleHref({ code: w.title.code, kind: w.title.kind, tmdbId: 0 }, w.title.name))) }
      : w.name
        ? { name: w.name }
        : {}),
    ...(w.year ? { datePublished: String(w.year) } : {}),
    ...(w.authors.length > 0 ? { author: w.authors.map((a) => personRef({ id: 0, name: a.name, profilePath: null, knownFor: null, ...(a.code ? { code: a.code } : {}) }, lang)) } : {}),
  }));
  return list.length > 0 ? { isBasedOn: list } : {};
};

/** A length in minutes as ISO 8601 (`PT136M`). */
const duration = (minutes: number | null | undefined) => (minutes && minutes > 0 ? { duration: `PT${minutes}M` } : {});

/** `path`: the page's canonical address in its language `lang`. */
export function titleJsonLd(d: TitleDetails, path: string, lang: string) {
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
    director: d.crew.filter((c) => c.job === "Director").map((p) => personRef(p, lang)),
    ...(d.kind === "tv" && d.creators.length > 0 ? { creator: d.creators.map((p) => personRef(p, lang)) } : {}),
    actor: d.cast.slice(0, 8).map((p) => personRef(p, lang)),
    // The film series it is a part of, the studios that made it, the countries it comes from — by their own pages.
    ...(d.collection?.code ? { isPartOf: { "@type": "CreativeWorkSeries", name: d.collection.name, url: absolute(localizedPath(lang, collectionHref({ code: d.collection.code, name: d.collection.name }))) } } : {}),
    ...(d.traits && d.traits.companies.some((c) => c.role === "production")
      ? {
          productionCompany: d.traits.companies
            .filter((c) => c.role === "production")
            .slice(0, 5)
            .map((c) => ({ "@type": "Organization", name: c.name, ...(c.page ? { url: absolute(localizedPath(lang, companyHref(c))) } : {}) })),
        }
      : {}),
    ...countries(d.countries, lang),
    ...(d.kind === "movie" ? duration(d.runtime) : {}),
    ...(d.kind === "tv"
      ? { ...(d.numberOfSeasons ? { numberOfSeasons: d.numberOfSeasons } : {}), ...(d.numberOfEpisodes ? { numberOfEpisodes: d.numberOfEpisodes } : {}), ...seasonsOf(d.seasons) }
      : {}),
    ...basedOnOf(d.basedOn, lang),
    ...awardsWon(d.awards),
    sameAs,
  };
}

/**
 * A title the catalog knows from its own sources only (no TMDB's key): what its page shows, by its code's address; the
 * same title on IMDb and Wikidata.
 */
export function ownTitleJsonLd(t: TitleV2, path: string, lang: string) {
  const url = absolute(path);
  const person = (p: { id: string; name: string }) => personRef({ id: 0, code: p.id, name: p.name, profilePath: null, knownFor: null }, lang);
  const sameAs = [
    t.externalIds.imdb ? `https://www.imdb.com/title/${t.externalIds.imdb}/` : null,
    t.externalIds.wikidata ? `https://www.wikidata.org/wiki/${t.externalIds.wikidata}` : null,
  ].filter((x): x is string => x !== null);
  return {
    "@context": "https://schema.org",
    "@type": t.kind === "movie" ? "Movie" : "TVSeries",
    "@id": url,
    url,
    name: t.title,
    alternateName: t.originalTitle && t.originalTitle !== t.title ? t.originalTitle : undefined,
    datePublished: t.releaseDate ?? (t.year ? String(t.year) : undefined),
    description: t.overview ?? undefined,
    image: tmdbImage(t.posterPath, "w500") ?? undefined,
    genre: t.genreNames.map((g) => g.name),
    director: t.crew.filter((c) => c.job === "Director").map(person),
    ...(t.kind === "tv" && t.creators.length > 0 ? { creator: t.creators.map(person) } : {}),
    actor: t.cast.slice(0, 8).map(person),
    ...countries(t.countries, lang),
    ...(t.kind === "movie" ? duration(t.runtime) : seasonsOf(t.seasons)),
    ...(sameAs.length > 0 ? { sameAs } : {}),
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

/**
 * A studio's or a network's page: the organization — its name in the page's language and its others, its logo, its
 * country, the company it is a part of (by its page, where it has one), the same company on Wikidata and TMDB — and
 * what it made as a list.
 */
export function companyJsonLd(c: CompanyPage, logo: string | null, path: string, parentPath: string | null, items: { name: string; path: string }[]) {
  const url = absolute(path);
  const ids = c.externalIds ?? {};
  const sameAs = [
    ids.wikidata ? `https://www.wikidata.org/wiki/${ids.wikidata}` : null,
    ids.tmdbCompany ? `https://www.themoviedb.org/company/${ids.tmdbCompany}` : null,
    ids.tmdbNetwork ? `https://www.themoviedb.org/network/${ids.tmdbNetwork}` : null,
  ].filter((x): x is string => x !== null);
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": url,
    url,
    name: c.localName ?? c.name,
    ...(c.otherNames?.length ? { alternateName: c.otherNames } : {}),
    ...(logo ? { logo } : {}),
    ...(c.country ? { address: { "@type": "PostalAddress", addressCountry: c.country } } : {}),
    ...(c.parent ? { parentOrganization: { "@type": "Organization", name: c.parent.name, ...(parentPath ? { url: absolute(parentPath) } : {}) } } : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
    subjectOf: { "@type": "CollectionPage", url, mainEntity: titleList(items, false) },
  };
}
