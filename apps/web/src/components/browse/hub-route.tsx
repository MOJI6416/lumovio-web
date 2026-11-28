import type { Genre, HubFacet, HubList, HubPage, HubSection, Mood } from "@lumovio/contracts";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { cache } from "react";
import { AnimeOff } from "@/components/browse/AnimeOff";
import { PageHeader } from "@/components/ui/PageHeader";
import { MOOD_NAME } from "@/lib/discover";
import { hubHref, isHubFacet, sectionHref } from "@/lib/hub-href";
import { genrePageName } from "@/lib/hub-titles";
import { breadcrumbJsonLd, collectionPageJsonLd } from "@/lib/json-ld";
import { ApiRequestError } from "@/lib/api";
import { optional } from "@/lib/optional";
import { canonicalLocale, localizedPath, pageSeo } from "@/lib/seo";
import { getMe, serverApi } from "@/lib/server-api";
import { showsAnime } from "@/lib/show-anime";
import { titleHref } from "@/lib/slug";
import { HubLanding } from "./HubLanding";

/*
 * The trait pages' route (`/browse/<kind>/<facet>/<value>`, `/anime/<facet>/<value>`): one page per trait the
 * catalog has enough titles of; below that — 404, a page with too few to be worth a search engine's index —
 * `noindex`. The address names a trait one way only (the API answers 404 for «science_fiction» or «Horror»).
 */

/** The page's answer, asked once for the head and the body. */
const hubOf = cache(async (section: HubSection, facet: string, value: string): Promise<HubPage | null> => {
  if (!isHubFacet(facet) || !/^[a-z0-9-]{2,40}$/.test(value)) return null;
  return pageOrNull(serverApi<HubPage>(`/api/catalog/hub/${section}/${facet}/${value}`));
});

/** The page's answer; null only when the API says there is no such page (404) — another failure is the page's error. */
async function pageOrNull<T>(request: Promise<T>): Promise<T | null> {
  try {
    return await request;
  } catch (e) {
    if (e instanceof ApiRequestError && e.status === 404) return null;
    throw e;
  }
}


/** The trait's name for the heading: the catalog's (genre, theme, country) or the site's words (mood, decade, year). */
async function nameOf(hub: HubPage["hub"]): Promise<string> {
  const t = await getTranslations();
  if (hub.facet === "mood") return t(`rows.${MOOD_NAME[hub.value.replace(/-/g, "_") as Mood] ?? "moodFeelGood"}`);
  if (hub.facet === "decade") return t("hub.decade", { decade: String(Number.parseInt(hub.value, 10)) });
  return hub.name ?? hub.value;
}

/** The page's name for a search engine: a genre's own form where the language has one, else the pattern. */
async function titleOf(hub: HubPage["hub"], name: string, locale: string): Promise<string> {
  const t = await getTranslations("hub");
  if (hub.facet === "genre") return genrePageName(hub.section, hub.value.replace(/-/g, "_"), locale) ?? t("pageTrait", { section: hub.section, name });
  if (hub.facet === "mood") return name;
  if (hub.facet === "decade") return t("pageDecade", { section: hub.section, decade: String(Number.parseInt(hub.value, 10)) });
  if (hub.facet === "year") return t("pageYear", { section: hub.section, year: hub.value });
  return t("pageTrait", { section: hub.section, name });
}

const examples = (page: HubPage) => [...new Map(page.rows.flatMap((r) => r.items).map((x) => [x.id, x])).values()];

export async function hubMetadata(locale: string, section: HubSection, facet: string, value: string): Promise<Metadata> {
  const page = await hubOf(section, facet, value);
  if (!page) return {};
  const t = await getTranslations("hub");
  const name = await nameOf(page.hub);
  const title = await titleOf(page.hub, name, locale);
  const some = examples(page)
    .slice(0, 3)
    .map((x) => `«${x.title}»`)
    .join(", ");
  const description = t("description", { titles: t("count", { section, count: page.hub.n }), examples: some });
  const path = hubHref(section, page.hub.facet, page.hub.value);
  return {
    title,
    description,
    ...pageSeo(locale, path),
    // Too few titles to be worth an index: the page opens (links to it don't break), a search engine leaves it out.
    ...(page.hub.index ? {} : { robots: { index: false, follow: true } }),
  };
}

export async function HubRoute({ locale, section, facet, value }: { locale: string; section: HubSection; facet: string; value: string }) {
  setRequestLocale(locale);
  if (section === "anime" && !showsAnime(await optional(getMe(), null))) {
    const t = await getTranslations("browse");
    return (
      <div className="page-x mx-auto max-w-media">
        <PageHeader title={t("titleAnime")} />
        <AnimeOff />
      </div>
    );
  }
  const page = await hubOf(section, facet, value);
  if (!page) notFound();
  const [{ genres }, hubs] = await Promise.all([
    serverApi<{ genres: Genre[] }>(`/api/catalog/genres/${page.hub.kind}`).catch(() => ({ genres: [] as Genre[] })),
    optional(serverApi<HubList>(`/api/catalog/hubs/${section}`), null),
  ]);
  const t = await getTranslations();
  const name = await nameOf(page.hub);
  const path = hubHref(section, page.hub.facet, page.hub.value);
  const own = canonicalLocale(locale);
  const sectionName = section === "anime" ? t("browse.titleAnime") : section === "tv" ? t("browse.titleSeries") : t("browse.titleMovies");
  const items = examples(page)
    .slice(0, 20)
    .map((x) => ({ name: x.title, path: localizedPath(own, titleHref(x)) }));
  const ld = [
    collectionPageJsonLd(name, localizedPath(own, path), items),
    breadcrumbJsonLd([
      { name: "Lumovio", path: localizedPath(own, "/") },
      { name: sectionName, path: localizedPath(own, sectionHref(section)) },
      { name, path: localizedPath(own, path) },
    ]),
  ];
  return (
    <>
      <HubLanding page={page} name={name} genres={genres} hubs={hubs} />
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: JSON-LD structured data */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
    </>
  );
}

export type HubParams = Promise<{ locale: string; facet: string; value: string }>;
export type { HubFacet };
