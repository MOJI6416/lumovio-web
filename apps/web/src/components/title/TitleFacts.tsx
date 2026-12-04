import type { BasedOnWork, LogoTone, MediaKind, MoneyFact, TitleDetails } from "@lumovio/contracts";
import { getTranslations } from "next-intl/server";
import { Fragment, type ReactNode } from "react";
import { LinkChip } from "@/components/ui/Chip";
import { Link } from "@/i18n/navigation";
import { companyHref, hubHref, titleSection } from "@/lib/hub-href";
import { capitalize, formatDate, formatRuntime, languageName, regionName } from "@/lib/format";
import { cn } from "@/components/ui/cn";
import { Flag } from "@/components/ui/Flag";
import { Mark } from "@/components/ui/Mark";
import { personHref, titleHref } from "@/lib/slug";
import { CompanyPeek } from "./CompanyPeek";
import { ExternalLinks, FactsInfo } from "./parts";
import { SiteTile } from "./SiteTile";
import { titleKey } from "@/lib/slug";

// TMDB's statuses, said in the interface language.
const STATUSES = ["Rumored", "Planned", "In Production", "Post Production", "Released", "Canceled", "Returning Series", "Ended", "Pilot"];

// The source under a figure: a quiet link (no ↗), as a source's credit; 44 px tall on a phone.
const SOURCE_LINK = "inline-flex min-h-6 items-center underline-offset-3 hover:underline focus-visible:underline max-sm:min-h-11 max-sm:min-w-11";

// A tile of the details: a card of `--surface-1` with its label over what it says.
const TILE = "flex min-w-0 flex-col gap-1 rounded-lg bg-surface-1 px-4 py-3.5 md:px-5 md:py-4";
const LABEL = "text-body-s text-text-2";
// A tile that is a link as a whole (a studio, a network): lighter under the pointer.
const TILE_LINK = "transition-colors duration-base ease-base hover:bg-surface-2";
// A genre or a theme without a page of its own: the pill of the links beside it, without their chevron.
const PLAIN_CHIP = "inline-flex h-9 items-center whitespace-nowrap rounded-full bg-text-1/7 px-3.5 text-body-s font-semibold text-text-1";

type Company = { key: string; name: string; logoPath: string | null; logoTone?: LogoTone | null; href: string | null; peek?: string };
const hasMark = (c: { logoPath: string | null; logoTone?: LogoTone | null }) => Boolean(c.logoPath && c.logoTone);

// Studios or networks: a tile with a row for each — its mark on a box of its own, its name beside it; the row is the
// company's page where it has one (the window of its best-known titles under a mouse, ./CompanyPeek), 44 px tall at
// least.
const companies = (label: string, items: Company[], kind: MediaKind) => (
  <div className={cn(TILE, "gap-2")}>
    <span className={LABEL}>{label}</span>
    {items.map((x) => {
      const row = (
        <>
          {hasMark(x) && (
            <span aria-hidden className="grid h-11 w-16 shrink-0 place-items-center rounded-sm bg-text-1/6">
              <Mark logoPath={x.logoPath} logoTone={x.logoTone} name={x.name} size="sm" decorative className="max-w-12" />
            </span>
          )}
          <span className="min-w-0 text-body font-semibold text-text-1">{x.name}</span>
        </>
      );
      const cls = "-mx-2 flex min-h-11 items-center gap-3 rounded-md px-2 py-0.5";
      return x.href && x.peek ? (
        <CompanyPeek key={x.key} href={x.href} code={x.peek} kind={kind} className={cn(cls, TILE_LINK)}>
          {row}
        </CompanyPeek>
      ) : x.href ? (
        <Link key={x.key} href={x.href} className={cn(cls, TILE_LINK)}>
          {row}
        </Link>
      ) : (
        <span key={x.key} className={cls}>
          {row}
        </span>
      );
    })}
  </div>
);

/**
 * "Details" (the reference at the foot of the page, not a tab): what the hero doesn't say, on tiles. First its figures
 * — how long it runs (a series' episodes and seasons), when it came out (a series' status under the date), a film's
 * budget and box office with bars that compare them; then tiles of the rest — the genres as pills to their pages, the
 * studios and networks by their marks, the languages, countries with their flags, the numbering of the episodes, what
 * it is based on, and its themes. Last, "Elsewhere": the title on other sites as tiles of their logos (TMDB, IMDb,
 * Wikidata, its own site, Letterboxd, Kinopoisk…). A genre, country or theme with too few titles to be worth a page is
 * not a link. The data's sources are credited on the site's Credits page, not here. The ratings, the people and the
 * soundtrack are sections of their own on the page.
 */
export async function TitleFacts({ details: d, locale }: { details: TitleDetails; locale: string }) {
  const ta = await getTranslations();
  const t = await getTranslations("title");
  const tp = await getTranslations("titlePage");
  const tb = await getTranslations("browse");
  const tc = await getTranslations("common");
  // The title's traits with their pages (its section's: anime has its own); an older answer without them links the grid.
  const traits = d.traits;
  const section = traits?.section ?? titleSection(d);
  const hubOf = (key: string | undefined) => (key ? traits?.genres.find((g) => g.key === key) : undefined);
  const genreHref = (g: { id: number; key?: string }) => {
    const own = hubOf(g.key);
    if (own) return own.hub ? hubHref(section, "genre", own.key) : null;
    return traits ? null : `/browse/${d.kind}?genres=${g.id}`;
  };
  // Pills to their pages (a chevron says they lead somewhere); one without a page is the same pill without it.
  const chips = (items: { key: string; name: string; href: string | null }[]) => (
    <span className="flex flex-wrap gap-x-2 gap-y-2 max-sm:gap-y-0">
      {items.map((x) =>
        x.href ? (
          <LinkChip key={x.key} href={x.href}>
            {x.name}
          </LinkChip>
        ) : (
          <span key={x.key} className={cn(PLAIN_CHIP, "max-sm:my-1")}>
            {x.name}
          </span>
        ),
      )}
    </span>
  );
  // Names as links that wrap (countries): a list, not running text — underlined only under the pointer; each its own
  // target, 44 px tall on a phone and 32 from a tablet.
  const traitLinks = (items: { key: string; name: string; href: string | null; lead?: ReactNode }[]) => (
    <span className="flex flex-wrap justify-end gap-x-1">
      {items.map((x, i) => (
        <span key={x.key} className="inline-flex items-center whitespace-nowrap">
          {x.href ? (
            <Link href={x.href} className="inline-flex min-h-11 items-center gap-1.5 underline-offset-3 hover:underline md:min-h-8">
              {x.lead}
              {x.name}
            </Link>
          ) : (
            <span className="inline-flex min-h-11 items-center gap-1.5 md:min-h-8">
              {x.lead}
              {x.name}
            </span>
          )}
          {i < items.length - 1 && ","}
        </span>
      ))}
    </span>
  );

  // The figures: a label, the figure, what it is as of, and a film's money as bars of one scale.
  const figures: { key: string; label: string; value: ReactNode; sub?: ReactNode; bar?: ReactNode }[] = [];
  const runtime = formatRuntime(d.runtime, (k, v) => ta(k as "common.minutes", v));
  if (d.kind === "movie" && runtime) figures.push({ key: "runtime", label: tb("runtime"), value: runtime });
  if (d.kind === "tv" && d.numberOfEpisodes)
    figures.push({
      key: "episodes",
      label: tp("episodeCount"),
      value: tc("episodes", { count: d.numberOfEpisodes }),
      sub: d.numberOfSeasons ? tc("seasons", { count: d.numberOfSeasons }) : undefined,
    });
  // TMDB's status, said in the interface language: a series' always, a film's only before it is out.
  const status = d.status ? (STATUSES.includes(d.status) ? tp(`status_${d.status.replace(/ /g, "")}` as "status_Released") : <span lang="en">{d.status}</span>) : null;
  const showStatus = status && (d.kind === "tv" || d.status !== "Released");
  if (d.releaseDate)
    figures.push({
      key: "date",
      label: d.kind === "movie" ? t("released") : t("firstAired"),
      value: formatDate(d.releaseDate, locale, { dateStyle: "long" }),
      sub: showStatus ? status : undefined,
    });
  else if (showStatus) figures.push({ key: "status", label: t("status"), value: status });
  // A series' runtime is an episode's, after its dates.
  if (d.kind === "tv" && runtime) figures.push({ key: "runtime", label: tb("runtime"), value: runtime });
  // A film's money in its own currency, short in the page's language («160 млн $», «$160M»), the year it is as of under
  // it; the budget and the box office in one currency are bars of one scale — the box office in `--progress`.
  const amount = (m: MoneyFact) => {
    try {
      return new Intl.NumberFormat(locale, { style: "currency", currency: m.currency, currencyDisplay: "narrowSymbol", notation: "compact", maximumFractionDigits: 1 }).format(m.amount);
    } catch {
      return `${new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 }).format(m.amount)} ${m.currency}`;
    }
  };
  const budget = d.money?.budget;
  const revenue = d.money?.revenue;
  const scale = budget && revenue && budget.currency === revenue.currency ? Math.max(budget.amount, revenue.amount) : 0;
  const bar = (m: MoneyFact, fill: string) =>
    scale > 0 ? <span aria-hidden className={cn("block h-1.5 rounded-full", fill)} style={{ width: `${Math.max(2, (m.amount / scale) * 100)}%` }} /> : undefined;
  if (budget) figures.push({ key: "budget", label: t("budget"), value: amount(budget), sub: budget.year ? t("moneyAsOf", { year: budget.year }) : undefined, bar: bar(budget, "bg-text-3") });
  if (revenue) figures.push({ key: "revenue", label: t("boxOffice"), value: amount(revenue), sub: revenue.year ? t("moneyAsOf", { year: revenue.year }) : undefined, bar: bar(revenue, "bg-progress") });

  // The tiles after the figures.
  const tiles: ReactNode[] = [];
  if (d.genres.length)
    tiles.push(
      <div key="genres" className={cn(TILE, "gap-3")}>
        <span className={LABEL}>{tb("genres")}</span>
        {chips(d.genres.filter((g) => !(section === "anime" && g.key === "animation")).map((g) => ({ key: g.key ?? String(g.id), name: capitalize(g.name, locale), href: genreHref(g) })))}
      </div>,
    );
  // Studios: their marks with their names, the company pages of those with enough titles.
  const studios = (traits?.companies ?? []).filter((c) => c.role === "production").slice(0, 3);
  if (studios.length)
    tiles.push(
      <Fragment key="studios">
        {companies(
          t("studios"),
          studios.map((c) => ({ key: c.code, name: c.name, logoPath: c.logoPath, logoTone: c.logoTone, href: c.page ? companyHref(c) : null, peek: c.code })),
          d.kind,
        )}
      </Fragment>,
    );
  const networkPages = new Map((traits?.companies ?? []).filter((c) => c.role === "network" && c.page).map((c) => [c.name, c]));
  if (d.networks.length)
    tiles.push(
      <Fragment key="networks">
        {companies(
          t("networks"),
          d.networks.slice(0, 3).map((n) => {
            const page = networkPages.get(n.name);
            return { key: String(n.id), name: n.name, logoPath: n.logoPath, logoTone: n.logoTone, href: page ? companyHref(page) : null, peek: page?.code };
          }),
          d.kind,
        )}
      </Fragment>,
    );
  // Short facts as rows of one tile: its label at the start, what it says at the end.
  const facts: [string, ReactNode][] = [];
  const original = languageName(d.originalLanguage, locale);
  if (original) facts.push([tb("originalLanguage"), capitalize(original, locale)]);
  const langs = [d.originalLanguage, ...d.spokenLanguages].filter((v, i, a): v is string => Boolean(v) && a.indexOf(v) === i);
  if (langs.length > 1) facts.push([t("languages"), capitalize(langs.slice(0, 5).map((l) => languageName(l, locale)).join(", "), locale)]);
  if (d.countries.length)
    facts.push([
      t("countries"),
      traitLinks(
        d.countries.map((c) => {
          const hub = traits?.countries.find((x) => x.code === c)?.hub;
          return { key: c, name: regionName(c, locale) ?? c, href: hub ? hubHref(section, "country", c) : null, lead: <Flag code={c} /> };
        }),
      ),
    ]);
  // Numbered as releases count it, in one of TMDB's episode groups (api modules/numbering): which one, and why in the "i".
  const nb = d.kind === "tv" ? d.numbering : null;
  if (nb)
    facts.push([
      tp("numbering"),
      <span key="nb" className="inline-flex items-center gap-1">
        {tp("numberingValue", { group: nb.group })}
        <FactsInfo
          title={tp("numbering")}
          note={nb.tmdbSeasons ? tp("numberingNote", { group: nb.group, seasons: nb.seasons, tmdbSeasons: nb.tmdbSeasons }) : tp("numberingNoteShort", { group: nb.group })}
        />
      </span>,
    ]);
  if (facts.length)
    tiles.push(
      <dl key="facts" className={cn(TILE, "gap-0 py-2 md:py-2.5")}>
        {facts.map(([k, v]) => (
          <div key={k} className="flex min-h-11 items-center justify-between gap-4 md:min-h-10">
            <dt className={cn(LABEL, "shrink-0")}>{k}</dt>
            <dd className="min-w-0 text-end text-body font-semibold text-text-1">{v}</dd>
          </div>
        ))}
      </dl>,
    );
  // What it is based on: the work's name (the catalog's title by its page), under it what it is, its year and authors
  // (their pages where the catalog has them); a title after an author's works names the author, under it what that is.
  const authorLinks = (authors: BasedOnWork["authors"], className: string) =>
    authors.map((a, i) => (
      <span key={`${a.code ?? a.name}-${i}`} className="inline-flex items-center">
        {a.code ? (
          <Link href={personHref({ code: a.code, id: 0 })} className={className}>
            {a.name}
          </Link>
        ) : (
          <span>{a.name}</span>
        )}
        {i < authors.length - 1 && ","}
      </span>
    ));
  const basedOn = (w: BasedOnWork, i: number) => {
    const byAuthor = w.kind === "author";
    // A work of no known kind (a character, a legend) says only its year and authors.
    const caption = [
      ...(w.kind === "other" ? [] : [<span key="k">{t("workKind", { kind: w.kind })}</span>]),
      ...(w.year ? [<span key="y">{w.year}</span>] : []),
      ...(!byAuthor && w.authors.length
        ? [
            <span key="a" className="inline-flex flex-wrap gap-x-1">
              {authorLinks(w.authors, SOURCE_LINK)}
            </span>,
          ]
        : []),
    ];
    return (
      <span key={`${w.title?.code ?? w.name ?? w.kind}-${i}`} className="flex flex-col">
        {byAuthor ? (
          <span className="flex flex-wrap gap-x-1">{authorLinks(w.authors, "inline-flex min-h-11 items-center underline-offset-3 hover:underline md:min-h-8")}</span>
        ) : w.title ? (
          <Link href={titleHref({ code: w.title.code, kind: w.title.kind, tmdbId: 0 }, w.title.name)} className="inline-flex min-h-11 items-center underline-offset-3 hover:underline md:min-h-8">
            {w.title.name}
          </Link>
        ) : (
          <span>{w.name}</span>
        )}
        {caption.length > 0 && (
          <span className="flex flex-wrap items-center gap-x-1 text-caption text-text-2">
            {caption.flatMap((c, j) => (j ? [<span key={`d${j}`} aria-hidden>·</span>, c] : [c]))}
          </span>
        )}
      </span>
    );
  };
  if (d.basedOn?.length)
    tiles.push(
      <div key="basedOn" className={TILE}>
        <span className={LABEL}>{t("basedOn")}</span>
        <span className="flex flex-col gap-2 text-body font-semibold text-text-1">{d.basedOn.map(basedOn)}</span>
      </div>,
    );
  // Themes: pills to their pages, across the whole width; English keywords as words where an older answer has no themes.
  // They take the rest of the last row (the whole of an empty one), so the grid ends without a hole.
  const before = tiles.length;
  if (traits ? traits.tags.length > 0 : locale.startsWith("en") && d.keywords.length > 0)
    tiles.push(
      <div key="themes" className={cn(TILE, "gap-3", before % 2 === 0 && "sm:col-span-2", ["lg:col-span-3", "lg:col-span-2", "lg:col-span-1"][before % 3])}>
        <span className={LABEL}>{t("keywords")}</span>
        {traits ? (
          chips(traits.tags.map((x) => ({ key: x.key, name: capitalize(x.name, locale), href: x.hub ? hubHref(section, "tag", x.key) : null })))
        ) : (
          <span className="text-body text-text-1">{d.keywords.slice(0, 12).join(" · ")}</span>
        )}
      </div>,
    );

  let homepageHost: string | null = null;
  try {
    homepageHost = d.homepage ? new URL(d.homepage).hostname.replace(/^www\./, "") : null;
  } catch {
    homepageHost = null;
  }

  return (
    <section id="details" aria-labelledby="details-h" className="page-x scroll-mt-24">
      <h2 id="details-h" className="mb-3 text-h2 text-text-1 md:mb-4">
        {t("details")}
      </h2>
      {figures.length > 0 && (
        // Three figures (a series' usual) share a row in three from `lg`; otherwise four to a row.
        <dl className={cn("grid grid-cols-2 gap-2.5 md:gap-4", figures.length === 3 ? "lg:grid-cols-3" : "lg:grid-cols-4")}>
          {figures.map((f, i) => (
            // An odd last one takes the whole row of two.
            <div key={f.key} className={cn(TILE, i === figures.length - 1 && i % 2 === 0 && "max-lg:col-span-2")}>
              <dt className={LABEL}>{f.label}</dt>
              <dd className="flex grow flex-col gap-1">
                <span className="text-balance text-h2 font-bold tabular-nums text-text-1">{f.value}</span>
                {f.sub && <span className="text-body-s text-text-2">{f.sub}</span>}
                {f.bar && <span className="mt-auto flex pt-2">{f.bar}</span>}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {tiles.length > 0 && <div className={cn("grid gap-2.5 sm:grid-cols-2 md:gap-4 lg:grid-cols-3", figures.length > 0 && "mt-2.5 md:mt-4")}>{tiles}</div>}
      <h3 className="mt-8 mb-3 text-h3 text-text-1 md:mt-10 md:mb-4">{t("externalLinks")}</h3>
      <ul className="scroll-row -mx-(--gutter) flex gap-2.5 overflow-x-auto px-(--gutter) scroll-px-(--gutter) sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 md:gap-4 lg:grid-cols-5 xl:grid-cols-6">
        {/* A title without TMDB's key has no page there. */}
        {d.tmdbId > 0 && <SiteTile href={`https://www.themoviedb.org/${d.kind}/${d.tmdbId}`} brand="tmdb" />}
        {d.externalIds.imdb && <SiteTile href={`https://www.imdb.com/title/${d.externalIds.imdb}/`} brand="imdb" />}
        {d.externalIds.wikidata && <SiteTile href={`https://www.wikidata.org/wiki/${d.externalIds.wikidata}`} brand="wikidata" />}
        {d.homepage && homepageHost && <SiteTile href={d.homepage} label={homepageHost} />}
        <ExternalLinks kind={d.kind} tmdbId={titleKey(d)} exclude={["imdb"]} />
      </ul>
    </section>
  );
}
