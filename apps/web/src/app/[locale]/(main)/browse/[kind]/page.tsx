import type { Genre, HubList, Paged, TitleSummary } from "@lumovio/contracts";
import { notFound, permanentRedirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Suspense } from "react";
import { BrowseView } from "@/components/browse/BrowseView";
import { SectionLanding } from "@/components/browse/SectionLanding";
import { shelfHeading } from "@/components/media/shelf-copy";
import { PageHeader } from "@/components/ui/PageHeader";
import { redirect } from "@/i18n/navigation";
import { browseState, discoverQuery, genreLinkOf, wantsGrid } from "@/lib/discover";
import { hubHref } from "@/lib/hub-href";
import { optional } from "@/lib/optional";
import { localizedPath, pageSeo } from "@/lib/seo";
import { serverApi } from "@/lib/server-api";

type Params = Promise<{ locale: string; kind: string }>;
type Search = Promise<Record<string, string | string[] | undefined>>;

const entriesOf = (sp: Record<string, string | string[] | undefined>) => Object.entries(sp).flatMap(([k, v]) => (typeof v === "string" ? [[k, v] as [string, string]] : []));

export async function generateMetadata({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { locale, kind } = await params;
  const sp = await searchParams;
  const t = await getTranslations("browse");
  const title = kind === "tv" ? t("titleSeries") : t("titleMovies");
  if (kind !== "movie" && kind !== "tv") return { title };
  // A grid with filters is a view of the section, not a page to find: what it lists, the trait pages list.
  if (wantsGrid((k) => (typeof sp[k] === "string" ? (sp[k] as string) : null))) return { title, robots: { index: false, follow: true } };
  return { title, ...pageSeo(locale, `/browse/${kind}`) };
}

export default async function BrowsePage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { locale, kind } = await params;
  if (kind !== "movie" && kind !== "tv") notFound();
  setRequestLocale(locale);
  const t = await getTranslations("browse");
  const tr = await getTranslations();
  const sp = await searchParams;
  const get = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : null);
  // Anime has a section of its own: "?anime=1" (an old link, a typed address) opens its grid with the same filters,
  // as the home's "All" does, not this section's landing or a grid named "All series".
  if (get("anime") === "1") {
    const next = new URLSearchParams(entriesOf(sp).filter(([k]) => k !== "anime"));
    if (kind === "movie") next.set("kind", "movie");
    if (!wantsGrid((k) => next.get(k))) next.set("view", "all");
    redirect({ href: `/anime?${next}`, locale });
  }
  const [{ genres }, own, hubs] = await Promise.all([
    serverApi<{ genres: Genre[] }>(`/api/catalog/genres/${kind}`).catch(() => ({ genres: [] as Genre[] })),
    serverApi<{ genres: Genre[] }>(`/api/catalog/genres/${kind}?own=1`).catch(() => ({ genres: [] as Genre[] })),
    optional(serverApi<HubList>(`/api/catalog/hubs/${kind}`), null),
  ]);
  // An older genre link (a title's genre, a menu, a search tile) opens the genre's own page, where it has one.
  const linked = genreLinkOf(entriesOf(sp));
  if (linked && hubs?.genres.some((g) => g.value === linked.replace(/_/g, "-"))) permanentRedirect(localizedPath(locale, hubHref(kind, "genre", linked)));
  const title = kind === "tv" ? t("titleSeries") : t("titleMovies");

  if (!wantsGrid(get)) {
    return (
      <SectionLanding
        kind={kind}
        anime={false}
        title={title}
        allLabel={kind === "tv" ? t("allSeries") : t("allMovies")}
        base={`/browse/${kind}`}
        genres={genres}
        hubs={hubs}
      />
    );
  }

  const query = discoverQuery(kind, browseState(get, false));
  // The first page rendered on the server; without it the browser loads it (with its own error and Retry).
  const first = await optional(serverApi<Paged<TitleSummary>>(`/api/catalog/discover?${query}&page=1`), null);
  // A shelf's "All" page keeps its name and what it is for — the latter for a screen reader only:
  // no explanatory line on the screen.
  const shelf = shelfHeading(get("shelf"), (k) => tr(k as "rows.oneEvening"), genres, locale);
  return (
    <div className="page-x mx-auto max-w-media">
      <PageHeader back={{ href: `/browse/${kind}`, label: title }} title={shelf?.title ?? (kind === "tv" ? t("allSeries") : t("allMovies"))} />
      {shelf?.description && <p className="sr-only">{shelf.description}</p>}
      <Suspense>
        <BrowseView kind={kind} genres={own.genres.length ? own.genres : genres} hubs={hubs} initial={first ? { query, page: first } : undefined} />
      </Suspense>
    </div>
  );
}
