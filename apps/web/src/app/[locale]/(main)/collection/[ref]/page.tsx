import type { FilmSeriesPage } from "@lumovio/contracts";
import { notFound, permanentRedirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { cache } from "react";
import { CollectionParts } from "@/components/collection/CollectionParts";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { ExpandableText } from "@/components/title/ExpandableText";
import { parseCodeSlug } from "@/lib/address-read";
import { collectionHref } from "@/lib/hub-href";
import { breadcrumbJsonLd, collectionPageJsonLd } from "@/lib/json-ld";
import { ApiRequestError } from "@/lib/api";
import { canonicalLocale, localizedPath, ogBase, seoAlternatesAmong } from "@/lib/seo";
import { serverApi } from "@/lib/server-api";
import { titleHref } from "@/lib/slug";
import { tmdbImage } from "@/lib/images";

type Params = Promise<{ locale: string; ref: string }>;

/** The series' answer, asked once for the head and the body. */
const seriesOf = cache(async (ref: string): Promise<FilmSeriesPage | null> => {
  const code = parseCodeSlug(ref);
  if (!code) return null;
  return pageOrNull(serverApi<FilmSeriesPage>(`/api/catalog/collection/${code}`));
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


const pathIn = (s: FilmSeriesPage) => (l: string) => collectionHref({ code: s.code, name: s.names[l] ?? s.names.en ?? s.name });

type T = Awaited<ReturnType<typeof getTranslations>>;

/**
 * The facts under the name: a film series' "8 films · 2001–2011"; a franchise's or a universe's what it is, then its
 * films and series: "Franchise · 12 films · 6 series · 1977–2026".
 */
function factsOf(s: FilmSeriesPage, t: T): string[] {
  const years = s.years.from && s.years.to && s.years.from !== s.years.to ? t("filmSeries.years", { from: s.years.from, to: s.years.to }) : s.years.from ? String(s.years.from) : null;
  if (!s.kind || s.kind === "series") return [t("filmSeries.parts", { count: s.parts.length }), years].filter((x): x is string => Boolean(x));
  const films = s.counts?.films ?? s.parts.filter((p) => p.kind === "movie").length;
  const series = s.counts?.series ?? s.parts.filter((p) => p.kind === "tv").length;
  return [t(`franchise.${s.kind}`), films ? t("filmSeries.parts", { count: films }) : null, series ? t("franchise.series", { count: series }) : null, years].filter(
    (x): x is string => Boolean(x),
  );
}

export async function generateMetadata({ params }: { params: Params }) {
  const { locale, ref } = await params;
  const s = await seriesOf(ref);
  if (!s) return {};
  const t = await getTranslations();
  const description = s.overview ?? factsOf(s, t).join(" · ");
  const path = pathIn(s)(canonicalLocale(locale));
  return {
    title: s.name,
    description: description.slice(0, 200),
    alternates: seoAlternatesAmong(locale, pathIn(s), s.languages),
    openGraph: { ...ogBase(locale, path), ...(s.backdropPath ? { images: [tmdbImage(s.backdropPath, "w1280")!] } : {}) },
    // A series named in another language only, or with fewer than two parts to show: open, but not for the index.
    ...(s.index ? {} : { robots: { index: false, follow: true } }),
  };
}

/**
 * A film series, a franchise or a universe: its parts in the order they came out or, where it has one, in the story's,
 * to watch them in order.
 */
export default async function FilmSeriesRoute({ params, searchParams }: { params: Params; searchParams: Promise<{ order?: string }> }) {
  const { locale, ref } = await params;
  setRequestLocale(locale);
  const s = await seriesOf(ref);
  if (!s) notFound();
  // One address per series and language: a merged code or another name moves to it.
  const own = collectionHref({ code: s.code, name: s.name });
  // The address goes out encoded: a name in Cyrillic can't stand in a Location header as it is.
  // The story's order goes along: a link to it with an old name still opens it.
  if (decodeURIComponent(ref) !== own.slice("/collection/".length)) {
    const story = (await searchParams).order === "story" ? "?order=story" : "";
    permanentRedirect(`${encodeURI(localizedPath(locale, own))}${story}`);
  }
  const t = await getTranslations();
  const facts = factsOf(s, t);
  const canonical = localizedPath(canonicalLocale(locale), own);
  const ld = [
    collectionPageJsonLd(
      s.name,
      canonical,
      s.parts.map((p) => ({ name: p.title, path: localizedPath(canonicalLocale(locale), titleHref(p)) })),
      true,
      s.overview ?? undefined,
    ),
    breadcrumbJsonLd([
      { name: "Lumovio", path: localizedPath(canonicalLocale(locale), "/") },
      { name: t("browse.titleMovies"), path: localizedPath(canonicalLocale(locale), "/browse/movie") },
      { name: s.name, path: canonical },
    ]),
  ];
  return (
    <div className="page-x mx-auto max-w-media">
      <PageHeader
        back={{ href: "/browse/movie", label: t("browse.titleMovies") }}
        title={s.name}
        description={
          <span className="tabular-nums">
            {facts.map((f, i) => (
              <span key={f}>
                {i > 0 && <span aria-hidden> · </span>}
                {f}
              </span>
            ))}
          </span>
        }
      />
      {s.overview && (
        <div className="-mt-2 mb-8 max-w-measure">
          <ExpandableText text={s.overview} lines={3} label={t("titlePage.readOverview")} className="text-body text-text-2" />
        </div>
      )}
      {s.parts.length === 0 ? (
        <EmptyState title={t("filmSeries.empty")} />
      ) : (
        <CollectionParts parts={s.parts} hasStory={Boolean(s.hasStory)} />
      )}
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: JSON-LD structured data */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
    </div>
  );
}
