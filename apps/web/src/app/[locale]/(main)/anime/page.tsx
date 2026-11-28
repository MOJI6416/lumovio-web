import type { Genre, HubList, Paged, TitleSummary } from "@lumovio/contracts";
import { permanentRedirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { AnimeOff } from "@/components/browse/AnimeOff";
import { BrowseView } from "@/components/browse/BrowseView";
import { SectionLanding } from "@/components/browse/SectionLanding";
import { shelfHeading } from "@/components/media/shelf-copy";
import { PageHeader } from "@/components/ui/PageHeader";
import { redirect } from "@/i18n/navigation";
import { browseState, discoverQuery, genreLinkOf, wantsGrid } from "@/lib/discover";
import { hubHref } from "@/lib/hub-href";
import { optional } from "@/lib/optional";
import { localizedPath, pageSeo } from "@/lib/seo";
import { getMe, serverApi } from "@/lib/server-api";
import { showsAnime } from "@/lib/show-anime";

type Search = Promise<Record<string, string | string[] | undefined>>;

const entriesOf = (sp: Record<string, string | string[] | undefined>) => Object.entries(sp).flatMap(([k, v]) => (typeof v === "string" ? [[k, v] as [string, string]] : []));

export async function generateMetadata({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Search }) {
  const t = await getTranslations("browse");
  const sp = await searchParams;
  // A grid with filters is a view of the section, not a page to find: what it lists, the trait pages list.
  if (wantsGrid((k) => (typeof sp[k] === "string" ? (sp[k] as string) : null))) return { title: t("titleAnime"), robots: { index: false, follow: true } };
  return { title: t("titleAnime"), ...pageSeo((await params).locale, "/anime") };
}

/** Anime: the catalog's Japanese animation, films and series, with a section of its own. */
export default async function AnimePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Search }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("browse");
  const tr = await getTranslations();
  const sp = await searchParams;
  const get = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : null);
  // The profile has anime off: the section says so, with the way to turn it on.
  if (!showsAnime(await optional(getMe(), null))) {
    return (
      <div className="page-x mx-auto max-w-media">
        <PageHeader title={t("titleAnime")} />
        <AnimeOff />
      </div>
    );
  }
  const kind = get("kind") === "movie" ? "movie" : "tv";
  const [{ genres }, own, hubs] = await Promise.all([
    serverApi<{ genres: Genre[] }>("/api/catalog/genres/tv").catch(() => ({ genres: [] as Genre[] })),
    serverApi<{ genres: Genre[] }>(`/api/catalog/genres/${kind}?own=1`).catch(() => ({ genres: [] as Genre[] })),
    optional(serverApi<HubList>("/api/catalog/hubs/anime"), null),
  ]);
  // An older genre link opens the genre's own page in anime, where it has one.
  const linked = genreLinkOf(entriesOf(sp).filter(([k]) => k !== "kind"));
  if (linked && get("kind") !== "movie" && hubs?.genres.some((g) => g.value === linked.replace(/_/g, "-"))) permanentRedirect(localizedPath(locale, hubHref("anime", "genre", linked)));
  // The genres anime is found in (those with a page in anime): a genre it isn't in would empty the grid.
  const animeKeys = new Set((hubs?.genres ?? []).map((g) => g.value.replace(/-/g, "_")));
  const animeGenres = own.genres.filter((g) => g.key && animeKeys.has(g.key));

  if (!wantsGrid(get)) {
    return <SectionLanding kind="tv" anime title={t("titleAnime")} allLabel={t("allAnime")} base="/anime" genres={genres} hubs={hubs} />;
  }

  // A genre that exists in films only or series only (left over from switching between them) would silently empty the
  // grid, so it is dropped from the address.
  const picked = browseState(get, true).genres;
  const kept = animeKeys.size > 0 ? picked.filter((k) => animeKeys.has(k)) : picked;
  if (kept.length < picked.length) {
    const next = new URLSearchParams(entriesOf(sp));
    if (kept.length) next.set("genres", kept.join(","));
    else next.delete("genres");
    redirect({ href: `/anime?${next}`, locale });
  }
  const query = discoverQuery(kind, browseState(get, true));
  // The first page rendered on the server; without it the browser loads it (with its own error and Retry).
  const first = await optional(serverApi<Paged<TitleSummary>>(`/api/catalog/discover?${query}&page=1`), null);
  // A shelf's "All" page keeps its name and what it is for — the latter for a screen reader only:
  // no explanatory line on the screen.
  const shelf = shelfHeading(get("shelf"), (k) => tr(k as "rows.finishedAnime"), genres, locale);
  return (
    <div className="page-x mx-auto max-w-media">
      <PageHeader back={{ href: "/anime", label: t("titleAnime") }} title={shelf?.title ?? t("allAnime")} />
      {shelf?.description && <p className="sr-only">{shelf.description}</p>}
      <Suspense>
        <BrowseView kind="tv" genres={animeGenres.length ? animeGenres : own.genres} hubs={hubs} anime allowKindSwitch initial={first ? { query, page: first } : undefined} />
      </Suspense>
    </div>
  );
}
