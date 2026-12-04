import type { PersonDetails, PersonSite } from "@lumovio/contracts";
import { clsx } from "clsx";
import { ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { cache } from "react";
import { Awards } from "@/components/title/Awards";
import { Artwork } from "@/components/media/Artwork";
import { BRAND_NAMES } from "@/components/media/BrandMark";
import { PersonCard } from "@/components/media/PersonCard";
import { PosterCard } from "@/components/media/PosterCard";
import { Row } from "@/components/media/Row";
import { Bio } from "@/components/person/Bio";
import { age, character, countGroups, GROUPS, type Group, groupsOf, knownFor, mainGroup, type RowCredit } from "@/components/person/credits";
import { Filmography } from "@/components/person/Filmography";
import { PersonMuteSlot } from "@/components/person/PersonMuteSlot";
import { ReportMistake } from "@/components/report/ReportMistake";
import { BelowFold } from "@/components/shell/BelowFold";
import { GLASS } from "@/components/ui/button-class";
import { Mark } from "@/components/ui/Mark";
import { PendingDetails } from "@/components/ui/PendingDetails";
import { commonsFile } from "@/lib/commons";
import { MaturityBlocked } from "@/components/title/MaturityBlocked";
import { Link } from "@/i18n/navigation";
import { ApiRequestError } from "@/lib/api";
import { OG_IMAGE } from "@/lib/brand";
import { formatDate, latinLang } from "@/lib/format";
import { BACKDROP_SIZES, backdropSrcSet, tmdbImage } from "@/lib/images";
import { optional } from "@/lib/optional";
import { personJsonLd } from "@/lib/json-ld";
import { canonicalLocale, localizedPath, ogBase, seoAlternates } from "@/lib/seo";
import { getMeState, serverApi } from "@/lib/server-api";
import { parseCodeSlug, parseSlugId } from "@/lib/address-read";
import { personHref, titleHref } from "@/lib/slug";

type Params = Promise<{ locale: string; slug: string }>;

/** A person by their code; an older address's TMDB id is read too, and the page moves to the code's address. */
const load = cache(async (slug: string): Promise<PersonDetails | "blocked" | null> => {
  const ref = parseCodeSlug(slug) ?? parseSlugId(slug);
  if (!ref) return null;
  try {
    return await serverApi<PersonDetails>(`/api/catalog/person/${ref}`);
  } catch (e) {
    if (e instanceof ApiRequestError && e.code === "maturity_blocked") return "blocked";
    // A code never issued or an id TMDB never had (404), one out of range (400): a 404 page, not "probably temporary".
    if (e instanceof ApiRequestError && (e.status === 404 || e.status === 400)) return null;
    throw e;
  }
});

/** TMDB's departments in the order of the `person.dept{n}` words (Search says a person's department with them too). */
const DEPTS = ["Acting", "Directing", "Writing", "Production", "Sound", "Camera", "Editing", "Art", "Visual Effects", "Costume & Make-Up", "Lighting", "Crew"];
// TMDB's decorations in biographies ("💥", "🏆") are left out.
const EMOJI = /\p{Extended_Pictographic}️?/gu;
/** The other sites without a logo of ours, as they write their names; the person's own site is its address. */
const SITE_NAMES: Partial<Record<PersonSite, string>> = { instagram: "Instagram", x: "X", tiktok: "TikTok", youtube: "YouTube", facebook: "Facebook" };
// "Elsewhere": quiet links that leave the site (↗), 44 px on a phone ("X" is that wide too) — the title page's
// "On other sites".
const LINK = "inline-flex min-h-8 items-center gap-1 text-body text-text-1 underline decoration-1 underline-offset-3 hover:decoration-2 max-sm:min-h-11 max-sm:min-w-11";

const known = (p: PersonDetails) => knownFor(p.credits, mainGroup(p, countGroups(p.credits)));

// A figure of the stage on glass (blurred over the art; a veil on a plain page).
const FIGURE = `flex min-w-32 flex-col gap-0.5 rounded-lg bg-(--glass) px-4 py-3 ${GLASS}`;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, slug } = await params;
  // Metadata only: a page that fails to load says so itself.
  const p = await optional(load(slug), null);
  if (!p) return {};
  // Closed to this profile (an adult performer for a guest): the same screen at every such address, not to be indexed — as a title's.
  // A guest is closed out only of what is marked for adults: its words.
  if (p === "blocked") return { title: (await getMeState()) === null ? (await getTranslations("titlePage"))("blockedGuestTitle") : (await getTranslations("title"))("maturityBlocked"), robots: { index: false } };
  // A link preview is landscape: a frame from what they are known for, else the brand image — not the
  // portrait photo, which a preview crops to a strip of face.
  const frame = tmdbImage(known(p).find((c) => c.backdropPath)?.backdropPath, "w1280");
  const path = personHref(p);
  const bio = p.biography?.replace(EMOJI, "").trim();
  // Without a biography, what they are known for: «Киану Ривз: «Матрица» (1999), «Джон Уик» (2014), …».
  const best = known(p)
    .slice(0, 4)
    .map((c) => `«${c.title}»${c.year ? ` (${c.year})` : ""}`)
    .join(", ");
  return {
    title: p.name,
    description: bio ? bio.slice(0, 200) : best ? `${p.name}: ${best}` : undefined,
    alternates: seoAlternates(locale, path),
    openGraph: { ...ogBase(locale, path), type: "profile", images: [frame ? { url: frame, width: 1280, height: 720 } : OG_IMAGE] },
    // A page with nothing to read — no photo, no biography, a single work — opens, but not for a search engine.
    ...(!p.profilePath && !p.photo && !bio && p.credits.length < 2 ? { robots: { index: false, follow: true } } : {}),
  };
}

/**
 * A person's page: it answers "what else is there with them".
 * At the top who they are, on a stage when one of their best-known works has a frame: the frame on the end side, as a
 * title's hero, their photo as a portrait (a circle under a band of the frame on a phone), what they do in words ("Actor ·
 * Producer · Director", "Actress" for a woman), the name, the birth date with the age and the place, and figures on
 * glass — how many works in each profession and over which years, their first award (a major one, else the most won). Without such a frame the
 * photo is a circle beside the name, as everywhere a person is. Then the biography in three lines with "More" (none
 * without one) and, for a signed-in profile, "Don't show in recommendations". Then "Known for", a shelf of the best-known titles in what they are known for (an actor's real
 * roles, the character under the poster), and the filmography, one profession at a time, by year. Last, the person on
 * other sites. A kids profile sees only the titles it may open; data TMDB gives only in English is marked `lang="en"`.
 */
export default async function PersonPage({ params }: { params: Params }) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();
  const p = await load(slug);
  if (p === null) notFound();
  // One address per person (lib/slug.ts personHref): an older one (TMDB's id, with a name, a merged code) goes there, for good.
  if (p !== "blocked" && `/person/${slug}` !== personHref(p)) permanentRedirect(localizedPath(locale, personHref(p)));
  if (p === "blocked") return <MaturityBlocked from={`/person/${slug}`} person />;

  const gender = p.gender ?? null;
  const counts = countGroups(p.credits);
  const main = mainGroup(p, counts);
  const best = knownFor(p.credits, main);
  const deptIndex = p.knownForDepartment ? DEPTS.indexOf(p.knownForDepartment) : -1;
  const word = (g: Group) =>
    g === "crew" ? (deptIndex >= 4 ? t(`person.dept${deptIndex}` as "person.dept0") : null) : t(`person.as_${g}`, { gender: gender ?? "other" });
  // What they do: what they are known for first, then the professions with two works or more, most first; "Other" and
  // "As themselves" are not a profession (a cinematographer's "Other" is said by their department: "Camera").
  const others = GROUPS.filter((g) => g !== main && g !== "crew" && g !== "self" && counts[g] >= 2).sort((a, b) => counts[b] - counts[a]);
  const professions = [...(main && main !== "self" ? [main] : []), ...others]
    .slice(0, 3)
    .map(word)
    .filter(Boolean);

  const today = new Date().toISOString().slice(0, 10);
  const years = age(p.birthday, p.deathday ?? today);
  const date = (iso: string) => formatDate(iso, locale, { dateStyle: "long" }) ?? iso;
  const bio = p.biography?.replace(EMOJI, "").replace(/[ \t]+\n/g, "\n").trim() || null;
  const lang = latinLang(p.name, locale);
  // The browser gets what the rows show: no overviews, backdrops or vote counts of up to 500 titles.
  const rows: RowCredit[] = p.credits.map((c) => ({
    id: c.id,
    kind: c.kind,
    tmdbId: c.tmdbId,
    code: c.code,
    title: c.title,
    year: c.year,
    releaseDate: c.releaseDate,
    posterPath: c.posterPath,
    isAnime: c.isAnime,
    imdbRating: c.imdbRating,
    tmdbRating: c.tmdbRating,
    lumovioScore: c.lumovioScore,
    role: c.role,
    as: c.as,
    jobs: c.jobs,
    departments: c.departments,
    characters: c.characters,
    episodes: c.episodes,
    seasons: c.seasons,
  }));
  // Under an actor's poster the character they played; under a director's the card's rating, year and type.
  const played = (c: PersonDetails["credits"][number]) => {
    const r = main === "acting" && c.characters?.[0] ? character(c.characters[0]) : null;
    return r?.name ? (r.voice ? t("person.voiceRole", { name: r.name }) : r.name) : undefined;
  };
  const links = p.links ?? [];
  const jsonLd = personJsonLd(p, localizedPath(canonicalLocale(locale), personHref(p)), bio);
  // A Wikimedia Commons photo where TMDB has none: Commons' own thumbnails. Its author and licence are in the picture's
  // tooltip — not a line on the page; the site's Credits page says where such photos come from.
  const commons = !p.profilePath && p.photo ? { ...p.photo, file: commonsFile(p.photo.path) } : null;
  const commonsTitle = commons ? [commons.author, commons.license, "Wikimedia Commons"].filter(Boolean).join(" · ") : undefined;
  // The stage's frame: from the best-known work that has one.
  const frame = best.find((c) => c.backdropPath)?.backdropPath ?? null;
  const photo = commons ? commons.file.thumb(500) : tmdbImage(p.profilePath, "h632");
  const photoSet = p.profilePath
    ? `${tmdbImage(p.profilePath, "w185")} 185w, ${tmdbImage(p.profilePath, "h632")} 421w`
    : commons
      ? `${commons.file.thumb(250)} 250w, ${commons.file.thumb(500)} 500w`
      : undefined;
  // The figures: works in each of their professions (what they are known for first) with the years they span, and the
  // first of their awards (the API puts the major ones first, then the most won) — its mark, its wins or nominations —
  // which leads to "Awards" below.
  // A series' year is its first season's (a guest role in 2008 counts from 1990), so the films' years where there are any.
  const span = (g: Group) => {
    const all = p.credits.filter((c) => c.year && groupsOf(c).includes(g));
    const films = all.filter((c) => c.kind === "movie");
    const ys = (films.length ? films : all).map((c) => c.year as number);
    if (!ys.length) return null;
    const [from, to] = [Math.min(...ys), Math.max(...ys)];
    return from === to ? String(from) : `${from}–${to}`;
  };
  const figures = [...(main && main !== "self" ? [main] : []), ...others]
    .slice(0, 3)
    .flatMap((g) => {
      const label = word(g);
      return label && counts[g] > 0 ? [{ key: g, value: counts[g], label: [label, span(g)].filter(Boolean).join(" · ") }] : [];
    });
  const award = p.awards?.[0];
  const stats = (figures.length > 0 || award) && (
    <div className="mt-5 flex flex-wrap gap-2.5 md:gap-3">
      {figures.map((f) => (
        <div key={f.key} className={FIGURE}>
          <span className="text-h2 font-bold tabular-nums text-text-1">{f.value}</span>
          <span className="text-body-s text-text-2">{f.label}</span>
        </div>
      ))}
      {award && (
        <a href="#awards" className={clsx(FIGURE, "transition-colors duration-base ease-base hover:bg-(--glass-hover)")}>
          <span className="flex h-8 items-center text-body font-semibold text-text-1">
            {award.picture ? <Mark logoPath={null} src={award.picture.url} logoTone={award.picture.tone} name={award.name} size="sm" /> : award.name}
          </span>
          <span className="text-body-s text-text-2">
            {award.wins > 0 ? t("awards.wins", { count: award.wins }) : t("awards.nominations", { count: award.nominations })}
          </span>
        </a>
      )}
    </div>
  );

  // Who they are: what they do, the name, the dates and the place, and the titles of theirs the profile has seen.
  const who = (
    <>
      {professions.length > 0 && <p className="text-body-s font-semibold text-text-2">{professions.join(" · ")}</p>}
      <h1 className={clsx("mt-1 text-balance text-text-1", frame ? "text-display" : "text-h1")} lang={lang}>
        {p.name}
      </h1>
      {/* The facts with " · " between them, the label of each for a screen reader; the place in the page's language
          where the catalog has it, else in English. */}
      {(p.birthday || p.deathday || p.placeOfBirth) && (
        <p className="mt-2 flex flex-wrap gap-x-2 text-body-s text-text-2 md:text-body">
          {(p.birthday || p.deathday) && (
            <span className={years !== null || p.placeOfBirth ? "after:ms-2 after:content-['·'_/_'']" : undefined}>
              {/* Each date whole on its line: "22 January / 2008" broke on a phone. */}
              {p.birthday && (
                <span className="whitespace-nowrap">
                  <span className="sr-only">{t("person.bornLabel")}: </span>
                  {date(p.birthday)}
                </span>
              )}
              {p.birthday && p.deathday && " – "}
              {p.deathday && (
                <span className="whitespace-nowrap">
                  <span className="sr-only">{t("person.diedLabel")}: </span>
                  {date(p.deathday)}
                </span>
              )}
            </span>
          )}
          {years !== null && <span className={p.placeOfBirth ? "after:ms-2 after:content-['·'_/_'']" : undefined}>{t("person.age", { count: years })}</span>}
          {p.placeOfBirth && (
            <span lang={latinLang(p.placeOfBirth, locale)}>
              <span className="sr-only">{t("person.placeLabel")}: </span>
              {p.placeOfBirth}
            </span>
          )}
        </p>
      )}
      {/* The person in the profile's own history: «In your history: Breaking Bad, Malcolm and 2 more». */}
      {p.seenIn && (
        <p className="mt-2 flex flex-wrap items-center gap-x-1.5 text-body-s text-text-2 md:text-body">
          <span>{t("personPage.seenIn")}:</span>
          {p.seenIn.titles.map((s, i, all) => (
            // Each name its own target: 44 px tall on a phone, 32 from a tablet.
            <span key={s.code} className="inline-flex items-center">
              <Link href={titleHref({ code: s.code, kind: "movie", tmdbId: 0, title: s.name })} className="inline-flex min-h-11 items-center font-semibold text-text-1 hover:underline md:min-h-8">
                {s.name}
              </Link>
              {i < all.length - 1 && ","}
            </span>
          ))}
          {p.seenIn.total > p.seenIn.titles.length && <span>{t("personPage.seenMore", { count: p.seenIn.total - p.seenIn.titles.length })}</span>}
        </p>
      )}
    </>
  );

  return (
    <div className={clsx("flex flex-col gap-10 md:gap-12", !frame && "pt-20 md:pt-28")}>
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: JSON-LD structured data */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      {frame ? (
        <>
          {/* The stage: the frame on the end side from md on a screen no taller than 5:4 (a band under the header
              otherwise), the portrait and the words on the stage before it, the figures on glass under the name. */}
          <header data-hero="" className="stage relative isolate -mt-16 overflow-hidden bg-stage">
            <div className="absolute inset-x-0 top-16 -z-20 aspect-2/1 overflow-hidden art-band:sm:aspect-video art-over:inset-x-auto art-over:end-0 art-over:top-0 art-over:aspect-video art-over:w-4/5 art-over:mask-b-from-75% art-over:ltr:mask-l-from-70% art-over:rtl:mask-r-from-70%">
              <img src={tmdbImage(frame, "w1280") ?? undefined} srcSet={backdropSrcSet(frame)} sizes={BACKDROP_SIZES} alt="" fetchPriority="high" className="size-full object-cover object-[50%_20%] opacity-80" />
              <div aria-hidden className="absolute inset-x-0 bottom-0 h-1/2 bg-linear-to-t from-stage to-transparent art-over:hidden" />
            </div>
            <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-40 bg-linear-to-b from-stage/70 to-transparent art-band:hidden" />
            <div aria-hidden className="absolute inset-0 -z-10 bg-linear-to-r from-stage/92 via-stage/55 via-45% to-transparent to-75% art-band:hidden rtl:bg-linear-to-l" />
            <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-[60%] bg-linear-to-t from-stage via-stage/70 to-transparent art-band:hidden" />
            <div className="page-x mx-auto w-full max-w-media pt-[calc(4rem+50vw-3.5rem)] pb-2 art-band:sm:pt-[calc(4rem+56.25vw-3.5rem)] art-over:flex art-over:min-h-[min(80svh,46rem)] art-over:items-end art-over:pt-40 art-over:pb-12">
              <div className="flex animate-fade-up flex-col items-start gap-4 art-over:flex-row art-over:items-end art-over:gap-8">
                {photo && (
                  <div title={commonsTitle} className="shrink-0">{/* ui-lint-ignore title-attr: an extra the Credits page covers, not a name */}
                    <img
                      src={photo}
                      srcSet={photoSet}
                      sizes="(min-width: 48rem) and (min-aspect-ratio: 5/4) 200px, 112px"
                      alt={p.name}
                      fetchPriority="high"
                      className="size-28 rounded-full bg-surface-2 object-cover ring-3 ring-stage art-over:h-67 art-over:w-50 art-over:rounded-lg art-over:shadow-float art-over:ring-0"
                    />
                  </div>
                )}
                <div className="min-w-0">
                  {who}
                  {stats}
                </div>
              </div>
            </div>
          </header>
          {(bio || p.pending || p.id > 0) && (
            <div className="page-x mx-auto w-full max-w-media">
              <div className="max-w-160">
                {bio && <Bio text={bio} />}
                {p.id > 0 && <PersonMuteSlot id={p.id} name={p.name} />}
                {p.pending && (
                  <div className={bio ? "mt-2" : undefined}>
                    {/* The catalog is loading the rest: the page asks again by itself. */}
                    <PendingDetails />
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      ) : (
        // Who: the circle and the name side by side, the biography under them on a phone and beside the circle from md.
        <header className="page-x mx-auto grid w-full max-w-media grid-cols-[7rem_minmax(0,1fr)] items-center gap-x-5 md:grid-cols-[10rem_minmax(0,1fr)] md:grid-rows-[auto_1fr] md:items-start md:gap-x-8 xl:grid-cols-[12rem_minmax(0,1fr)] xl:gap-x-10">
          <div title={commonsTitle} className="w-full md:row-span-2">{/* ui-lint-ignore title-attr: an extra the Credits page covers, not a name */}
            <Artwork
              shape="person"
              src={commons ? commons.file.thumb(250) : tmdbImage(p.profilePath, "w185")}
              srcSet={
                p.profilePath
                  ? `${tmdbImage(p.profilePath, "w185")} 185w, ${tmdbImage(p.profilePath, "h632")} 421w`
                  : commons
                    ? `${commons.file.thumb(250)} 250w, ${commons.file.thumb(500)} 500w`
                    : undefined
              }
              sizes="(min-width: 1280px) 192px, (min-width: 768px) 160px, 112px"
              alt={p.name}
              placeholder="person"
              priority
              className="w-full"
            />
          </div>
          {/* Without a biography the name stands by the circle's middle, as it does on a phone. */}
          <div className={clsx("min-w-0", !bio && "md:row-span-2 md:self-center")}>
            {who}
            {stats}
            {!bio && p.id > 0 && <PersonMuteSlot id={p.id} name={p.name} />}
          </div>
          {bio && (
            <div className="col-span-2 mt-4 min-w-0 md:col-span-1 md:col-start-2">
              <Bio text={bio} />
              {p.id > 0 && <PersonMuteSlot id={p.id} name={p.name} />}
            </div>
          )}
          {p.pending && (
            <div className={clsx("col-span-2 min-w-0 md:col-span-1 md:col-start-2", bio ? "mt-2" : "mt-4")}>
              {/* The catalog is loading the rest: the page asks again by itself. */}
              <PendingDetails />
            </div>
          )}
        </header>
      )}
      {best.length >= 3 && (
        <Row title={t("person.knownFor")} id="known">
          {best.map((c, i) => (
            <PosterCard key={c.id} title={c} subtitle={played(c)} priority={i < 6} />
          ))}
        </Row>
      )}
      <BelowFold>
        <div className="mx-auto w-full max-w-media">
          <Filmography credits={rows} main={main} gender={gender} />
        </div>
        <div className="mx-auto w-full max-w-media">
          <Awards awards={p.awards} of="person" />
        </div>
        {/* People with three or more titles in common: from one person to the others they make films with. */}
        {(p.colleagues?.length ?? 0) >= 3 && (
          <Row title={t("personPage.colleagues")} id="colleagues" kind="person">
            {p.colleagues!.map((c) => (
              <PersonCard key={c.code ?? c.id} person={c} subtitle={t("personPage.sharedWorks", { count: c.shared })} />
            ))}
          </Row>
        )}
        {links.length > 0 && (
          <section aria-labelledby="elsewhere-h" className="page-x mx-auto w-full max-w-media">
            <h2 id="elsewhere-h" className="text-h2 text-text-1">
              {t("title.externalLinks")}
            </h2>
            <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
              {links.map((l) => (
                <li key={l.url}>
                  <a href={l.url} target="_blank" rel="noreferrer noopener" className={LINK}>
                    {l.site === "homepage" ? host(l.url) : (SITE_NAMES[l.site] ?? BRAND_NAMES[l.site as keyof typeof BRAND_NAMES])}
                    <ExternalLink aria-hidden className="size-4" />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
        {p.code && (
          <div className="page-x mx-auto w-full max-w-media">
            <ReportMistake kind="person" code={p.code} name={p.name} />
          </div>
        )}
      </BelowFold>
    </div>
  );
}

/** A site by its address, as the title page names a title's own site ("hanazawa-kana.com"). */
function host(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
