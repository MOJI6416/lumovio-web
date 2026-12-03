import { describe, expect, it } from "vitest";
import { pageEntries, personEntries, sitemapFiles, sitemapIndex, titleEntries, urlset } from "../src/lib/sitemap";
import robots from "../src/app/robots";
import { languageAlternates, localizedPath, ogBase, SITE_URL, seoAlternates } from "../src/lib/seo";

describe("addresses for search and previews", () => {
  it("prefixes every language but English", () => {
    expect(localizedPath("en", "/")).toBe("/");
    expect(localizedPath("ru", "/")).toBe("/ru");
    expect(localizedPath("uk", "/title/movie/438631")).toBe("/uk/title/movie/438631");
    expect(localizedPath("en", "/title/movie/438631")).toBe("/title/movie/438631");
  });

  it("puts a page's canonical at its own language, a draft's at English", () => {
    expect(seoAlternates("ru", "/title/movie/438631").canonical).toBe("/ru/title/movie/438631");
    expect(seoAlternates("en", "/anime").canonical).toBe("/anime");
    expect(seoAlternates("de", "/anime").canonical).toBe("/de/anime");
    expect(seoAlternates("pl", "/anime").canonical).toBe("/pl/anime");
    expect(seoAlternates("tr", "/anime").canonical).toBe("/tr/anime");
    expect(seoAlternates("fr", "/anime").canonical).toBe("/fr/anime");
    expect(seoAlternates("it", "/anime").canonical).toBe("/it/anime");
    expect(seoAlternates("es", "/anime").canonical).toBe("/es/anime");
    expect(seoAlternates("pt-BR", "/anime").canonical).toBe("/pt-BR/anime");
    // Every language is finished now; one that isn't an interface language is indexed in English.
    expect(seoAlternates("nl", "/anime").canonical).toBe("/anime");
  });

  it("lists only the finished languages and x-default in hreflang", () => {
    expect(languageAlternates("/browse/tv")).toEqual({
      en: "/browse/tv",
      uk: "/uk/browse/tv",
      ru: "/ru/browse/tv",
      es: "/es/browse/tv",
      de: "/de/browse/tv",
      fr: "/fr/browse/tv",
      "pt-BR": "/pt-BR/browse/tv",
      it: "/it/browse/tv",
      pl: "/pl/browse/tv",
      tr: "/tr/browse/tv",
      "x-default": "/browse/tv",
    });
  });

  it("gives og:locale as language_TERRITORY with the other finished languages", () => {
    const og = ogBase("uk", "/");
    expect(og.locale).toBe("uk_UA");
    expect(og.alternateLocale).toEqual(["en_US", "ru_RU", "es_ES", "de_DE", "fr_FR", "pt_BR", "it_IT", "pl_PL", "tr_TR"]);
    expect(og.url).toBe("/uk");
    expect(ogBase("de", "/").locale).toBe("de_DE");
    expect(ogBase("es", "/").locale).toBe("es_ES");
    expect(ogBase("pt-BR", "/").locale).toBe("pt_BR");
    expect(ogBase("nl", "/").locale).toBe("en_US");
  });
});

describe("robots.txt and sitemap.xml", () => {
  it("closes personal pages in every language but keeps the catalogue open", () => {
    const rules = robots().rules;
    const disallow = (Array.isArray(rules) ? rules[0]! : rules).disallow as string[];
    for (const path of ["/api/", "/library", "/ru/settings", "/uk/watch", "/de/tv", "/dev", "/ru/auth"]) expect(disallow).toContain(path);
    // No private console is named: robots.txt would tell where it lives.
    expect(disallow.some((d) => d.includes("admin"))).toBe(false);
    // Robots rules are prefixes: none may cover a public address.
    for (const open of ["/browse/tv", "/ru/browse/tv", "/title/tv/1399", "/ru/title/movie/1", "/u/library", "/lists/x", "/ru/legal/terms", "/anime", "/search"]) {
      expect(disallow.some((d) => open.startsWith(d))).toBe(false);
    }
  });

  it("closes the whole site to AI training crawlers, not to search engines or AI answers", () => {
    const rules = robots().rules;
    const groups = Array.isArray(rules) ? rules : [rules];
    const agents = (g: (typeof groups)[number]) => (Array.isArray(g.userAgent) ? g.userAgent : [g.userAgent ?? ""]);
    const closed = groups.find((g) => agents(g).includes("GPTBot"))!;
    expect(closed.disallow).toBe("/");
    for (const bot of ["ClaudeBot", "CCBot", "Google-Extended", "Bytespider"]) expect(agents(closed)).toContain(bot);
    // A crawler named in a group reads only that group: these follow "*", as Googlebot does.
    const named = groups.flatMap(agents);
    for (const agent of ["Googlebot", "bingbot", "OAI-SearchBot", "ChatGPT-User", "Claude-SearchBot", "Claude-User", "PerplexityBot"]) expect(named).not.toContain(agent);
  });

  it("lists each public page once per finished language, with alternates", () => {
    const urls = pageEntries();
    const home = urls.filter((u) => /^https?:\/\/[^/]+(\/(ru|uk|de|fr|it|pl|tr|es|pt-BR))?$/.test(u.url));
    expect(home).toHaveLength(10);
    expect(urls.every((u) => Object.keys(u.alternates ?? {}).sort().join() === "de,en,es,fr,it,pl,pt-BR,ru,tr,uk,x-default")).toBe(true);
    expect(urls.some((u) => u.url.includes("/library") || u.url.includes("/ja/"))).toBe(false);
  });

  it("lists a title in every finished language at the address with its name there, a person at the code", () => {
    const titles = titleEntries([{ code: "ewzsjd5z", names: { en: "The Matrix", ru: "Матрица", uk: "Матриця" }, updated: "2026-11-27" }]);
    expect(titles).toHaveLength(10);
    expect(titles.map((t) => t.url)).toContain(`${SITE_URL}/title/ewzsjd5z-the-matrix`);
    expect(titles.map((t) => t.url)).toContain(`${SITE_URL}/ru/title/ewzsjd5z-%D0%BC%D0%B0%D1%82%D1%80%D0%B8%D1%86%D0%B0`);
    // A language without its own name: the English one.
    expect(titles.map((t) => t.url)).toContain(`${SITE_URL}/de/title/ewzsjd5z-the-matrix`);
    expect(titles.every((t) => t.lastModified === "2026-11-27")).toBe(true);
    const people = personEntries([{ code: "hdaeys4q", updated: "2026-11-27" }]);
    expect(people.map((p) => p.url)).toEqual(expect.arrayContaining([`${SITE_URL}/person/hdaeys4q`, `${SITE_URL}/pt-BR/person/hdaeys4q`]));
  });

  it("writes the index and the files as sitemap XML", () => {
    expect(sitemapFiles({ titles: 2, people: 1 })).toEqual(["pages.xml", "titles-1.xml", "titles-2.xml", "people-1.xml"]);
    expect(sitemapFiles(null)).toEqual(["pages.xml"]);
    expect(sitemapIndex(["pages.xml"])).toContain(`<sitemap><loc>${SITE_URL}/sitemaps/pages.xml</loc></sitemap>`);
    const set = urlset([{ url: "https://x.test/a?b=1&c=2", lastModified: "2026-11-27", alternates: { ru: "https://x.test/ru/a" } }]);
    expect(set).toContain("<loc>https://x.test/a?b=1&amp;c=2</loc>");
    expect(set).toContain('<xhtml:link rel="alternate" hreflang="ru" href="https://x.test/ru/a"/>');
    expect(set).toContain("<lastmod>2026-11-27</lastmod>");
  });

  it("serves no index rather than one without the catalog's files when the API doesn't answer", async () => {
    const { GET } = await import("../src/app/sitemap.xml/route");
    const fetchBefore = globalThis.fetch;
    try {
      globalThis.fetch = (async () => new Response("{}", { status: 503 })) as typeof fetch;
      const down = await GET();
      expect(down.status).toBe(503);
      expect(down.headers.get("retry-after")).toBe("120");
      globalThis.fetch = (async () => Response.json({ titles: 2, people: 1, awards: 1 })) as typeof fetch;
      const up = await GET();
      expect(up.status).toBe(200);
      expect(await up.text()).toContain("/sitemaps/awards-1.xml");
    } finally {
      globalThis.fetch = fetchBefore;
    }
  });
});
