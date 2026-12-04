import { z } from "zod";

/** Lumovio treats "anime" as a facet of movie/tv titles, not a separate TMDB type. */
export const MediaKind = z.enum(["movie", "tv"]);
export type MediaKind = z.infer<typeof MediaKind>;

/** A title's public code: 8 symbols of Crockford's base32 in lower case (no i, l, o, u), the first one a letter. */
export const TITLE_CODE = /^[a-hjkmnp-tv-z][0-9a-hjkmnp-tv-z]{7}$/;

/**
 * Stable public identifier of a catalog title: its code (`ewzsjd5z`), or the older key of TMDB's kind and id
 * (`movie:550`, `tv:1399`), which stays accepted for good.
 */
export const TitleId = z.string().regex(/^(?:(?:movie|tv):\d+|[a-hjkmnp-tv-z][0-9a-hjkmnp-tv-z]{7})$/);
export type TitleId = z.infer<typeof TitleId>;

export function titleId(kind: MediaKind, tmdbId: number): TitleId {
  return `${kind}:${tmdbId}`;
}

export function parseTitleId(id: string): { kind: MediaKind; tmdbId: number } | null {
  const m = /^(movie|tv):(\d+)$/.exec(id);
  if (!m) return null;
  return { kind: m[1] as MediaKind, tmdbId: Number(m[2]) };
}

/** Optional episode coordinates; absent for movies and whole shows. */
export const EpisodeRef = z.object({
  season: z.number().int().min(0),
  episode: z.number().int().min(0),
});
export type EpisodeRef = z.infer<typeof EpisodeRef>;

export interface Genre {
  /** TMDB's genre id of the kind (0 for a genre TMDB doesn't have): older addresses and saved lists still name them. */
  id: number;
  name: string;
  /** The catalog's own key ("horror", "science_fiction"): addresses, filters and the genre's page. */
  key?: string;
}

export interface TitleSummary {
  id: TitleId;
  kind: MediaKind;
  tmdbId: number;
  /** Lumovio's own code of the title (`/api/v2/title/:code`), where the catalog has it. */
  code?: string;
  title: string;
  originalTitle: string | null;
  year: number | null;
  releaseDate: string | null;
  posterPath: string | null;
  backdropPath: string | null;
  overview: string | null;
  /** TMDB community score 0–10 with vote count, shown with attribution. */
  tmdbRating: number | null;
  tmdbVotes: number | null;
  genreIds: number[];
  originalLanguage: string | null;
  isAnime: boolean;
  /** IMDb weighted average 0–10 when a third-party snapshot is known (attached by the API). */
  imdbRating?: number | null;
  /** Lumovio Score for cards, only at medium or high confidence (attached by the API while the feature is on). */
  lumovioScore?: CardScore | null;
  /**
   * The score a catalog grid is sorted by (catalog index sorts): the card shows it in place of its usual one — IMDb's
   * rating 0–10, Kinopoisk's 0–10, Rotten Tomatoes' Tomatometer or Metacritic's Metascore 0–100.
   */
  sortScore?: { source: "imdb" | "kinopoisk" | "rotten_tomatoes" | "metacritic"; value: number } | null;
  /** Minutes, attached where a length limit chose the title (e.g. "For one evening"). */
  runtime?: number | null;
  /** Cinema release in the profile's region ("In theaters", "Coming soon") or a first digital release ("New in digital"). */
  release?: TitleRelease | null;
  /** The series fact a series or anime shelf chose the title by, shown on the card. */
  seriesFact?: SeriesFact;
  /** A copy is on the active profile's own servers, per the library index (set only when true). */
  onServer?: boolean;
  /** When a title from the profile's own lists first appeared on its servers. */
  serverEvent?: ServerEvent;
}

/** A copy arriving on the profile's servers: the indexing date (YYYY-MM-DD, UTC), not the premiere. */
export interface ServerEvent {
  kind: "added";
  date: string;
}

/**
 * A release date: theatrical in one region (`rerelease` when the film already opened there before),
 * or digital — the first digital release anywhere, `region` being the country it came out in first.
 */
export interface TitleRelease {
  date: string;
  region: string;
  rerelease: boolean;
  type: "theatrical" | "digital";
}

/**
 * Why a series is on its shelf. season: a season 2+ that premiered recently, `aired` episodes out so
 * far, `complete` once its finale has aired. premiere: a new series' first air date. airing: the next
 * announced episode's date and the last aired one's. length: the whole series as TMDB lists it.
 */
export type SeriesFact =
  | { kind: "season"; season: number; premiere: string; aired: number; complete: boolean }
  | { kind: "premiere"; date: string }
  /** `episode`: the dated one (the next when announced) where its number is the releases' (catalog/curation `releaseNumbered`). */
  | { kind: "airing"; next: string | null; last: string | null; episode?: { season: number; episode: number } }
  | { kind: "length"; seasons: number; episodes: number; episodeRuntime: number | null };

/**
 * What of a title is still to come, as its page says it. release / premiere: a film or a series not out yet — `date`
 * null while none is announced (TMDB lists it as planned or in production). season: an out series' next season, from
 * its first episode's date. episode: the next episode of a series on air. Numbers are the releases' (`nextEpisode`).
 */
export type TitleUpcoming =
  | { kind: "release"; date: string | null }
  | { kind: "premiere"; date: string | null; at?: string | null }
  | { kind: "season"; season: number; date: string; at?: string | null }
  | { kind: "episode"; season: number; episode: number; date: string; at?: string | null };

export interface PersonSummary {
  id: number;
  name: string;
  profilePath: string | null;
  knownFor: string | null;
  /** Lumovio's own code of the person (`/api/v2/person/:code`), where the catalog has it. */
  code?: string;
}

export interface CastMember extends PersonSummary {
  character: string | null;
  order: number;
}

export interface CrewMember extends PersonSummary {
  job: string;
  department: string;
}

export interface Video {
  key: string;
  site: "YouTube" | "Vimeo";
  name: string;
  type: string;
  official: boolean;
  language: string | null;
}

export interface SeasonSummary {
  seasonNumber: number;
  name: string;
  episodeCount: number;
  airDate: string | null;
  posterPath: string | null;
  overview: string | null;
}

export interface EpisodeSummary {
  id: number;
  seasonNumber: number;
  episodeNumber: number;
  name: string;
  overview: string | null;
  airDate: string | null;
  /** The moment it airs (UTC, ISO) where a source knows its time; `airDate` is the day in its own country. */
  airAt?: string | null;
  runtime: number | null;
  stillPath: string | null;
  tmdbRating: number | null;
}

/**
 * How a studio's or a network's logo is drawn, as the catalog measured it, so the site can show it in one colour: one
 * colour on a clear ground (`mono`, its shape is the mark), its dark parts the mark (`on-light`, made for a light
 * ground), or its light parts (`on-dark`). Absent or null: not known — the name is shown in words.
 */
export type LogoTone = "mono" | "on-light" | "on-dark";

export interface WatchProvider {
  id: number;
  name: string;
  logoPath: string | null;
  kind: "flatrate" | "free" | "ads" | "rent" | "buy";
  /** The offer's own page at the service (Apple's store page of a film), when a source gave one. */
  url?: string;
}

export interface ExternalIds {
  imdb: string | null;
  tvdb: number | null;
  wikidata: string | null;
}

/**
 * One change of a title, as its page lists them: its name or poster in the page's language, its release or premiere
 * date, its status (TMDB's words), a new season (`new` — its first date) or a season's premiere moved. Dates are
 * YYYY-MM-DD; a poster is its image address.
 */
export interface TitleChange {
  what: "name" | "first_date" | "status" | "season" | "season_date" | "poster";
  season: number | null;
  old: string | null;
  new: string | null;
  at: string;
}

/** A film's budget or box office: the amount in its own currency, the year it was given for, and where it comes from. */
export interface MoneyFact {
  amount: number;
  /** ISO 4217 (USD, EUR, RUB…). */
  currency: string;
  year: number | null;
  /** tmdb, wikidata, kinopoisk. */
  source: string;
  /** The figure's page at its source. */
  url: string | null;
}

/** An award's mark: Lumovio's own copy (WebP, at most 256 px a side, transparency kept) of its logo or its statuette. */
export interface AwardPicture {
  url: string;
  width: number;
  height: number;
  kind: "logo" | "statuette";
  /** How it is drawn in one colour, as a studio's logo (a statuette on a clear ground: its outline, `mono`). */
  tone: LogoTone;
}

/** A title's or a person's nominations for one award (the Academy Awards): how many won, the lines the wins first. */
export interface AwardGroup {
  /** The award's own code. */
  code: string;
  name: string;
  /** Its mark beside its name: its logo, else its statuette, where one reads in one colour; none — none. */
  picture?: AwardPicture | null;
  wins: number;
  nominations: number;
  entries: {
    /** The category (Best Picture); null — the award has none of its own (Palme d'Or). */
    category: string | null;
    /** The ceremony's year. */
    year: number;
    won: boolean;
    /** A title's line: the people nominated with it, for it. */
    people?: { code: string; name: string }[];
    /** A person's line: the work it was for, where the catalog has it. */
    title?: { code: string; name: string; kind: MediaKind } | null;
  }[];
}

/**
 * A work a title is based on: a book, a manga, a comic, a game, a play, another film or series (`title`: the
 * catalog's, with its page), another kind (`other`); or, where the title names only whose work it is after, that
 * author's work (`author`: no name, the authors say it).
 */
export interface BasedOnWork {
  kind: "book" | "manga" | "comic" | "game" | "play" | "film" | "series" | "other" | "author";
  name: string | null;
  year: number | null;
  /** Its authors in order; `code` — the person's page, where the catalog has them. */
  authors: { name: string; code: string | null }[];
  title?: { code: string; kind: MediaKind; name: string } | null;
}

export interface TitleDetails extends TitleSummary {
  tagline: string | null;
  runtime: number | null;
  status: string | null;
  genres: Genre[];
  countries: string[];
  spokenLanguages: string[];
  certification: string | null;
  /** What changed of the title lately, the newest first (absent when nothing has). */
  changes?: TitleChange[];
  /** The country whose label `certification` is, when it isn't the requested region's (none rated it there). */
  certificationCountry?: string | null;
  homepage: string | null;
  /** The title's name in each finished language as TMDB gives it there (translation, else original): the languages' addresses. */
  localTitles?: Partial<Record<"en" | "uk" | "ru" | "es" | "de" | "fr" | "pt-BR" | "it" | "pl" | "tr", string>>;
  externalIds: ExternalIds;
  cast: CastMember[];
  crew: CrewMember[];
  creators: PersonSummary[];
  videos: Video[];
  /** Recommendations first, then similar titles; only candidates of the same form with shared genres (`pickRelated`). */
  related: TitleSummary[];
  /** Recommendations of another form (live action for an anime, anime for a film…) with shared genres. */
  relatedOther: TitleSummary[];
  /** The film series the title is a part of: all its parts (this one too) and its own picture, when it has one. */
  collection: { id: number; name: string; parts: TitleSummary[]; code?: string; backdropPath?: string | null } | null;
  /** The franchise or universe the title belongs to (the largest, where it is in two), with its place in it. */
  franchise?: TitleFranchise | null;
  seasons: SeasonSummary[];
  nextEpisode: EpisodeSummary | null;
  lastEpisode: EpisodeSummary | null;
  /** What is still to come: a release date, a premiere, the next season or episode (`TitleUpcoming`). */
  upcoming?: TitleUpcoming | null;
  numberOfSeasons: number | null;
  numberOfEpisodes: number | null;
  /**
   * A series whose seasons and episodes are numbered as releases count them, in one of TMDB's episode groups rather than
   * TMDB's own seasons (modules/numbering): the group's name and how many seasons each way. Absent or null otherwise.
   */
  numbering?: { group: string; seasons: number; tmdbSeasons: number | null } | null;
  networks: { id: number; name: string; logoPath: string | null; logoTone?: LogoTone | null }[];
  keywords: string[];
  /**
   * Legal streaming offers for the requested region: TMDB's (JustWatch's data) and Apple's store (iTunes); `sources` —
   * which of them gave these (their credit line).
   */
  watchProviders: { region: string; link: string | null; sources?: string[]; providers: WatchProvider[] } | null;
  /** Title treatment artwork (transparent logo), in the UI language when available. */
  logo: TitleLogoArt | null;
  /** A textless Fanart.tv background, only when TMDB has no backdrop for the title. */
  altBackdrop: ArtImage | null;
  /** The catalog is loading the title's details now: the page shows what there is, and has more when asked again. */
  pending?: boolean;
  /** The overview's and the tagline's source, when its terms ask the page to name it beside the text. */
  overviewCredit?: TextCredit | null;
  taglineCredit?: TextCredit | null;
  /** TheTVDB's data is among the title's (names, overviews, episodes' dates and order): «Metadata provided by TheTVDB». */
  tvdb?: boolean;
  /** The title's traits with the catalog's own keys, and whether each has a page worth linking (`hub`, `page`). */
  traits?: TitleTraits;
  /** Titles linked to it — a sequel, a prequel, a spin-off, a side story, another version — and how (`relation`). */
  relations?: (TitleSummary & { relation: string })[];
  /** The film's budget and its box office worldwide (absent where no source gives them). */
  money?: { budget?: MoneyFact; revenue?: MoneyFact };
  /** Film and television awards, the most won first (absent where it has none). */
  awards?: AwardGroup[];
  /** What it is based on (absent where no source says). */
  basedOn?: BasedOnWork[];
}

/** The catalog's section a title belongs to: its trait pages are that section's. */
export type HubSection = "movie" | "tv" | "anime";
/** A trait a section page narrows by. */
export type HubFacet = "genre" | "tag" | "mood" | "country" | "decade" | "year";

export interface TitleTraits {
  section: HubSection;
  genres: { key: string; name: string; hub: boolean }[];
  /** Own tags (format, source, theme, tone, occasion), at most eight. */
  tags: { key: string; name: string; hub: boolean }[];
  /** Countries of production (ISO 3166-1, upper case). */
  countries: { code: string; hub: boolean }[];
  /** Studios (`production`) and networks, with whether the company has a page. */
  companies: { code: string; name: string; role: "production" | "network"; logoPath: string | null; logoTone?: LogoTone | null; page: boolean }[];
}

/**
 * A section page narrowed by one trait. `name` is the trait's name in the page's language (null for a mood, a decade
 * and a year: the site words them); `n` — the notable titles it holds (not for adults, with a poster, 1,000 IMDb votes
 * or 100 TMDB votes); `index` — whether the page is worth a search engine's index.
 */
export interface HubLink {
  section: HubSection;
  facet: HubFacet;
  value: string;
  name: string | null;
  n: number;
  /** A backdrop for the trait's tile (genres). */
  backdropPath?: string | null;
  /** A theme's kind, for the themes' menu groups: format, source, theme, tone, audience, occasion. */
  group?: string;
}

export interface HubInfo extends HubLink {
  index: boolean;
  /** The grid's kind (anime: series; its films have a shelf of their own). */
  kind: MediaKind;
  /** The neighbouring pages for the heading's menu: a genre's themes, a decade's years, a theme's or a country's genres. */
  menu: HubLink[];
}

export interface HubPage extends CatalogPage {
  hub: HubInfo;
}

/** A studio or a network among a section's best known: its tile in the section's «Studios» or «Networks» row. */
export interface HubCompany {
  code: string;
  /** Its name as the catalog has it (its page's address is made of it). */
  name: string;
  /** Its name in the page's language where it differs («Мосфильм»). */
  localName: string | null;
  logoPath: string | null;
  logoTone: LogoTone | null;
  /** A backdrop of one of its best-known titles in the section. */
  backdropPath: string | null;
  /** Its notable titles in the section. */
  n: number;
}

/** A section's trait pages worth linking, by trait, most titles first. */
export interface HubList {
  genres: HubLink[];
  tags: HubLink[];
  moods: HubLink[];
  countries: HubLink[];
  decades: HubLink[];
  years: HubLink[];
  /** Its best-known studios (a section of films or anime) or networks (of series), most notable titles first. */
  companies?: HubCompany[];
}

/** A film series (a collection of parts), its parts in the order they came out. */
/** What a collection is: a film series (TMDB's), or Lumovio's own franchise or universe of films and series. */
export type CollectionKind = "series" | "franchise" | "universe";

/** A title's franchise on its page: the franchise, how much it holds, this title's places, the parts around it. */
export interface TitleFranchise {
  code: string;
  kind: Exclude<CollectionKind, "series">;
  name: string;
  backdropPath: string | null;
  films: number;
  series: number;
  years: { from: number | null; to: number | null };
  /** All its parts, this one too (a kids profile's page counts them all as well). */
  count: number;
  /** This title's place by release and in the story's order (null: the franchise has no order of its own for it). */
  release: number;
  story: number | null;
  /** The order `parts` go in: the story's where it differs from the release's. */
  order: "story" | "release";
  /** Up to seven parts around this one in that order, this one too, with their place in it. */
  parts: (TitleSummary & { place: number })[];
}

export interface FilmSeriesPage {
  code: string;
  /** A film series, or a franchise or universe of films and series (absent: a film series). */
  kind?: CollectionKind;
  name: string;
  overview: string | null;
  overviewCredit?: TextCredit | null;
  posterPath: string | null;
  backdropPath: string | null;
  /**
   * Parts in release order; `part` — its place among them (1, 2, …); `story` — its place in the story's order where the
   * collection has one, `line` — the story's line where there are several (a reboot, another continuity).
   */
  parts: (TitleSummary & { part: number; story?: number | null; line?: number | null })[];
  /** The story's order differs from the release's: the page offers both. */
  hasStory?: boolean;
  /** Films and series among the parts. */
  counts?: { films: number; series: number };
  years: { from: number | null; to: number | null };
  /** Worth an index in this language (two parts with posters, a name in the language). */
  index: boolean;
  /** The languages the series has a name in (its page's alternates). */
  languages: string[];
  /** Its name in each of those languages (each language's address). */
  names: Record<string, string>;
}

/** A title on an award's page: how it did at the ceremony. */
export type AwardTitle = TitleSummary & {
  award: {
    wins: number;
    nominations: number;
    /** The category of its one win (before the ceremony, of its one nomination); null for several. */
    category: string | null;
  };
};

/** A film or television award (the Academy Awards) by its ceremonies. */
export interface AwardPage {
  code: string;
  name: string;
  /** Its logo, else its statuette, where one reads in one colour; none — no picture. */
  picture?: AwardPicture | null;
  /** The section most of its nominated titles are in (the page's way back). */
  section: "movie" | "tv";
  /** Its ceremonies, the latest first, with how many nominations the catalog has of each. */
  ceremonies: { year: number; nominations: number }[];
  /** The latest ceremony: its winners, or its nominees while it is still to come (`decided` false). */
  latest: { year: number; decided: boolean; titles: AwardTitle[] } | null;
  /** Worth an index in this language (nominations in three years, a name in the language). */
  index: boolean;
  /** The languages the award has a name in (its pages' alternates). */
  languages: string[];
  /** Its name in each of those languages (each language's address). */
  names: Record<string, string>;
}

/** One ceremony of an award (the Academy Awards 2026): its winners, then the nominees by category. */
export interface AwardCeremonyPage {
  code: string;
  name: string;
  /** The award's mark, as on its page. */
  picture?: AwardPicture | null;
  /** The ceremony's year (not the films'). */
  year: number;
  section: "movie" | "tv";
  /** The titles that won, the most wins first; none while it is still to come. */
  winners: AwardTitle[];
  /** The categories, the main ones first (the most nominations over the years). */
  categories: {
    /** The category's own key (its Wikidata id). */
    key: string;
    /** Null: the award has no categories of its own (the Palme d'Or). */
    name: string | null;
    /** Its nominees are people (an actor, for a film): a line names them first. */
    people: boolean;
    /** The winners first. */
    nominees: { won: boolean; title: { code: string; name: string; kind: MediaKind } | null; people: { code: string; name: string }[] }[];
  }[];
  /** Lines shown (a title with its people for it is one). */
  nominations: number;
  prev: number | null;
  next: number | null;
  /** Worth an index in this language (five nominations, a name in the language). */
  index: boolean;
  languages: string[];
  names: Record<string, string>;
}

/** A studio or a network: what it made or aired. */
export interface CompanyPage {
  code: string;
  /** The name its address carries (the same in every language). */
  name: string;
  /** Its own name in the page's language where it has one (Wikidata's «Мосфильм» beside "Mosfilm"). */
  localName?: string | null;
  /** Its other names in the site's languages, for search engines. */
  otherNames?: string[];
  /** The same company elsewhere: its Wikidata item, its TMDB company and network. */
  externalIds?: { wikidata?: string; tmdbCompany?: number; tmdbNetwork?: number };
  /** The company it is a part of (`name`: its address's); `page` — whether that one has a page worth linking. */
  parent?: { code: string; name: string; page: boolean } | null;
  country: string | null;
  logoPath: string | null;
  logoTone?: LogoTone | null;
  roles: ("production" | "network")[];
  /** Its notable films and series. */
  titles: { movie: number; tv: number };
  index: boolean;
}

/** A text's source that its page names beside it, as the source's terms ask: the source and the text's page there. */
export interface TextCredit {
  source: "wikipedia" | "shikimori" | "kinopoisk" | "tvdb";
  url: string | null;
}

/** A photo from Wikimedia Commons, shown only with its author and licence: its path in Commons' store (`/f/fb/Name.jpg`). */
export interface CommonsPhoto {
  path: string;
  author: string | null;
  license: string | null;
}

/**
 * A logo or background from TMDB (a file path the client sizes) or Fanart.tv (full URLs). The
 * rights holder is Fanart.tv's record of it, when it has one.
 */
export interface ArtImage {
  source: "tmdb" | "fanart";
  path: string | null;
  url: string | null;
  /** Fanart.tv's ≤400 px copy. */
  previewUrl: string | null;
  aspectRatio: number;
  /** null for language-neutral art. */
  lang: string | null;
  copyright: string | null;
}

/** The chosen logo, and the next choice from the other provider if the first doesn't load. */
export type TitleLogoArt = ArtImage & { fallback: ArtImage | null };

/**
 * Third-party score sources. Each score is always shown on its own with its source and date; the
 * Lumovio Score (`TitleScore`) is a separate derived metric and replaces none of them.
 * Rotten Tomatoes' Tomatometer (critics) and Popcornmeter (`rotten_tomatoes_audience`) are separate.
 */
export type RatingSource =
  | "imdb"
  | "rotten_tomatoes"
  | "rotten_tomatoes_audience"
  | "metacritic"
  | "letterboxd"
  | "trakt"
  | "myanimelist"
  | "anilist"
  | "tvmaze"
  | "kinopoisk"
  | "shikimori";

export interface ExternalRating {
  source: RatingSource;
  /** Normalised 0–100, for badges and ordering. */
  score: number;
  /** As the source publishes it: "8.7/10", "73%", "74/100", "4.5/5". */
  display: string;
  /** Votes or reviews behind the score, when known. */
  count: number | null;
  /** Date of the published snapshot. */
  asOf: string | null;
  /** Who delivered the value: IMDb's score may come from IMDb's dataset, MDBList, OMDb or a Wikidata snapshot. */
  via: RatingProvider;
  /** When Lumovio fetched it, if the source states no snapshot date of its own. */
  fetchedAt: string | null;
  url: string | null;
}

export type RatingProvider = "imdb" | "mdblist" | "omdb" | "wikidata" | "tvmaze" | "anilist" | "kinopoisk" | "trakt" | "shikimori";

export type ExternalLinkSource =
  | "imdb"
  | "rotten_tomatoes"
  | "metacritic"
  | "letterboxd"
  | "kinopoisk"
  | "myanimelist"
  | "anilist"
  | "shikimori"
  | "tvmaze"
  | "wikidata";

/** Scores and cross-links from sources other than TMDB (Wikidata, IMDb, MDBList, OMDb, TVmaze, AniList). */
export interface TitleExternal {
  titleId: TitleId;
  ratings: ExternalRating[];
  links: { source: ExternalLinkSource; url: string }[];
  /** Data providers to credit next to the scores. */
  credits: RatingProvider[];
  updatedAt: string | null;
  /** Lumovio Score with its breakdown; absent while the feature is off, null when no source counts. */
  score?: TitleScore | null;
}

/**
 * Lumovio Score: Lumovio's own derived 0–100 metric. It is
 * a percentile — 87 means "higher than 87% of films" (or series) — never any service's own score;
 * the source scores stay on their own chips.
 */
export type ScoreConfidence = "low" | "medium" | "high";
/** Methodology version: changing weights, `m`, thresholds or formulas makes a new one (the Credits page names it). */
export const LUMOVIO_SCORE_VERSION = 3;
export type ScoreSource = Exclude<RatingSource, "tvmaze" | "kinopoisk" | "shikimori"> | "tmdb";

export interface CardScore {
  score: number;
  confidence: "medium" | "high";
}

export interface ScoreInput {
  source: ScoreSource;
  via: RatingProvider | "tmdb";
  /** As the source publishes it ("7.8/10", "91%"). */
  display: string;
  count: number | null;
  /** The source's snapshot date, else when Lumovio fetched it; null for TMDB (read with the page). */
  asOf: string | null;
  group: "critics" | "audience";
  /** Where the source alone puts the title among titles of its kind, 0–100. */
  percentile: number;
  /** Its share of the overall score's weight, in percent. */
  share: number;
}

/** calibration: too few titles shared with IMDb to place the source; license: its terms keep it out; films_only: Letterboxd on a series; no_votes: zero votes. */
export type ScoreExclusion = "calibration" | "license" | "films_only" | "no_votes";

export interface TitleScore {
  score: number;
  critics: number | null;
  audience: number | null;
  confidence: ScoreConfidence;
  /** Sources that carry real weight (≥ 0.3): one alone — however many votes it has — keeps the score at low confidence. */
  sources: number;
  divergence: "critics_higher" | "audience_higher" | null;
  /** Released less than 30 days ago: early audience votes count for less. */
  early: boolean;
  /** Methodology version. */
  version: number;
  /** When the calibration in use was built (ISO); a new one changes every title's score at once. */
  calibration: string;
  inputs: ScoreInput[];
  excluded: { source: RatingSource | "tmdb"; reason: ScoreExclusion }[];
}

export interface SeasonDetails extends SeasonSummary {
  titleId: TitleId;
  episodes: EpisodeSummary[];
  /** The catalog is loading the season's episodes now. */
  pending?: boolean;
}

/** A person's page on another site (TMDB's external ids, their own site). */
export type PersonSite = "tmdb" | "imdb" | "wikidata" | "homepage" | "instagram" | "x" | "tiktok" | "youtube" | "facebook";

export interface PersonDetails extends PersonSummary {
  biography: string | null;
  birthday: string | null;
  deathday: string | null;
  placeOfBirth: string | null;
  knownForDepartment: string | null;
  /** As TMDB has it, for the words that change with it ("Actor" / "Actress"); null when not given. */
  gender?: "female" | "male" | null;
  /** The person on other sites, in the order the page lists them. */
  links?: { site: PersonSite; url: string }[];
  /** A profile's answer: the person's titles it has watched, the last first (up to three), and how many there are. */
  seenIn?: { titles: { code: string; name: string }[]; total: number };
  credits: (TitleSummary & {
    role: string | null;
    /** How the person took part (any of): a character, themselves (talk shows, documentaries), a crew job. */
    as?: ("acting" | "self" | "crew")[];
    /** TMDB's English crew jobs ("Director", "Producer"), which the client translates. */
    jobs?: string[];
    /** TMDB's English department of each of those jobs ({ Director: "Directing", Producer: "Production" }). */
    departments?: Record<string, string>;
    /** The characters played, as TMDB gives them. */
    characters?: string[];
    /** A series: how many of its episodes the person is in (TMDB's count, the largest of their roles in it). */
    episodes?: number | null;
    /** A series: the seasons the person is in, in the order of their numbers (the series page's numbering). */
    seasons?: number[] | null;
    /** A film's cast: the place in its billing, 0 first (TMDB's `order`), to tell a lead from a bit part. */
    billing?: number | null;
  })[];
  /** The catalog is loading the person's details now. */
  pending?: boolean;
  /** The biography's source, when its terms ask the page to name it beside the text. */
  biographyCredit?: TextCredit | null;
  /** The photo when it is Wikimedia Commons' (`profilePath` is then null): shown only with its author and licence. */
  photo?: CommonsPhoto | null;
  /** People with three or more titles in common with this one (key credits), most shared first. */
  colleagues?: (PersonSummary & { shared: number })[];
  /** Film and television awards, the most won first (absent where they have none). */
  awards?: AwardGroup[];
}

/** "More by …" on a title page's More like this: the film's director or the series' creator and their other titles. */
export interface MoreBy {
  person: { id: number; name: string; role: "director" | "creator" };
  items: TitleSummary[];
}

export interface Paged<T> {
  page: number;
  totalPages: number;
  totalResults: number;
  /** True when `totalResults` is the source's count before Lumovio re-checked the conditions (the real number can be lower). */
  totalIsEstimate?: boolean;
  /** A sort by a score: how many of the filtered titles have it (`rated`, the ones listed) of all filtered (`of`). */
  coverage?: { rated: number; of: number };
  results: T[];
}

/** The catalog grid's sorts on Lumovio's own index (DiscoverQuery `sort`). */
export type IndexSort = "imdb" | "imdb_votes" | "kinopoisk" | "lumovio" | "rt" | "metacritic" | "revenue" | "awards";

/**
 * `GET /api/catalog/sorts?<the grid's filters>`: each index sort offered for these filters with how many of the
 * filtered titles it scores, or null when it isn't (no index, a filter it lacks, the Lumovio Score off, too few scored).
 */
export type CatalogSorts = Record<IndexSort, { rated: number; of: number } | null>;

/** `GET /api/catalog/search?q=&page=&kind=`. */
export const SearchQuery = z.object({
  q: z.string().trim().min(1).max(200),
  page: z.coerce.number().int().min(1).max(50).default(1),
  /** Only films or only series, searched by TMDB itself (its count is the real one); without it, films, series and people. */
  kind: MediaKind.optional(),
});
export type SearchQuery = z.infer<typeof SearchQuery>;

/** A page of the catalog a search names: a section narrowed by a trait, a film series, a studio or a network. */
export type SearchPage =
  | { type: "hub"; hub: HubLink }
  | { type: "collection"; code: string; name: string; parts: number; backdropPath: string | null; kind?: Exclude<CollectionKind, "series"> }
  | {
      type: "company";
      code: string;
      name: string;
      roles: ("production" | "network")[];
      backdropPath: string | null;
      logoPath?: string | null;
      logoTone?: LogoTone | null;
      /** Its country's name in the asked language («США», «СССР»), which tells it from a company of the same name elsewhere. */
      country?: string | null;
    };

export interface CatalogSearch {
  titles: Paged<TitleSummary>;
  /** People, only in a search without `kind` (and never for a profile with an age limit). */
  people: PersonSummary[];
  /** Pages the query names (page 1 without `kind`, never for a profile with an age limit), the best first. */
  pages?: SearchPage[];
  /** The best match is one of those pages (named as well as the best title, and as well known): it leads with its titles. */
  lead?: { page: SearchPage; titles: TitleSummary[] };
  /** Page 1 of an adult's search without `kind`: how many films and how many series TMDB finds (the type chips). */
  counts?: { movie: number; tv: number };
  /** A profile with an age limit: results of the pages read were left out for it. */
  hidden?: boolean;
  /** The query as read on the other keyboard layout, when that is what was found ("bynthcntkkfh" → "интерстеллар"). */
  interpreted?: string;
  /** With people: the query reads as a person's name, so they go above the titles; false — below them. */
  peopleFirst?: boolean;
  /**
   * Search on the catalog index: a title is named like the query (exact, typing, a typo per word), not only resembling
   * it or TMDB's own answer for the text. The page offers the query on the other keyboard layout only then.
   */
  clear?: boolean;
}

/**
 * Mood shelves of the Movies landing and their grid (`mood=`): rules the catalog keeps over its own tags and genres
 * (a tone tag, a genre that fits the mood, none that doesn't, a score and votes). A filter the grid sets itself replaces
 * the mood's own of the same kind.
 */
export const MOOD_KEYS = ["feel_good", "mind_bending", "edge_of_seat"] as const;
export type Mood = (typeof MOOD_KEYS)[number];

export const DiscoverQuery = z.object({
  kind: MediaKind.default("movie"),
  page: z.coerce.number().int().min(1).max(500).default(1),
  /**
   * On Lumovio's own catalog index (`IndexSort`; `GET /api/catalog/sorts` says which are offered for the filters):
   * "imdb" IMDb rating, "imdb_votes" most IMDb votes, "kinopoisk" Kinopoisk's rating, "lumovio" Lumovio Score, "rt"
   * Rotten Tomatoes, "metacritic" Metacritic, "revenue" worldwide box office (in US dollars), "awards" most awards won,
   * each weighed by how known its award is. "rating" and "votes" — TMDB's rating and votes once, no longer offered —
   * are read as "imdb" and "imdb_votes", so older links and clients keep an order.
   */
  sort: z
    .enum(["popularity", "rating", "release_desc", "release_asc", "title", "votes", "imdb", "imdb_votes", "kinopoisk", "lumovio", "rt", "metacritic", "revenue", "awards"])
    .default("popularity"),
  /**
   * Genres, all of them (`,`) or any of them (`|`): the catalog's own genre keys ("action", "science_fiction"), or TMDB's
   * genre ids as their synonyms ("28"; a series' "10759" is action or adventure).
   */
  genres: z.string().optional(),
  withoutGenres: z.string().optional(),
  yearFrom: z.coerce.number().int().min(1870).max(2100).optional(),
  yearTo: z.coerce.number().int().min(1870).max(2100).optional(),
  /** The lowest IMDb rating (TMDB's once: older links keep the number, now IMDb's). */
  ratingMin: z.coerce.number().min(0).max(10).optional(),
  /** The fewest TMDB votes: how known a title is, under the grid's chips as "from N votes". */
  votesMin: z.coerce.number().int().min(0).optional(),
  /** Upper bound on the TMDB vote count: "lesser-known" picks. */
  votesMax: z.coerce.number().int().min(1).optional(),
  /** Catalog index only: at most this many IMDb votes ("Underrated"). */
  imdbVotesMax: z.coerce.number().int().min(1).optional(),
  /**
   * Catalog index only, while the Lumovio Score is on: "critics_higher" — the Score's Critics part 80+ and its Audience
   * part at least 20 points lower ("Critics loved it, audiences didn't").
   */
  opinions: z.enum(["critics_higher"]).optional(),
  /** Films: one of MOOD_KEYS — its tags, genres and thresholds, under the query's own. */
  mood: z.enum(MOOD_KEYS).optional(),
  language: z.string().length(2).optional(), // original language
  country: z.string().length(2).optional(), // origin country
  anime: z.coerce.boolean().optional(),
  /** Tags, all (`,`) or any (`|`): the catalog's own tag keys ("time_travel"), or TMDB's keyword ids as their synonyms. */
  keywords: z.string().optional(),
  /** Tags to leave out, comma separated: own keys ("tv_special") or TMDB keyword ids (264598). */
  withoutKeywords: z.string().regex(/^[a-z0-9_-]+(,[a-z0-9_-]+)*$/).optional(),
  runtimeMax: z.coerce.number().int().min(1).optional(),
  /** Set to 1 to drop titles whose runtime is unknown (implied by runtimeMax). */
  runtimeMin: z.coerce.number().int().min(1).optional(),
  /** Series only. "scripted": scripted shows and miniseries — no news, talk or reality; "mini": miniseries. */
  tvType: z.enum(["scripted", "mini"]).optional(),
  /** Series only: "ended" means the story is finished (TMDB status Ended; Canceled is not included). */
  tvStatus: z.enum(["ended", "returning"]).optional(),
  /** Series only: at most this many episodes in all, every one already aired (no next episode announced). */
  episodesMax: z.coerce.number().int().min(1).optional(),
  /** Streaming services in the region, any of them: the catalog's own keys ("netflix") or TMDB's provider ids ("8"). */
  providers: z.string().optional(),
  /** A studio's or a network's titles: the company's code. */
  company: z
    .string()
    .regex(TITLE_CODE)
    .optional(),
});
export type DiscoverQuery = z.infer<typeof DiscoverQuery>;

/** Billboard item on the home page: a title with its logo art for the cinematic hero. */
export interface FeaturedTitle extends TitleSummary {
  logo: TitleLogoArt | null;
}

/**
 * Home page or section landing. `mode` "now" ("watch now") keeps only titles with a copy on the
 * profile's servers; `servers` is how many servers the profile can play from (0 for guests).
 */
export interface CatalogPage {
  mode: "all" | "now";
  servers: number;
  featured: FeaturedTitle[];
  rows: CatalogRow[];
  /**
   * The comparison arm this page was built in ("lift_a", "lift_b"), for profiles with a
   * server; the page's discovery counters carry it in their page key.
   */
  variant?: string;
}

export interface CatalogRow {
  key: string;
  titleKey: string; // i18n key for the row heading
  /** Ready-made heading (e.g. a localized genre name) that takes precedence over `titleKey`. */
  title?: string;
  items: TitleSummary[];
  /** Link to the full listing for "see all". */
  href: string | null;
}

/** One calendar entry: an episode of a tracked series, or a watchlist film's release. */
export interface CalendarEvent {
  /** As published: the channel's local date, or the release date (YYYY-MM-DD). */
  date: string;
  /** Exact start in UTC when the schedule states an air time; null for date-only releases (most streaming). */
  airstamp: string | null;
  title: TitleSummary;
  kind: "episode" | "movie";
  season: number | null;
  episode: number | null;
  episodeName: string | null;
  badge: "premiere" | "season_premiere" | "finale" | null;
  /** A special TVmaze lists outside the season's numbering. */
  special: boolean;
  /** Network or streaming service. */
  channel: string | null;
  /** The channel's logo and how it is drawn, when the catalog has both. */
  channelLogo?: { path: string; tone: LogoTone } | null;
  /** Who gave the date and time: TMDB, or TVmaze's schedule. */
  source: "tmdb" | "tvmaze";
}

/** A title's soundtrack albums, each confirmed by an id link (never by a same-named search hit). */
export interface Soundtrack {
  /** pending: the lookup runs in the background; none: no confirmed soundtrack. */
  status: "found" | "none" | "pending";
  albums: SoundtrackAlbum[];
}

export interface SoundtrackAlbum {
  /** MusicBrainz release group id. */
  mbid: string;
  title: string;
  /** score: composed music; songs: a compilation of songs from the title. */
  kind: "score" | "songs";
  /** Composers / performers for a score; empty for various-artists song albums. */
  artists: string[];
  year: number | null;
  /** Which id link says it is this title's: the title's Wikidata item, or MusicBrainz's link to its IMDb page. */
  confirmedBy: ("wikidata" | "musicbrainz")[];
  /** Only when Wikidata or MusicBrainz gives the Spotify album and Spotify confirms it. */
  spotify: { albumId: string; title: string | null } | null;
  musicbrainzUrl: string;
  /** Cover Art Archive; may not exist. */
  coverUrl: string;
}

