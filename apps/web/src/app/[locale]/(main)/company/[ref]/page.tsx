import type { CompanyPage, MediaKind, Paged, TitleSummary } from "@lumovio/contracts";
import { notFound, permanentRedirect } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { cache } from "react";
import { TitleGrid } from "@/components/browse/TitleGrid";
import { EmptyState } from "@/components/ui/EmptyState";
import { parseCodeSlug } from "@/lib/address-read";
import { regionName } from "@/lib/format";
import { companyHref } from "@/lib/hub-href";
import { tmdbImage } from "@/lib/images";
import { breadcrumbJsonLd, companyJsonLd } from "@/lib/json-ld";
import { ApiRequestError } from "@/lib/api";
import { optional } from "@/lib/optional";
import { canonicalLocale, localizedPath, pageSeo } from "@/lib/seo";
import { serverApi } from "@/lib/server-api";
import { titleHref } from "@/lib/slug";

type Params = Promise<{ locale: string; ref: string }>;

/** The company's answer, asked once for the head and the body. */
const companyOf = cache(async (ref: string): Promise<CompanyPage | null> => {
  const code = parseCodeSlug(ref);
  if (!code) return null;
  return pageOrNull(serverApi<CompanyPage>(`/api/catalog/company/${code}`));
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


/** Its films' or series' first page, by popularity. */
const firstPage = cache(async (code: string, kind: MediaKind) =>
  optional(serverApi<Paged<TitleSummary>>(`/api/catalog/discover?kind=${kind}&sort=popularity&company=${code}&page=1`), null),
);

async function factsOf(c: CompanyPage, locale: string) {
  const t = await getTranslations("company");
  const role = c.roles.length > 1 ? t("both") : c.roles[0] === "network" ? t("network") : t("studio");
  return [role, c.country ? regionName(c.country, locale) : null].filter(Boolean).join(" · ");
}

export async function generateMetadata({ params }: { params: Params }) {
  const { locale, ref } = await params;
  const c = await companyOf(ref);
  if (!c) return {};
  const t = await getTranslations("hub");
  const films = c.titles.movie > 0 ? t("count", { section: "movie", count: c.titles.movie }) : null;
  const series = c.titles.tv > 0 ? t("count", { section: "tv", count: c.titles.tv }) : null;
  return {
    title: c.name,
    description: [await factsOf(c, locale), films, series].filter(Boolean).join(" · "),
    ...pageSeo(locale, companyHref(c)),
    // Too few notable titles to be worth an index: open, but not for a search engine.
    ...(c.index ? {} : { robots: { index: false, follow: true } }),
  };
}

/** A studio or a network: what it made or aired, films and series, the most popular first. */
export default async function CompanyRoute({ params }: { params: Params }) {
  const { locale, ref } = await params;
  setRequestLocale(locale);
  const c = await companyOf(ref);
  if (!c) notFound();
  const own = companyHref(c);
  // The address goes out encoded: a name in Cyrillic can't stand in a Location header as it is.
  if (decodeURIComponent(ref) !== own.slice("/company/".length)) permanentRedirect(encodeURI(localizedPath(locale, own)));
  const t = await getTranslations("company");
  const [movies, series] = await Promise.all([firstPage(c.code, "movie"), firstPage(c.code, "tv")]);
  // The kind it has more of first: a network's series, a studio's films.
  const grids = (
    [
      { kind: "movie" as const, title: t("films"), page: movies, n: c.titles.movie },
      { kind: "tv" as const, title: t("series"), page: series, n: c.titles.tv },
    ] as const
  )
    .filter((g) => g.page && g.page.results.length > 0)
    .sort((a, b) => b.n - a.n);
  const logo = c.logoPath ? tmdbImage(c.logoPath, "w300") : null;
  const canonical = localizedPath(canonicalLocale(locale), own);
  const items = grids.flatMap((g) => g.page!.results.slice(0, 20)).map((x) => ({ name: x.title, path: localizedPath(canonicalLocale(locale), titleHref(x)) }));
  const ld = [companyJsonLd({ name: c.name, logo }, canonical, items), breadcrumbJsonLd([{ name: "Lumovio", path: localizedPath(canonicalLocale(locale), "/") }, { name: c.name, path: canonical }])];
  return (
    <div className="page-x mx-auto max-w-media">
      <div className="flex flex-col gap-3 pt-6 pb-8 sm:pt-8">
        {logo && (
          // Logos are drawn for a light background: on a plate in the light theme, as they are in the dark one.
          <span className="w-fit rounded-sm in-data-[theme=light]:bg-surface-2 in-data-[theme=light]:px-3 in-data-[theme=light]:py-2">
            <img src={logo} alt="" className="h-8 w-auto max-w-60 object-contain object-left md:h-10" loading="eager" decoding="async" />
          </span>
        )}
        <h1 className="text-balance text-h1 text-text-1">{c.name}</h1>
        <p className="text-body text-text-2">{await factsOf(c, locale)}</p>
      </div>
      {grids.length === 0 ? (
        <EmptyState title={(await getTranslations("hub"))("empty")} />
      ) : (
        <div className="flex flex-col gap-12">
          {grids.map((g) => (
            <section key={g.kind} aria-labelledby={`company-${g.kind}`}>
              <h2 id={`company-${g.kind}`} className="mb-4 text-h2 text-text-1">
                {g.title}
              </h2>
              <TitleGrid query={`kind=${g.kind}&sort=popularity&company=${c.code}`} initial={g.page!} />
            </section>
          ))}
        </div>
      )}
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: JSON-LD structured data */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
    </div>
  );
}
