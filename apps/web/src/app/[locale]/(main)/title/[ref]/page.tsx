import type { MoreBy, TitleDetails, TitleV2 } from "@lumovio/contracts";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { cache } from "react";
import { BelowFold } from "@/components/shell/BelowFold";
import { ServiceUnavailable } from "@/components/shell/ServiceUnavailable";
import { collectionName, notOutYet, titleCore, utcToday } from "@/components/title/core";
import { MaturityBlocked } from "@/components/title/MaturityBlocked";
import { OwnTitle } from "@/components/title/OwnTitle";
import { OpenedSignal } from "@/components/title/OpenedSignal";
import { Availability, PeopleRows, RatingsSection, RelatedShelves, SeasonBrowser, Soundtrack, VideoShelf } from "@/components/title/parts";
import { SectionArrival } from "@/components/title/SectionArrival";
import { Awards } from "@/components/title/Awards";
import { TitleChanges } from "@/components/title/TitleChanges";
import { TitleFacts } from "@/components/title/TitleFacts";
import { TitleHero } from "@/components/title/TitleHero";
import { TitleUnavailable } from "@/components/title/TitleUnavailable";
import { ApiRequestError } from "@/lib/api";
import { OG_IMAGE } from "@/lib/brand";
import { tmdbImage } from "@/lib/images";
import { meFailure } from "@/lib/me-state";
import { optional } from "@/lib/optional";
import { breadcrumbJsonLd, ownTitleJsonLd, titleJsonLd } from "@/lib/json-ld";
import { sectionHref, titleSection } from "@/lib/hub-href";
import { seoDescription, seoTitle, type TitleFactsForSeo } from "@/lib/title-seo";
import { canonicalLocale, localizedPath, ogBase, seoAlternatesIn } from "@/lib/seo";
import { getMeState, serverApi } from "@/lib/server-api";
import { parseCodeSlug } from "@/lib/address-read";
import { titleHref, titleKey } from "@/lib/slug";
import { codeTitleHref } from "@/lib/v2-cards";

type Params = Promise<{ locale: string; ref: string }>;

/**
 * A title's address in a language: its code, and its name there in the slug (links and the canonical are the same
 * address). The page's own language uses the name it shows; the others the title's name there.
 */
const titlePath = (d: TitleDetails, own: string, l: string) => titleHref(d, l === own ? d.title : (d.localTitles?.[l as "en"] ?? d.title));
type Search = Promise<Record<string, string | string[] | undefined>>;

/** A section's place under the sticky header when a link brings it up. */
const SECTION = "scroll-mt-24";

const safeDecode = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

// One request per render for the metadata and the page (a tab switch renders the page again).
const load = cache(async (ref: string): Promise<TitleDetails | "blocked" | "unavailable" | null> => {
  const code = parseCodeSlug(ref);
  if (!code) return null;
  try {
    return await serverApi<TitleDetails>(`/api/catalog/title/${code}`);
  } catch (e) {
    if (e instanceof ApiRequestError && e.code === "maturity_blocked") return "blocked";
    // Hidden at a rights holder's request (Admin → Catalog): the same for everyone.
    if (e instanceof ApiRequestError && e.code === "title_unavailable") return "unavailable";
    // A code never issued (404) is a 404 page, not "probably temporary".
    if (e instanceof ApiRequestError && (e.status === 404 || e.status === 400)) return null;
    throw e;
  }
});

/**
 * A title the catalog knows from its own sources only (no TMDB's key): the code route's page, or null. Read only when
 * the older route has no such title.
 */
const loadOwn = cache(async (ref: string): Promise<TitleV2 | null> => {
  const code = parseCodeSlug(ref);
  if (!code) return null;
  try {
    return await serverApi<TitleV2>(`/api/v2/title/${code}`);
  } catch (e) {
    if (e instanceof ApiRequestError && (e.status === 404 || e.status === 400)) return null;
    throw e;
  }
});

/** Such a title's page is worth an index with a picture and an overview (as the sitemap lists it). */
const ownIndexed = (o: TitleV2) => Boolean((o.posterPath || o.backdropPath) && o.overview);
const ownPath = (o: TitleV2, l: string) => codeTitleHref(o.id, o.localTitles[l] ?? o.title);

/** What a search result says of a title (lib/title-seo.ts), from either answer. */
const factsOf = (d: TitleDetails): TitleFactsForSeo => ({
  name: d.title,
  year: d.year,
  kind: d.kind,
  isAnime: d.isAnime,
  genres: d.genres.map((g) => g.name),
  countries: d.countries,
  directors: d.crew.filter((c) => c.job === "Director").map((c) => c.name),
  creators: d.creators.map((c) => c.name),
  cast: d.cast.map((c) => c.name),
  awards: d.awards,
  basedOn: d.basedOn,
  overview: d.overview,
});
const ownFactsOf = (o: TitleV2): TitleFactsForSeo => ({
  name: o.title,
  year: o.year,
  kind: o.kind,
  isAnime: o.isAnime,
  genres: o.genreNames.map((g) => g.name),
  countries: o.countries,
  directors: o.crew.filter((c) => c.job === "Director").map((c) => c.name),
  creators: o.creators.map((c) => c.name),
  cast: o.cast.map((c) => c.name),
  overview: o.overview,
});

/** The trail a title's page is on: the home, its section (films, series, anime), the title. */
async function trailOf(t: { kind: TitleDetails["kind"]; isAnime: boolean; title: string }, locale: string, path: string) {
  const tb = await getTranslations("browse");
  const section = titleSection(t);
  const own = canonicalLocale(locale);
  return breadcrumbJsonLd([
    { name: "Lumovio", path: localizedPath(own, "/") },
    { name: section === "anime" ? tb("titleAnime") : section === "tv" ? tb("titleSeries") : tb("titleMovies"), path: localizedPath(own, sectionHref(section)) },
    { name: t.title, path },
  ]);
}

/** JSON-LD in a page: `<` written as its escape, so no text closes the script. */
const ldScript = (ld: unknown) => (
  // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON-LD structured data
  <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
);

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, ref } = await params;
  // Metadata only: a page that fails to load says so itself.
  const d = await optional(load(ref), null);
  if (!d) {
    const o = await optional(loadOwn(ref), null);
    if (!o) return {};
    const title = await seoTitle(ownFactsOf(o));
    return {
      title,
      description: await seoDescription(ownFactsOf(o), locale),
      alternates: seoAlternatesIn(locale, (l) => ownPath(o, l)),
      openGraph: { ...ogBase(locale, ownPath(o, canonicalLocale(locale))), title, images: [OG_IMAGE] },
      ...(ownIndexed(o) ? {} : { robots: { index: false, follow: true } }),
    };
  }
  // A title closed to this profile isn't named in the tab either.
  // A guest is closed out only of what is marked for adults: its words.
  if (d === "blocked") return { title: (await getMeState()) === null ? (await getTranslations("titlePage"))("blockedGuestTitle") : (await getTranslations("title"))("maturityBlocked"), robots: { index: false } };
  if (d === "unavailable") return { title: (await getTranslations("titlePage"))("unavailableTitle"), robots: { index: false } };
  // A link preview is landscape: the backdrop, else the brand image — a poster would be cropped to a strip.
  const image = tmdbImage(d.backdropPath, "w1280");
  const title = await seoTitle(factsOf(d));
  const description = await seoDescription(factsOf(d), locale);
  // The canonical address carries the name in the page's language, as every link to it does; another slug redirects.
  const own = canonicalLocale(locale);
  const path = titlePath(d, locale, own);
  return {
    title,
    description,
    alternates: seoAlternatesIn(locale, (l) => titlePath(d, locale, l)),
    // A title of the own sources only (no TMDB's key) is worth an index with a picture and an overview.
    ...(d.tmdbId === 0 && !((d.posterPath || d.backdropPath) && d.overview) ? { robots: { index: false, follow: true } } : {}),
    openGraph: {
      ...ogBase(locale, path),
      title,
      description,
      type: d.kind === "movie" ? "video.movie" : "video.tv_show",
      images: [image ? { url: image, width: 1280, height: 720 } : OG_IMAGE],
    },
  };
}

/**
 * A title's page: one page to scroll, as Apple TV's and the TV's —
 * no tabs to guess at. The hero decides and starts; under it what starting needs — a series' episodes, then where to
 * watch it (the main button's own choices: the audio, the cut, the quality) — then the trailer and the videos, what is
 * like it, who made it and who is in it, and the reference at the foot: the ratings in full, the details, the
 * soundtrack. Sections without anything to show aren't there.
 */
export default async function TitlePage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { locale, ref } = await params;
  const query = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations("title");
  let d: Awaited<ReturnType<typeof load>>;
  try {
    d = await load(ref);
  } catch (e) {
    // The API not answering a signed-in person is "temporarily unavailable" with Retry, not the error page.
    if (meFailure(e) === "unavailable" && (await getMeState()) === "unavailable") {
      return (
        <ServiceUnavailable variant="page" />
      );
    }
    throw e;
  }
  if (d === null) {
    // A title of the own sources only: its own page, at its address in the page's language.
    const o = await loadOwn(ref);
    if (!o) notFound();
    const path = ownPath(o, locale);
    if (`/title/${safeDecode(ref)}` !== path) permanentRedirect(encodeURI(localizedPath(locale, path)));
    const own = canonicalLocale(locale);
    const canonicalPath = localizedPath(own, ownPath(o, own));
    return (
      <>
        {ldScript([ownTitleJsonLd(o, canonicalPath, own), await trailOf(o, locale, canonicalPath)])}
        <OwnTitle t={o} />
      </>
    );
  }
  if (d === "blocked") return <MaturityBlocked from={`/title/${ref}`} />;
  if (d === "unavailable") return <TitleUnavailable />;
  // "More by …" (the director's or creator's other titles), from a cache.
  const moreByLoad = optional(serverApi<MoreBy | null>(`/api/catalog/title/${d.kind}/${titleKey(d)}/more-by`), null);
  // One address per title and language: a merged code, an old or foreign slug (or none) goes to the one with its own
  // code and name, for good, with the whole query (a section to open).
  const canonical = titleHref(d);
  if (`/title/${safeDecode(ref)}` !== canonical) {
    const q = new URLSearchParams(Object.entries(query).flatMap(([k, v]) => (v === undefined ? [] : (Array.isArray(v) ? v : [v]).map((x) => [k, x])))).toString();
    // The name may be Cyrillic: the Location header takes it percent-encoded.
    permanentRedirect(`${encodeURI(localizedPath(locale, canonical))}${q ? `?${q}` : ""}`);
  }

  const canonicalPath = localizedPath(canonicalLocale(locale), canonical);
  const jsonLd = [titleJsonLd(d, canonicalPath, canonicalLocale(locale)), await trailOf(d, locale, canonicalPath)];
  const core = titleCore(d, locale.slice(0, 2));

  return (
    <article>
      {ldScript(jsonLd)}
      <TitleHero details={d} core={core} />
      <OpenedSignal titleId={d.id} />
      {/* The catalog is loading the title's details: the page asks again and shows them as they come. */}
      <SectionArrival />
      <div className="mx-auto flex max-w-media flex-col gap-8 pt-8 pb-10 md:gap-12 md:pt-10">
        {d.kind === "tv" && d.seasons.length > 0 && <SeasonBrowser title={core} />}
        <section id="watch" aria-labelledby="watch-h" className={`page-x ${SECTION}`}>
          <h2 id="watch-h" className="mb-3 text-h2 text-text-1 md:mb-4">
            {t("availability")}
          </h2>
          <Availability title={core} />
        </section>
        <BelowFold>
          <TitleLower d={d} locale={locale} moreByLoad={moreByLoad} />
        </BelowFold>
      </div>
    </article>
  );
}

/** The page under its first screen; the hero doesn't wait for "More by …". */
async function TitleLower({ d, locale, moreByLoad }: { d: TitleDetails; locale: string; moreByLoad: Promise<MoreBy | null> }) {
  // The collection without TMDB's "(Collection)" and without this title.
  const collection = d.collection
    ? {
        name: collectionName(d.collection.name),
        code: d.collection.code,
        parts: d.collection.parts.filter((p) => p.id !== d.id),
        all: d.collection.parts,
        currentId: d.id,
        // The series' own picture; without one, the first other part's.
        backdropPath: d.collection.backdropPath ?? d.collection.parts.find((p) => p.id !== d.id && p.backdropPath)?.backdropPath ?? null,
      }
    : null;
  const franchise = d.franchise ? { data: d.franchise, currentId: d.id } : null;
  // Each title once on the page: what the collection and the franchise show isn't repeated in the recommendations.
  const shown = new Set([d.id, ...(collection?.parts.map((p) => p.id) ?? []), ...(d.franchise?.parts.map((p) => p.id) ?? [])]);
  const related = d.related.filter((p) => !shown.has(p.id));
  const relatedOther = d.relatedOther.filter((p) => !shown.has(p.id));
  const moreBy = await moreByLoad;
  const anyRelated = related.length > 0 || relatedOther.length > 0 || (collection && collection.parts.length > 0) || franchise !== null || (moreBy?.items.length ?? 0) > 0;
  return (
    <>
      {d.videos.length > 0 && (
        <div id="videos" className={SECTION}>
          <VideoShelf videos={d.videos} title={d.title} />
        </div>
      )}
      {anyRelated && (
        <div id="related" className={SECTION}>
          <RelatedShelves collection={collection} franchise={franchise} relations={d.relations} related={related} relatedOther={relatedOther} moreBy={moreBy} />
        </div>
      )}
      {(d.cast.length > 0 || d.crew.length > 0 || d.creators.length > 0) && (
        <div id="people" className={SECTION}>
          <PeopleRows cast={d.cast} crew={d.crew} creators={d.creators} />
        </div>
      )}
      {/* No ratings for a title not out yet (as in the hero). */}
      {!notOutYet(d, utcToday()) && <RatingsSection kind={d.kind} tmdbId={titleKey(d)} tmdbRating={d.tmdbRating} tmdbVotes={d.tmdbVotes} />}
      <Awards awards={d.awards} of="title" />
      <TitleFacts details={d} locale={locale} />
      <div className="page-x">
        <Soundtrack kind={d.kind} tmdbId={titleKey(d)} searchQuery={`${d.originalTitle ?? d.title} soundtrack`} />
      </div>
      <TitleChanges details={d} locale={locale} />
    </>
  );
}
