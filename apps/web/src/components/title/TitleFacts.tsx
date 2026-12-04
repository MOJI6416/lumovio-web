import type { BasedOnWork, LogoTone, MediaKind, MoneyFact, TitleDetails } from "@lumovio/contracts";
import { ExternalLink } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Link } from "@/components/ui/Link";
import { companyHref, hubHref, titleSection } from "@/lib/hub-href";
import { capitalize, formatDate, languageName, regionName } from "@/lib/format";
import { cn } from "@/components/ui/cn";
import { Flag } from "@/components/ui/Flag";
import { Mark } from "@/components/ui/Mark";
import { personHref, titleHref } from "@/lib/slug";
import { CompanyPeek } from "./CompanyPeek";
import { ExternalLinks, FactsInfo } from "./parts";
import { titleKey } from "@/lib/slug";

// TMDB's statuses, said in the interface language.
const STATUSES = ["Rumored", "Planned", "In Production", "Post Production", "Released", "Canceled", "Returning Series", "Ended", "Pilot"];

// The source under a figure: a quiet link (no ↗), as a source's credit; 44 px tall on a phone.
const SOURCE_LINK = "inline-flex min-h-6 items-center underline-offset-3 hover:underline focus-visible:underline max-sm:min-h-11 max-sm:min-w-11";

// "Elsewhere": quiet links that leave the site (↗), 44 px tall on a phone.
const LINK = "inline-flex min-h-8 items-center gap-1 text-body text-text-1 underline decoration-1 underline-offset-3 hover:decoration-2 max-sm:min-h-11";

// `peek`: the company's code where its link opens the window of its best-known titles under a mouse (./CompanyPeek).
type Named = { key: string; name: string; logoPath: string | null; logoTone?: LogoTone | null; href: string | null; peek?: string };
const hasMark = (c: { logoPath: string | null; logoTone?: LogoTone | null }) => Boolean(c.logoPath && c.logoTone);

// Studios or networks as their marks in a row, quiet until pointed at; one without a mark is its name. Each its own
// target, 44 px tall on a phone and 32 from a tablet.
const marks = (items: Named[], kind: MediaKind) => (
  <span className="flex flex-wrap items-center gap-x-6 gap-y-1">
    {items.map((x) => {
      const mark = (
        <Mark
          logoPath={x.logoPath}
          logoTone={x.logoTone}
          name={x.name}
          size="md"
          className="opacity-80 transition-opacity duration-base ease-base group-hover:opacity-100 group-focus-visible:opacity-100"
        />
      );
      return x.href && x.peek ? (
        <CompanyPeek key={x.key} href={x.href} code={x.peek} kind={kind} className="group inline-flex min-h-11 items-center md:min-h-8">
          {mark}
        </CompanyPeek>
      ) : x.href ? (
        <Link key={x.key} href={x.href} className="group inline-flex min-h-11 items-center md:min-h-8">
          {mark}
        </Link>
      ) : (
        <span key={x.key} className="inline-flex min-h-11 items-center md:min-h-8">
          {mark}
        </span>
      );
    })}
  </span>
);

/**
 * "Details" (the reference at the foot of the page, not a
 * tab): one grid of what the hero doesn't say — the genres, countries, studios, networks and themes as links to their
 * own pages (one with too few titles to be worth a page is plain text), the status in the interface language, the full
 * release date, the number of episodes and their numbering, languages, what it is based on and, last, the title on
 * other sites (TMDB, IMDb, Wikidata, its own site, Letterboxd, Kinopoisk…). Studios and networks are their marks where
 * the catalog has one (their names otherwise), countries have their flags. The data's sources are credited on the
 * site's Credits page, not here.
 * The ratings, the people and the soundtrack are sections of their own on the page.
 */
export async function TitleFacts({ details: d, locale }: { details: TitleDetails; locale: string }) {
  const t = await getTranslations("title");
  const tp = await getTranslations("titlePage");
  const tb = await getTranslations("browse");
  // A row's label, its value, and whether it takes two columns (a row of marks).
  const rows: [string, ReactNode, boolean?][] = [];
  // The title's traits with their pages (its section's: anime has its own); an older answer without them links the grid.
  const traits = d.traits;
  const section = traits?.section ?? titleSection(d);
  const hubOf = (key: string | undefined) => (key ? traits?.genres.find((g) => g.key === key) : undefined);
  const genreHref = (g: { id: number; key?: string }) => {
    const own = hubOf(g.key);
    if (own) return own.hub ? hubHref(section, "genre", own.key) : null;
    return traits ? null : `/browse/${d.kind}?genres=${g.id}`;
  };
  // Two lines of links never take each other's presses: each its own target, 44 px tall on a phone and 32 from a tablet.
  const traitLinks = (items: { key: string; name: string; href: string | null; lead?: ReactNode; peek?: string }[]) => (
    <span className="flex flex-wrap gap-x-1">
      {items.map((x, i) => (
        <span key={x.key} className="inline-flex items-center whitespace-nowrap">
          {x.href && x.peek ? (
            <CompanyPeek href={x.href} code={x.peek} kind={d.kind} className="inline-flex min-h-11 items-center gap-1.5 md:min-h-8">
              {x.lead}
              {x.name}
            </CompanyPeek>
          ) : x.href ? (
            <Link href={x.href} className="inline-flex min-h-11 items-center gap-1.5 md:min-h-8">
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
  if (d.genres.length)
    rows.push([
      tb("genres"),
      // Each genre its own target, 44 px tall on a phone and 32 from a tablet, in rows that tall: two lines of genres
      // never take each other's presses (as the hero's credits).
      traitLinks(d.genres.filter((g) => !(section === "anime" && g.key === "animation")).map((g) => ({ key: g.key ?? String(g.id), name: capitalize(g.name, locale), href: genreHref(g) }))),
    ]);
  if (d.status) rows.push([t("status"), STATUSES.includes(d.status) ? tp(`status_${d.status.replace(/ /g, "")}` as "status_Released") : <span key="s" lang="en">{d.status}</span>]);
  if (d.releaseDate) rows.push([d.kind === "movie" ? t("released") : t("firstAired"), formatDate(d.releaseDate, locale, { dateStyle: "long" })]);
  if (d.kind === "tv" && d.numberOfEpisodes) rows.push([tp("episodeCount"), (await getTranslations("common"))("episodes", { count: d.numberOfEpisodes })]);
  // Numbered as releases count it, in one of TMDB's episode groups (api modules/numbering): which one, and why in the "i".
  const nb = d.kind === "tv" ? d.numbering : null;
  if (nb)
    rows.push([
      tp("numbering"),
      <span key="nb" className="inline-flex items-center gap-1">
        {tp("numberingValue", { group: nb.group })}
        <FactsInfo
          title={tp("numbering")}
          note={nb.tmdbSeasons ? tp("numberingNote", { group: nb.group, seasons: nb.seasons, tmdbSeasons: nb.tmdbSeasons }) : tp("numberingNoteShort", { group: nb.group })}
        />
      </span>,
    ]);
  if (d.countries.length)
    rows.push([
      t("countries"),
      traitLinks(
        d.countries.map((c) => {
          const hub = traits?.countries.find((x) => x.code === c)?.hub;
          return { key: c, name: regionName(c, locale) ?? c, href: hub ? hubHref(section, "country", c) : null, lead: <Flag code={c} /> };
        }),
      ),
    ]);
  const langs = [d.originalLanguage, ...d.spokenLanguages].filter((v, i, a): v is string => Boolean(v) && a.indexOf(v) === i);
  if (langs.length) rows.push([t("languages"), langs.slice(0, 5).map((l) => languageName(l, locale)).join(", ")]);
  // Studios: their marks (names where there is none), the company pages of those with enough titles; names alone as a
  // list.
  const studios = (traits?.companies ?? []).filter((c) => c.role === "production").slice(0, 3);
  if (studios.length)
    rows.push(
      studios.some(hasMark)
        ? [t("studios"), marks(studios.map((c) => ({ key: c.code, name: c.name, logoPath: c.logoPath, logoTone: c.logoTone, href: c.page ? companyHref(c) : null, peek: c.code })), d.kind), true]
        : [t("studios"), traitLinks(studios.map((c) => ({ key: c.code, name: c.name, href: c.page ? companyHref(c) : null, peek: c.code })))],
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
          <span className="flex flex-wrap gap-x-1">{authorLinks(w.authors, "inline-flex min-h-11 items-center md:min-h-8")}</span>
        ) : w.title ? (
          <Link href={titleHref({ code: w.title.code, kind: w.title.kind, tmdbId: 0 }, w.title.name)} className="inline-flex min-h-11 items-center md:min-h-8">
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
    rows.push([
      t("basedOn"),
      <span key="b" className="flex flex-col gap-2">
        {d.basedOn.map(basedOn)}
      </span>,
    ]);
  // A film's money in its own currency, short in the page's language («160 млн $», «$160M»), the year it is as of under it.
  const money = (m: MoneyFact) => {
    let amount: string;
    try {
      amount = new Intl.NumberFormat(locale, { style: "currency", currency: m.currency, currencyDisplay: "narrowSymbol", notation: "compact", maximumFractionDigits: 1 }).format(m.amount);
    } catch {
      amount = `${new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 }).format(m.amount)} ${m.currency}`;
    }
    return (
      <span key={m.source} className="flex flex-col">
        <span>{amount}</span>
        {m.year ? <span className="text-caption text-text-2">{t("moneyAsOf", { year: m.year })}</span> : null}
      </span>
    );
  };
  if (d.money?.budget) rows.push([t("budget"), money(d.money.budget)]);
  if (d.money?.revenue) rows.push([t("boxOffice"), money(d.money.revenue)]);
  const networkPages = new Map((traits?.companies ?? []).filter((c) => c.role === "network" && c.page).map((c) => [c.name, c]));
  if (d.networks.length) {
    const networks = d.networks.map((n) => {
      const page = networkPages.get(n.name);
      return { key: String(n.id), name: n.name, logoPath: n.logoPath, logoTone: n.logoTone, href: page ? companyHref(page) : null, peek: page?.code };
    });
    rows.push(networks.some(hasMark) ? [t("networks"), marks(networks, d.kind), true] : [t("networks"), traitLinks(networks)]);
  }

  let homepageHost: string | null = null;
  try {
    homepageHost = d.homepage ? new URL(d.homepage).hostname.replace(/^www\./, "") : null;
  } catch {
    homepageHost = null;
  }
  const links = [
    // A title without TMDB's key has no page there.
    ...(d.tmdbId > 0 ? [{ href: `https://www.themoviedb.org/${d.kind}/${d.tmdbId}`, label: "TMDB" }] : []),
    d.externalIds.imdb ? { href: `https://www.imdb.com/title/${d.externalIds.imdb}/`, label: "IMDb" } : null,
    d.externalIds.wikidata ? { href: `https://www.wikidata.org/wiki/${d.externalIds.wikidata}`, label: "Wikidata" } : null,
    d.homepage && homepageHost ? { href: d.homepage, label: homepageHost } : null,
  ].filter(Boolean) as { href: string; label: string }[];

  return (
    <section id="details" aria-labelledby="details-h" className="page-x scroll-mt-24">
      <h2 id="details-h" className="mb-3 text-h2 text-text-1 md:mb-4">
        {t("details")}
      </h2>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {rows.map(([k, v, wide]) => (
          <div key={k} className={cn("min-w-0", wide && "col-span-2")}>
            <dt className="text-body-s text-text-2">{k}</dt>
            <dd className="mt-1 text-body text-text-1">{v}</dd>
          </div>
        ))}
        {(traits ? traits.tags.length > 0 : locale.startsWith("en") && d.keywords.length > 0) && (
          <div className="col-span-full">
            <dt className="text-body-s text-text-2">{t("keywords")}</dt>
            <dd className="mt-1 text-body text-text-1">
              {traits
                ? traitLinks(traits.tags.map((x) => ({ key: x.key, name: capitalize(x.name, locale), href: x.hub ? hubHref(section, "tag", x.key) : null })))
                : d.keywords.slice(0, 12).join(" · ")}
            </dd>
          </div>
        )}
        <div className="col-span-full">
          <dt className="text-body-s text-text-2">{t("externalLinks")}</dt>
          <dd className="mt-1">
            <ul className="flex flex-wrap gap-x-5 gap-y-1">
              {links.map((l) => (
                <li key={l.href}>
                  <a href={l.href} target="_blank" rel="noreferrer noopener" className={LINK}>
                    {l.label}
                    <ExternalLink aria-hidden className="size-4" />
                  </a>
                </li>
              ))}
              <ExternalLinks kind={d.kind} tmdbId={titleKey(d)} exclude={["imdb"]} className={LINK} />
            </ul>
          </dd>
        </div>
      </dl>
    </section>
  );
}
