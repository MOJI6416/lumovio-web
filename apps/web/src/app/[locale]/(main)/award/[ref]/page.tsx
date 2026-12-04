import { ChevronRight } from "lucide-react";
import { notFound, permanentRedirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { awardOf, nameIn } from "@/components/award/award-data";
import { AwardTitles } from "@/components/award/AwardTitles";
import { LinkChip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { Mark } from "@/components/ui/Mark";
import { PageHeader } from "@/components/ui/PageHeader";
import { Link } from "@/i18n/navigation";
import { awardHref, sectionHref } from "@/lib/hub-href";
import { breadcrumbJsonLd, collectionPageJsonLd } from "@/lib/json-ld";
import { tmdbImage } from "@/lib/images";
import { canonicalLocale, localizedPath, ogBase, seoAlternatesAmong } from "@/lib/seo";
import { titleHref } from "@/lib/slug";

type Params = Promise<{ locale: string; ref: string }>;

export async function generateMetadata({ params }: { params: Params }) {
  const { locale, ref } = await params;
  const a = await awardOf(ref);
  if (!a) return {};
  const t = await getTranslations("awards");
  const pathIn = (l: string) => awardHref({ code: a.code, name: nameIn(a)(l) });
  const years = a.ceremonies.map((c) => c.year);
  const facts = [t("ceremonies", { count: years.length }), years.length > 1 ? `${Math.min(...years)}–${Math.max(...years)}` : String(years[0])];
  const winners = a.latest?.decided ? a.latest.titles.slice(0, 3).map((x) => x.title) : [];
  // A link preview shows a frame of the latest ceremony's first title.
  const frame = tmdbImage(a.latest?.titles.find((x) => x.backdropPath)?.backdropPath, "w1280");
  return {
    title: a.name,
    description: [facts.join(" · "), winners.length ? `${t("ceremony", { award: a.name, year: a.latest!.year })}: ${winners.join(", ")}` : null].filter(Boolean).join(". ").slice(0, 200),
    alternates: seoAlternatesAmong(locale, pathIn, a.languages),
    openGraph: { ...ogBase(locale, pathIn(canonicalLocale(locale))), ...(frame ? { images: [{ url: frame, width: 1280, height: 720 }] } : {}) },
    // Nominations in fewer than three years, or no name in the page's language: open, but not for the index.
    ...(a.index ? {} : { robots: { index: false, follow: true } }),
  };
}

/** A film or television award: its latest ceremony's winners, then all its ceremonies by decade. */
export default async function AwardRoute({ params }: { params: Params }) {
  const { locale, ref } = await params;
  setRequestLocale(locale);
  const a = await awardOf(ref);
  if (!a) notFound();
  // One address per award and language: a merged code or another name moves to it.
  const own = awardHref({ code: a.code, name: a.name });
  // The address goes out encoded: a name in Cyrillic can't stand in a Location header as it is.
  if (decodeURIComponent(ref) !== own.slice("/award/".length)) permanentRedirect(encodeURI(localizedPath(locale, own)));
  const t = await getTranslations();
  const years = a.ceremonies.map((c) => c.year);
  const facts = [t("awards.ceremonies", { count: years.length }), years.length > 1 ? `${Math.min(...years)}–${Math.max(...years)}` : String(years[0])];
  // Decades, the latest first: «2020s» and its years.
  const decades = new Map<number, number[]>();
  for (const y of years) decades.set(Math.floor(y / 10) * 10, [...(decades.get(Math.floor(y / 10) * 10) ?? []), y]);
  const latest = a.latest;
  const canonical = localizedPath(canonicalLocale(locale), own);
  const ld = [
    collectionPageJsonLd(
      a.name,
      canonical,
      (latest?.titles ?? []).map((x) => ({ name: x.title, path: localizedPath(canonicalLocale(locale), titleHref(x)) })),
    ),
    breadcrumbJsonLd([
      { name: "Lumovio", path: localizedPath(canonicalLocale(locale), "/") },
      { name: a.name, path: canonical },
    ]),
  ];
  return (
    <div className="page-x mx-auto max-w-media">
      <PageHeader
        back={{ href: sectionHref(a.section), label: a.section === "tv" ? t("browse.titleSeries") : t("browse.titleMovies") }}
        title={
          <>
            {/* Its mark in one colour over its name, as a company's; none where it has none that reads so. */}
            {a.picture && <Mark src={a.picture.url} logoPath={null} logoTone={a.picture.tone} name={a.name} size="lg" decorative eager className="mb-3 block" />}
            {a.name}
          </>
        }
        description={<span className="tabular-nums">{facts.join(" · ")}</span>}
      />
      <div className="flex flex-col gap-12">
        {latest && (
          <section aria-labelledby="award-latest">
            <h2 id="award-latest" className="mb-4 text-h2 text-text-1">
              {/* The heading leads to the ceremony, as a shelf's to its page: 44 tall on a phone without moving the line. */}
              <Link href={awardHref(a, latest.year)} className="group/all -my-2.5 inline-flex items-center gap-1 rounded-xs py-2.5 md:-my-1 md:py-1">
                <span>{t("awards.ceremony", { award: a.name, year: latest.year })}</span>
                <ChevronRight aria-hidden className="size-5 shrink-0 text-text-2 transition-[translate,color] duration-fast ease-fast group-hover/all:translate-x-0.5 group-hover/all:text-text-1 md:size-6 rtl:group-hover/all:-translate-x-0.5" />
              </Link>
            </h2>
            {latest.titles.length === 0 ? <EmptyState title={t("hub.empty")} /> : <AwardTitles titles={latest.titles} decided={latest.decided} />}
          </section>
        )}
        <section aria-labelledby="award-years">
          <h2 id="award-years" className="mb-4 text-h2 text-text-1">
            {t("awards.allCeremonies")}
          </h2>
          <ul className="flex flex-col gap-4">
            {[...decades].map(([decade, ys]) => (
              <li key={decade} className="flex flex-col gap-2 md:flex-row md:items-start md:gap-4">
                <span className="text-body-s text-text-2 tabular-nums md:w-16 md:shrink-0 md:pt-1.5">{t("hub.decade", { decade: String(decade) })}</span>
                <ul className="flex flex-wrap gap-2">
                  {ys.map((y) => (
                    <li key={y}>
                      <LinkChip href={awardHref(a, y)}>
                        <span className="tabular-nums">{y}</span>
                      </LinkChip>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      </div>
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: JSON-LD structured data */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
    </div>
  );
}
