// Types only: a value from @lumovio/contracts brings its zod schemas into every page's first load (bundle budget).
import type { IndexSort, MediaKind, Mood } from "@lumovio/contracts";

export const SORTS = ["popularity", "release_desc", "release_asc", "title", "imdb", "imdb_votes", "kinopoisk", "lumovio", "rt", "metacritic", "revenue", "awards"] as const;

/**
 * Sorts on Lumovio's own catalog index, offered only where `GET /api/catalog/sorts` says so, and the score each one is
 * (null: the box office and the awards, which say their coverage in their own words; Kinopoisk's name is translated).
 */
export const INDEX_SORTS: Record<IndexSort, string | null> = {
  imdb: "IMDb",
  imdb_votes: "IMDb",
  kinopoisk: null,
  lumovio: "Lumovio",
  rt: "Rotten Tomatoes",
  metacritic: "Metacritic",
  revenue: null,
  awards: null,
};
export const isIndexSort = (s: string): s is IndexSort => s in INDEX_SORTS;

/** A mood's name (a chip, a smart list's condition): its shelf's heading, rows.*. */
export const MOOD_NAME: Record<Mood, "moodFeelGood" | "moodMindBending" | "moodEdgeOfSeat"> = {
  feel_good: "moodFeelGood",
  mind_bending: "moodMindBending",
  edge_of_seat: "moodEdgeOfSeat",
};

export interface BrowseState {
  sort: (typeof SORTS)[number];
  /** The catalog's own genre keys ("horror", "science_fiction"; "tv_movie" — the TV film format). */
  genres: string[];
  yearFrom: string;
  yearTo: string;
  ratingMin: string;
  language: string;
  anime: boolean;
  /** Excluded genres (own keys). */
  without: string[];
  /** Own theme keys ("time_travel"), all of them. */
  tags: string[];
  /** A country of production (ISO 3166-1, upper case). */
  country: string;
  /** Films: maximum runtime in minutes. */
  runtimeMax: string;
  /** Series: "scripted" (no news, talk, reality) or "mini". */
  type: string;
  /** Series: "ended" or "returning". */
  status: string;
  /** Series: at most this many episodes, all already out. */
  episodesMax: string;
  votesMin: string;
  votesMax: string;
  /** Films: leave out TV specials (TMDB keyword "tv special"), so every pick stands on its own. */
  noSpecials: boolean;
  /** At most this many IMDb votes ("Underrated"; Lumovio's catalog index only). */
  imdbVotesMax: string;
  /** "critics_higher": the Lumovio Score's critics 80+, audiences 20+ points lower (catalog index only). */
  opinions: "" | "critics_higher";
  /** Films: a mood shelf's conditions (MOODS). */
  mood: "" | Mood;
}

/** TMDB keyword "tv special" (also excluded by the API's under-the-radar shelf). */
const TV_SPECIAL_KEYWORD = 264598;

/**
 * TMDB's genre ids older addresses, saved lists and links carry, as the own genre each stands for (a series' combined
 * «Action & Adventure» as action, «Sci-Fi & Fantasy» as science fiction, «War & Politics» as war).
 */
const TMDB_GENRE_KEYS: Record<string, string> = {
  28: "action",
  12: "adventure",
  16: "animation",
  35: "comedy",
  80: "crime",
  99: "documentary",
  18: "drama",
  10751: "family",
  14: "fantasy",
  36: "history",
  27: "horror",
  10402: "music",
  9648: "mystery",
  10749: "romance",
  878: "science_fiction",
  10770: "tv_movie",
  53: "thriller",
  10752: "war",
  37: "western",
  10759: "action",
  10762: "kids",
  10763: "news",
  10764: "reality",
  10765: "science_fiction",
  10766: "soap",
  10767: "talk",
  10768: "war",
};
/** An own genre key from an address's value: a key as it is, a TMDB id as the genre it stands for. */
export const genreKeyOf = (v: string): string | null => (/^[0-9]+$/.test(v) ? (TMDB_GENRE_KEYS[v] ?? null) : /^[a-z_]{2,30}$/.test(v) ? v : null);
const keys = (v: string | null | undefined, of: (x: string) => string | null) => [
  ...new Set(
    (v ?? "")
      .split(",")
      .map((x) => of(x.trim()))
      .filter((x): x is string => Boolean(x)),
  ),
];
const tagKey = (v: string) => (/^[a-z0-9_]{2,40}$/.test(v) ? v : null);
const num = (v: string | null | undefined) => (v && /^\d+$/.test(v) ? v : "");

/** Filters from the URL; shared by the server page (first page SSR) and the client grid. */
export function browseState(get: (k: string) => string | null | undefined, anime: boolean): BrowseState {
  const sort = get("sort");
  // A range written backwards ("from 2020 to 2010", an old link) means the same years, not an empty grid.
  const [yearFrom, yearTo] = [num(get("yearFrom")), num(get("yearTo"))].sort((a, b) => (a && b ? Number(a) - Number(b) : 0));
  return {
    // TMDB's rating and votes are no longer sorts: an older link's `sort=rating` or `sort=votes` opens IMDb's order.
    sort: sort === "rating" ? "imdb" : sort === "votes" ? "imdb_votes" : SORTS.includes(sort as BrowseState["sort"]) ? (sort as BrowseState["sort"]) : "popularity",
    genres: keys(get("genres"), genreKeyOf),
    yearFrom: yearFrom ?? "",
    yearTo: yearTo ?? "",
    ratingMin: get("ratingMin") ?? "",
    language: get("language") ?? "",
    anime: anime || get("anime") === "1",
    without: keys(get("without"), genreKeyOf),
    tags: keys(get("tags"), tagKey),
    country: /^[A-Za-z]{2}$/.test(get("country") ?? "") ? (get("country") as string).toUpperCase() : "",
    runtimeMax: num(get("runtimeMax")),
    type: ["scripted", "mini"].includes(get("type") ?? "") ? (get("type") as string) : "",
    status: ["ended", "returning"].includes(get("status") ?? "") ? (get("status") as string) : "",
    episodesMax: num(get("episodesMax")),
    votesMin: num(get("votesMin")),
    votesMax: num(get("votesMax")),
    noSpecials: get("nospecials") === "1",
    imdbVotesMax: num(get("imdbVotesMax")),
    opinions: get("opinions") === "critics_higher" ? "critics_higher" : "",
    mood: Object.hasOwn(MOOD_NAME, get("mood") ?? "") ? (get("mood") as Mood) : "",
  };
}

/** The exact /api/catalog/discover query for a state — also the React Query key, so SSR data is reused. */
export function discoverQuery(kind: MediaKind, s: BrowseState): string {
  const sp = new URLSearchParams({ kind, sort: s.sort });
  if (s.genres.length) sp.set("genres", s.genres.join(","));
  if (s.yearFrom) sp.set("yearFrom", s.yearFrom);
  if (s.yearTo) sp.set("yearTo", s.yearTo);
  if (s.ratingMin) sp.set("ratingMin", s.ratingMin);
  if (s.language) sp.set("language", s.language);
  if (s.country) sp.set("country", s.country);
  if (s.tags.length) sp.set("keywords", s.tags.join(","));
  if (s.anime) sp.set("anime", "true");
  if (s.without.length) sp.set("withoutGenres", s.without.join(","));
  if (s.votesMin) sp.set("votesMin", s.votesMin);
  if (s.votesMax) sp.set("votesMax", s.votesMax);
  if (kind === "movie" && s.runtimeMax) sp.set("runtimeMax", s.runtimeMax);
  if (kind === "movie" && s.noSpecials) sp.set("withoutKeywords", String(TV_SPECIAL_KEYWORD));
  if (kind === "tv" && s.type) sp.set("tvType", s.type);
  if (kind === "tv" && s.status) sp.set("tvStatus", s.status);
  if (kind === "tv" && s.episodesMax) sp.set("episodesMax", s.episodesMax);
  if (s.imdbVotesMax) sp.set("imdbVotesMax", s.imdbVotesMax);
  if (s.opinions) sp.set("opinions", s.opinions);
  if (kind === "movie" && s.mood) sp.set("mood", s.mood);
  return sp.toString();
}

/** The filters of a state without its sort: what `GET /api/catalog/sorts` is asked about. */
export function filtersQuery(kind: MediaKind, s: BrowseState): string {
  const sp = new URLSearchParams(discoverQuery(kind, s));
  sp.delete("sort");
  return sp.toString();
}

export { wantsGrid } from "./grid-params";

/**
 * An older genre link — one genre and nothing else, a genre shelf's «All» (`shelf=`) at most, no `view` — the way
 * titles, menus, search tiles and shelves linked a genre before it had a page of its own: its own key; null otherwise.
 */
export function genreLinkOf(params: Iterable<[string, string]>): string | null {
  let genre: string | null = null;
  for (const [k, v] of params) {
    if (k === "shelf" || k === "anime") continue;
    if (k !== "genres") return null;
    const one = keys(v, genreKeyOf);
    if (one.length !== 1 || v.includes(",") || v.includes("|")) return null;
    genre = one[0]!;
  }
  return genre === "tv_movie" ? null : genre;
}
