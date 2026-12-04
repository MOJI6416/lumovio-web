"use client";

import type { LogoTone, SearchPage } from "@lumovio/contracts";
import { useLocale, useTranslations } from "next-intl";
import { capitalize, regionName } from "@/lib/format";
import { collectionHref, companyHref, hubHref } from "@/lib/hub-href";

/** A page of the catalog as the search shows it: its address, what it is (above the name), its name, picture and size. */
export interface PageView {
  href: string;
  caption: string;
  name: string;
  art: string | null;
  size: string | null;
  /** A studio's or a network's mark, where the catalog has one it knows how to draw. */
  logo: { path: string; tone: LogoTone } | null;
}

/** How the search's pages are shown, on the search page and in the header's list alike. */
export function usePageView(): (p: SearchPage) => PageView {
  const t = useTranslations();
  const locale = useLocale();
  const section = { movie: t("library.filterMovies"), tv: t("library.filterSeries"), anime: t("common.anime") };
  return (p) => {
    if (p.type === "hub") {
      const h = p.hub;
      const name = h.facet === "decade" ? t("hub.decade", { decade: String(Number.parseInt(h.value, 10)) }) : (h.name ?? h.value);
      return { href: hubHref(h.section, h.facet, h.value), caption: section[h.section], name: capitalize(name, locale), art: h.backdropPath ?? null, size: t("hub.count", { section: h.section, count: h.n }), logo: null };
    }
    if (p.type === "collection") return { href: collectionHref(p), caption: t("search.filmSeries"), name: p.name, art: p.backdropPath, size: t("filmSeries.parts", { count: p.parts }), logo: null };
    const role = p.roles.length > 1 ? t("company.both") : p.roles[0] === "network" ? t("company.network") : t("company.studio");
    // Its country beside what it is, as on its page: HBO the American channel, not HBO Polska.
    const caption = [role, regionName(p.country, locale)].filter(Boolean).join(" · ");
    return { href: companyHref(p), caption, name: p.name, art: p.backdropPath, size: null, logo: p.logoPath && p.logoTone ? { path: p.logoPath, tone: p.logoTone } : null };
  };
}
