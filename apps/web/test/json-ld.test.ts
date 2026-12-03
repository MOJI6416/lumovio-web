import type { CompanyPage, TitleDetails, TitleV2 } from "@lumovio/contracts";
import { describe, expect, it } from "vitest";
import { companyJsonLd, ownTitleJsonLd, titleJsonLd } from "../src/lib/json-ld";
import { SITE_URL } from "../src/lib/seo";

// Only what the markup reads; the rest of an answer doesn't matter here.
const series = {
  id: 1,
  code: "sd1gm355",
  kind: "tv",
  tmdbId: 1396,
  title: "Во все тяжкие",
  originalTitle: "Breaking Bad",
  releaseDate: "2008-01-20",
  overview: "…",
  posterPath: null,
  genres: [{ id: 18, name: "Драма" }],
  crew: [],
  creators: [{ id: 66633, name: "Винс Гиллиган", profilePath: null, knownFor: null, code: "abcd2345" }],
  cast: [],
  countries: ["US"],
  runtime: null,
  numberOfSeasons: 5,
  numberOfEpisodes: 62,
  seasons: [
    { seasonNumber: 0, name: "Спецматериалы", episodeCount: 9, airDate: null, posterPath: null, overview: null },
    { seasonNumber: 1, name: "Сезон 1", episodeCount: 7, airDate: "2008-01-20", posterPath: null, overview: null },
  ],
  externalIds: { imdb: "tt0903747", wikidata: "Q1079" },
  awards: [
    {
      code: "p8f8dc1t",
      name: "Эмми",
      wins: 1,
      nominations: 2,
      entries: [
        { category: "Лучший драматический сериал", year: 2013, won: true },
        { category: "Лучший драматический сериал", year: 2012, won: false },
      ],
    },
  ],
  collection: null,
  traits: undefined,
} as unknown as TitleDetails;

describe("structured data of the catalog's pages", () => {
  it("marks a series' seasons, its awards won and links in the page's language", () => {
    const ld = titleJsonLd(series, "/ru/title/sd1gm355-во-все-тяжкие", "ru") as Record<string, unknown>;
    expect(ld["@type"]).toBe("TVSeries");
    expect(ld.numberOfSeasons).toBe(5);
    expect(ld.containsSeason).toEqual([{ "@type": "TVSeason", seasonNumber: 1, name: "Сезон 1", numberOfEpisodes: 7, startDate: "2008-01-20" }]);
    expect(ld.award).toEqual(["Эмми — Лучший драматический сериал (2013)"]);
    expect(ld.creator).toEqual([{ "@type": "Person", name: "Винс Гиллиган", url: `${SITE_URL}/ru/person/abcd2345` }]);
    expect(ld.countryOfOrigin).toEqual([{ "@type": "Country", name: "Соединенные Штаты" }]);
    expect(ld.sameAs).toContain("https://www.imdb.com/title/tt0903747/");
    expect(ld.url).toBe(`${SITE_URL}/ru/title/sd1gm355-${encodeURI("во-все-тяжкие")}`);
  });

  it("marks a film's length and no awards it only was nominated for", () => {
    const film = { ...series, kind: "movie", runtime: 136, awards: [{ ...series.awards![0]!, wins: 0, entries: [{ category: null, year: 2000, won: false }] }] } as TitleDetails;
    const ld = titleJsonLd(film, "/title/as5bz265-the-matrix", "en") as Record<string, unknown>;
    expect(ld["@type"]).toBe("Movie");
    expect(ld.duration).toBe("PT136M");
    expect(ld.award).toBeUndefined();
    expect(ld.containsSeason).toBeUndefined();
  });

  it("marks what a title is based on: a book with its author's page, the catalog's film by its page", () => {
    const film = {
      ...series,
      kind: "movie",
      basedOn: [
        { kind: "book", name: "Бойцовский клуб", year: 1996, authors: [{ name: "Чак Паланик", code: "pq2x7mzd" }, { name: "Без страницы", code: null }] },
        { kind: "film", name: "Оригинал", year: 1980, authors: [], title: { code: "fk3n8w2c", kind: "movie", name: "Оригинал" } },
        { kind: "manga", name: "Манга", year: null, authors: [] },
      ],
    } as unknown as TitleDetails;
    const ld = titleJsonLd(film, "/ru/title/as5bz265-film", "ru") as Record<string, unknown>;
    expect(ld.isBasedOn).toEqual([
      {
        "@type": "Book",
        name: "Бойцовский клуб",
        datePublished: "1996",
        author: [
          { "@type": "Person", name: "Чак Паланик", url: `${SITE_URL}/ru/person/pq2x7mzd` },
          { "@type": "Person", name: "Без страницы" },
        ],
      },
      { "@type": "Movie", name: "Оригинал", url: `${SITE_URL}/ru/title/fk3n8w2c-${encodeURI("оригинал")}`, datePublished: "1980" },
      { "@type": "CreativeWork", name: "Манга" },
    ]);
  });

  it("marks a title without TMDB's key by its code, the same title on IMDb only", () => {
    const own = {
      id: "wb4xvd43",
      kind: "movie",
      title: "Фильм",
      originalTitle: "Film",
      year: 1996,
      releaseDate: null,
      posterPath: "/p.jpg",
      overview: "О фильме.",
      genreNames: [{ key: "drama", name: "Драма" }],
      countries: ["FR"],
      crew: [{ id: "q8scckzj", name: "Режиссёр", job: "Director", department: "Directing", profilePath: null, knownFor: null, externalIds: {} }],
      creators: [],
      cast: [],
      runtime: 90,
      seasons: [],
      externalIds: { imdb: "tt0000001" },
    } as unknown as TitleV2;
    const ld = ownTitleJsonLd(own, "/ru/title/wb4xvd43-фильм", "ru") as Record<string, unknown>;
    expect(ld.sameAs).toEqual(["https://www.imdb.com/title/tt0000001/"]);
    expect(ld.datePublished).toBe("1996");
    expect(ld.alternateName).toBe("Film");
    expect(ld.director).toEqual([{ "@type": "Person", name: "Режиссёр", url: `${SITE_URL}/ru/person/q8scckzj` }]);
    expect(ld.duration).toBe("PT90M");
  });

  it("marks a company by its name in the page's language, its others, its parent's page and the same company elsewhere", () => {
    const c: CompanyPage = {
      code: "qkpy5vn7",
      name: "Mosfilm",
      localName: "Мосфильм",
      otherNames: ["Mosfilm"],
      externalIds: { wikidata: "Q1385547", tmdbCompany: 5120 },
      parent: { code: "gty58np2", name: "Parent", page: true },
      country: "RU",
      logoPath: null,
      roles: ["production"],
      titles: { movie: 300, tv: 2 },
      index: true,
    };
    const ld = companyJsonLd(c, null, "/ru/company/qkpy5vn7-mosfilm", "/ru/company/gty58np2-parent", []) as Record<string, unknown>;
    expect(ld.name).toBe("Мосфильм");
    expect(ld.alternateName).toEqual(["Mosfilm"]);
    expect(ld.address).toEqual({ "@type": "PostalAddress", addressCountry: "RU" });
    expect(ld.parentOrganization).toEqual({ "@type": "Organization", name: "Parent", url: `${SITE_URL}/ru/company/gty58np2-parent` });
    expect(ld.sameAs).toEqual(["https://www.wikidata.org/wiki/Q1385547", "https://www.themoviedb.org/company/5120"]);
  });
});
