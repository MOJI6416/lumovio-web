import type { AwardCeremonyPage } from "@lumovio/contracts";
import { notFound, permanentRedirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { ceremonyOf, nameIn } from "@/components/award/award-data";
import { AwardTitles } from "@/components/award/AwardTitles";
import { Tag } from "@/components/ui/Badge";
import { LinkChip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { Link } from "@/components/ui/Link";
import { Mark } from "@/components/ui/Mark";
import { PageHeader } from "@/components/ui/PageHeader";
import { awardHref } from "@/lib/hub-href";
import { breadcrumbJsonLd, collectionPageJsonLd } from "@/lib/json-ld";
import { tmdbImage } from "@/lib/images";
import { canonicalLocale, localizedPath, ogBase, seoAlternatesAmong } from "@/lib/seo";
import { personHref, titleHref } from "@/lib/slug";

type Params = Promise<{ locale: string; ref: string; year: string }>;

const yearOf = (s: string) => (/^\d{4}$/.test(s) ? Number(s) : null);
const LINK = "inline-flex min-h-11 min-w-11 items-center underline-offset-3 hover:underline focus-visible:underline md:min-h-6 md:min-w-0";

/** The ceremony's answer for this address (null for a year that isn't one). */
async function pageOf(ref: string, year: string) {
  const y = yearOf(year);
  return y === null ? null : ceremonyOf(ref, y);
}

export async function generateMetadata({ params }: { params: Params }) {
  const { locale, ref, year } = await params;
  const c = await pageOf(ref, year);
  if (!c) return {};
  const t = await getTranslations("awards");
  const pathIn = (l: string) => awardHref({ code: c.code, name: nameIn(c)(l) }, c.year);
  const title = t("ceremony", { award: c.name, year: c.year });
  const facts = [t("categories", { count: c.categories.length }), t("nominations", { count: c.nominations })].join(" · ");
  const winners = c.winners.slice(0, 3).map((x) => x.title);
  // A link preview shows a frame of the first winner.
  const frame = tmdbImage(c.winners.find((x) => x.backdropPath)?.backdropPath, "w1280");
  return {
    title,
    description: [facts, winners.length ? `${t("winners")}: ${winners.join(", ")}` : null].filter(Boolean).join(". ").slice(0, 200),
    alternates: seoAlternatesAmong(locale, pathIn, c.languages),
    openGraph: { ...ogBase(locale, pathIn(canonicalLocale(locale))), ...(frame ? { images: [{ url: frame, width: 1280, height: 720 }] } : {}) },
    // Fewer than five nominations, or no name of the award in the page's language: open, but not for the index.
    ...(c.index ? {} : { robots: { index: false, follow: true } }),
  };
}

/** One line of a category: the work and the people nominated with it (or, for a person's category, the other way round). */
function Nominee({ n, people, won }: { n: AwardCeremonyPage["categories"][number]["nominees"][number]; people: boolean; won: ReactNode }) {
  const work = n.title ? (
    <Link href={titleHref({ code: n.title.code, kind: n.title.kind, tmdbId: 0 }, n.title.name)} className={LINK}>
      {n.title.name}
    </Link>
  ) : null;
  const names =
    n.people.length > 0 ? (
      <span>
        {n.people.map((p, k) => (
          <span key={p.code}>
            <Link href={personHref({ code: p.code, id: 0 })} className={LINK}>
              {p.name}
            </Link>
            {k < n.people.length - 1 && ", "}
          </span>
        ))}
      </span>
    ) : null;
  // The main line is what the category is for: the people where it is theirs, else the work.
  const [main, under] = people && names ? [names, work] : [work ?? names, work ? names : null];
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 border-b border-line py-2.5 last:border-b-0">
      <span className="flex min-w-0 flex-col break-words">
        <span className="text-body text-text-1">{main}</span>
        {under && <span className="text-body-s text-text-2">{under}</span>}
      </span>
      {n.won ? won : <span />}
    </li>
  );
}

/** One ceremony of an award: who won, then the nominees by category, and the ceremonies either side. */
export default async function CeremonyRoute({ params }: { params: Params }) {
  const { locale, ref, year } = await params;
  setRequestLocale(locale);
  const c = await pageOf(ref, year);
  if (!c) notFound();
  const award = awardHref({ code: c.code, name: c.name });
  const own = awardHref({ code: c.code, name: c.name }, c.year);
  // One address per ceremony and language: a merged code or another name moves to it (encoded: a Cyrillic name).
  if (decodeURIComponent(ref) !== award.slice("/award/".length)) permanentRedirect(encodeURI(localizedPath(locale, own)));
  const t = await getTranslations();
  const title = t("awards.ceremony", { award: c.name, year: c.year });
  const won = <Tag>{t("awards.won")}</Tag>;
  const canonical = localizedPath(canonicalLocale(locale), own);
  // The titles named: the winners, then the other nominees in the categories' order.
  const named = new Map<string, string>();
  for (const w of c.winners) named.set(w.code ?? w.id, localizedPath(canonicalLocale(locale), titleHref(w)));
  const items = [
    ...c.winners.map((w) => ({ name: w.title, path: localizedPath(canonicalLocale(locale), titleHref(w)) })),
    ...c.categories
      .flatMap((x) => x.nominees.flatMap((n) => (n.title && !named.has(n.title.code) ? [n.title] : [])))
      .filter((x, i, all) => all.findIndex((y) => y.code === x.code) === i)
      .map((x) => ({ name: x.name, path: localizedPath(canonicalLocale(locale), titleHref({ code: x.code, kind: x.kind, tmdbId: 0 }, x.name)) })),
  ];
  const ld = [
    collectionPageJsonLd(title, canonical, items, true),
    breadcrumbJsonLd([
      { name: "Lumovio", path: localizedPath(canonicalLocale(locale), "/") },
      { name: c.name, path: localizedPath(canonicalLocale(locale), award) },
      { name: title, path: canonical },
    ]),
  ];
  return (
    <div className="page-x mx-auto max-w-media">
      <PageHeader
        back={{ href: award, label: c.name }}
        title={
          <>
            {/* The award's mark over the ceremony's name, as on the award's page. */}
            {c.picture && <Mark src={c.picture.url} logoPath={null} logoTone={c.picture.tone} name={c.name} size="lg" decorative eager className="mb-3 block" />}
            {title}
          </>
        }
        description={<span className="tabular-nums">{[t("awards.categories", { count: c.categories.length }), t("awards.nominations", { count: c.nominations })].join(" · ")}</span>}
      />
      <div className="flex flex-col gap-12">
        {c.categories.length === 0 && <EmptyState title={t("hub.empty")} />}
        {c.winners.length > 0 && (
          <section aria-labelledby="ceremony-winners">
            <h2 id="ceremony-winners" className="mb-4 text-h2 text-text-1">
              {t("awards.winners")}
            </h2>
            <AwardTitles titles={c.winners} decided />
          </section>
        )}
        {c.categories.length > 0 && (
          <section aria-labelledby="ceremony-nominees">
            <h2 id="ceremony-nominees" className="mb-3 text-h2 text-text-1 md:mb-4">
              {t("awards.nominees")}
            </h2>
            <ul className="grid items-start gap-4 lg:grid-cols-2">
              {c.categories.map((x) => (
                <li key={x.key} className="flex min-w-0 flex-col rounded-md bg-surface-1 p-4 md:p-6">
                  <h3 className="text-title text-text-1">{x.name ?? c.name}</h3>
                  <ul className="mt-2 flex flex-col">
                    {x.nominees.map((n, k) => (
                      <Nominee key={`${n.title?.code ?? n.people[0]?.code ?? k}`} n={n} people={x.people} won={won} />
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </section>
        )}
        {(c.prev || c.next) && (
          <nav aria-labelledby="ceremony-other">
            <h2 id="ceremony-other" className="mb-3 text-h2 text-text-1 md:mb-4">
              {t("awards.otherCeremonies")}
            </h2>
            <ul className="flex flex-wrap gap-2">
              {[c.prev, c.next].map((y) =>
                y ? (
                  <li key={y}>
                    <LinkChip href={awardHref({ code: c.code, name: c.name }, y)}>
                      <span className="tabular-nums">{y}</span>
                    </LinkChip>
                  </li>
                ) : null,
              )}
            </ul>
          </nav>
        )}
      </div>
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: JSON-LD structured data */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
    </div>
  );
}

