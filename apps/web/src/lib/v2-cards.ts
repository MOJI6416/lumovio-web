// Types only: a value from @lumovio/contracts brings its zod schemas into every page's first load (bundle budget).
import type { PersonRefV2, PersonSummary, TitleCardV2, TitleSummary } from "@lumovio/contracts";
import { slugify } from "./slug";

/**
 * A title of the code routes as the site's cards take it: TMDB's id where it has one (the card's id then is the older
 * one), otherwise its own code is its id and its address — TMDB's id 0.
 */
export function summaryOfV2(c: TitleCardV2): TitleSummary {
  const tmdb = c.externalIds.tmdb;
  return {
    id: tmdb ? `${c.kind}:${tmdb}` : c.id,
    kind: c.kind,
    tmdbId: tmdb ?? 0,
    code: c.id,
    title: c.title,
    originalTitle: c.originalTitle,
    year: c.year,
    releaseDate: c.releaseDate,
    posterPath: c.posterPath,
    backdropPath: c.backdropPath,
    overview: c.overview,
    tmdbRating: c.scores.tmdb?.value ?? null,
    tmdbVotes: c.scores.tmdb?.votes ?? null,
    genreIds: [],
    originalLanguage: c.originalLanguage,
    isAnime: c.isAnime,
    imdbRating: c.scores.imdb?.value ?? null,
  };
}

/** A person of the code routes as the site's cards take them: their address is their code. */
export const personOfV2 = (p: PersonRefV2): PersonSummary => ({ id: p.externalIds.tmdb ?? 0, name: p.name, profilePath: p.profilePath, knownFor: p.knownFor, code: p.id });

/** A title's address by its code, with its name in a language (as titleHref writes one). */
export function codeTitleHref(code: string, name: string | null | undefined): string {
  const slug = name ? slugify(name) : "";
  return `/title/${code}${slug ? `-${slug}` : ""}`;
}

/** Where a title or a person is on another site, by the ids the code routes give. */
export function elsewhere(ids: TitleCardV2["externalIds"], kind: "title" | "person", tv: boolean): { brand: "imdb" | "wikidata" | "tvmaze" | "kinopoisk" | "myanimelist" | "anilist" | "letterboxd"; url: string }[] {
  const out: ReturnType<typeof elsewhere> = [];
  if (ids.imdb) out.push({ brand: "imdb", url: `https://www.imdb.com/${kind === "person" ? "name" : "title"}/${ids.imdb}/` });
  if (kind === "title") {
    if (ids.kinopoisk) out.push({ brand: "kinopoisk", url: `https://www.kinopoisk.ru/${tv ? "series" : "film"}/${ids.kinopoisk}/` });
    if (ids.letterboxd) out.push({ brand: "letterboxd", url: `https://letterboxd.com/film/${ids.letterboxd}/` });
    if (ids.mal) out.push({ brand: "myanimelist", url: `https://myanimelist.net/anime/${ids.mal}` });
    if (ids.anilist) out.push({ brand: "anilist", url: `https://anilist.co/anime/${ids.anilist}` });
    if (ids.tvmaze) out.push({ brand: "tvmaze", url: `https://www.tvmaze.com/shows/${ids.tvmaze}` });
  }
  if (ids.wikidata) out.push({ brand: "wikidata", url: `https://www.wikidata.org/wiki/${ids.wikidata}` });
  return out;
}
