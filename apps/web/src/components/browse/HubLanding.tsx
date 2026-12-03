import type { CatalogRow, Genre, HubList, HubPage } from "@lumovio/contracts";
import { clsx } from "clsx";
import { ChevronLeft } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Billboard } from "@/components/media/Billboard";
import { cardRow } from "@/components/media/card-data";
import { PosterCard } from "@/components/media/PosterCard";
import { Row } from "@/components/media/Row";
import { Top10Card } from "@/components/media/Top10Card";
import { BelowFold } from "@/components/shell/BelowFold";
import { LinkChip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { buttonClass } from "@/components/ui/button-class";
import { UpLink } from "@/components/ui/UpLink";
import { Link } from "@/i18n/navigation";
import { hubGridHref, hubHref, sectionHref } from "@/lib/hub-href";
import { SectionLinks } from "./SectionLinks";
import { HubMenu } from "./HubMenu";

/**
 * A section narrowed by one of its traits (a genre, a theme, a mood, a country, a decade, a year): as the section's
 * landing — the billboard's art under the transparent header with the heading row over its top on the scrim, the
 * trait's Top 10, then its shelves — and the section's rows of trait pages at the foot. The heading row says where
 * one is: «‹ Films», the trait's name, how many titles, «All ›» (the section's grid with the trait) and the menu of its
 * neighbouring pages.
 */
export async function HubLanding({ page, name, genres, hubs }: { page: HubPage; name: string; genres: Genre[]; hubs: HubList | null }) {
  const t = await getTranslations();
  const locale = await getLocale();
  const { hub } = page;
  const cap = (s: string) => s.charAt(0).toLocaleUpperCase(locale) + s.slice(1);
  const rows = page.rows.map(cardRow);
  const [top, ...rest] = rows;
  const heading = (r: CatalogRow) => (r.title ? cap(r.title) : t(r.titleKey as "rows.popular"));
  const featured = page.featured.length > 0;
  const section = hub.section;
  const sectionName = section === "anime" ? t("browse.titleAnime") : section === "tv" ? t("browse.titleSeries") : t("browse.titleMovies");
  const allLabel = section === "anime" ? t("browse.allAnime") : section === "tv" ? t("browse.allSeries") : t("browse.allMovies");
  const key = hub.value.replace(/-/g, "_");

  return (
    // A box of its own, not `contents`: after a link the router scrolls the new page to the top only if its first element
    // has a box to measure; without one the page opened where the previous one had been scrolled to.
    <div>
      <div data-hero={featured ? "" : undefined} className={clsx(featured && "stage relative isolate -mt-16 bg-stage")}>
        <div className={clsx(featured && "absolute inset-x-0 top-0 z-10 pt-16")}>
          <div className="page-x mx-auto max-w-media pt-2 pb-4 md:pt-4">
            <UpLink
              href={sectionHref(section)}
              className="-ms-1 inline-flex min-h-11 w-fit items-center gap-1 pe-2 text-body-s font-semibold text-text-2 transition-colors duration-fast ease-fast hover:text-text-1 sm:min-h-8"
            >
              <ChevronLeft aria-hidden className="size-4 shrink-0" />
              {sectionName}
            </UpLink>
            <div className="mt-1 flex flex-wrap items-center gap-x-6 gap-y-3">
              <div className="flex min-w-0 items-baseline gap-x-3">
                <h1 className="text-balance text-h1 text-text-1">{cap(name)}</h1>
                <span className="shrink-0 text-body-s text-text-2 tabular-nums">{t("hub.count", { section, count: hub.n })}</span>
              </div>
              <div className="scroll-row flex items-center gap-2 *:shrink-0 max-md:-m-2 max-md:min-w-0 max-md:flex-1 max-md:overflow-x-auto max-md:p-2">
                <LinkChip href={hubGridHref(section, hub.facet, key, hub.kind)}>{allLabel}</LinkChip>
                {hub.menu.length > 0 && (
                  <HubMenu
                    label={hub.facet === "genre" ? t("hub.themes") : hub.facet === "decade" ? t("hub.years") : t("hub.genres")}
                    items={hub.menu.map((l) => ({ href: hubHref(l.section, l.facet, l.value), name: cap(l.name ?? l.value) }))}
                  />
                )}
              </div>
            </div>
          </div>
        </div>
        {featured && <Billboard items={page.featured} genres={genres} under="section" />}
      </div>
      <div
        className={clsx(
          "relative z-10 mx-auto flex max-w-media flex-col gap-8 md:gap-12",
          featured ? "mt-2 art-over:in-data-[theme=dark]:-mt-32 art-over:in-data-[theme=light]:mt-12" : "mt-2 md:mt-4",
        )}
      >
        {rows.every((r) => r.items.length === 0) && (
          <div className="page-x">
            <EmptyState
              title={t("hub.empty")}
              action={
                <Link href="/" className={buttonClass("secondary")}>
                  {t("hub.toHome")}
                </Link>
              }
            />
          </div>
        )}
        {top && top.items.length > 0 && (
          <Row title={t("rows.top10Section", { section: cap(name) })} id="top10" kind="top10" min={3}>
            {/* Under a billboard its art is the page's largest picture: the posters don't take its bandwidth first. */}
            {top.items.slice(0, 10).map((item, i) => (
              <Top10Card key={item.id} title={item} rank={i + 1} priority={!featured && i < 4} />
            ))}
          </Row>
        )}
        <BelowFold>
          {rest.map((row) => (
            <Row key={row.key} id={row.key} min={3} title={heading(row)} href={row.href}>
              {row.items.map((item) => (
                <PosterCard key={item.id} title={item} />
              ))}
            </Row>
          ))}
          <SectionLinks section={section} hubs={hubs} current={{ facet: hub.facet, value: hub.value }} />
        </BelowFold>
      </div>
    </div>
  );
}
