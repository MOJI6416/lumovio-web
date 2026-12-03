// Types only: a value from @lumovio/contracts brings its zod schemas into every page's first load (bundle budget).
import type { HubFacet, HubSection, MediaKind } from "@lumovio/contracts";
import { slugify } from "./slug";

/*
 * The addresses of the catalog's own trait pages — a section narrowed by a genre, a theme, a mood, a country, a decade
 * or a year (`/browse/movie/genre/horror`, `/anime/tag/isekai`) — and of a film series and a company
 * (`/collection/<code>-<name>`, `/company/<code>-<name>`). A trait is written one way in an address: its own key in
 * kebab case, a country's ISO code in lower case.
 */

export const HUB_FACETS: readonly HubFacet[] = ["genre", "tag", "mood", "country", "decade", "year"];
export const isHubFacet = (s: string): s is HubFacet => (HUB_FACETS as readonly string[]).includes(s);

/** A section's own address. */
export const sectionHref = (section: HubSection): string => (section === "anime" ? "/anime" : `/browse/${section}`);

/** A trait's own key as an address writes it, and back. */
export const hubValue = (facet: HubFacet, key: string): string => (facet === "country" ? key.toLowerCase() : key.replace(/_/g, "-"));
export const hubKeyOf = (facet: HubFacet, value: string): string => (facet === "country" ? value.toUpperCase() : facet === "decade" || facet === "year" ? value : value.replace(/-/g, "_"));

/** A trait page of a section (`/browse/movie/genre/science-fiction`). */
export function hubHref(section: HubSection, facet: HubFacet, key: string): string {
  return `${sectionHref(section)}/${facet}/${hubValue(facet, key)}`;
}

/** The section a title's trait pages are in: anime has its own. */
export const titleSection = (t: { kind: MediaKind; isAnime?: boolean }): HubSection => (t.isAnime ? "anime" : t.kind);

/** A trait page's «All»: the section's grid with the trait as its filter. */
export function hubGridHref(section: HubSection, facet: HubFacet, key: string, kind?: MediaKind): string {
  const sp = new URLSearchParams({ view: "all" });
  if (section === "anime" && kind === "movie") sp.set("kind", "movie");
  if (facet === "genre") sp.set("genres", key);
  if (facet === "tag") sp.set("tags", key);
  if (facet === "mood") sp.set("mood", key);
  if (facet === "country") sp.set("country", key.toUpperCase());
  if (facet === "decade") {
    const from = Number.parseInt(key, 10);
    sp.set("yearFrom", String(from));
    sp.set("yearTo", String(from + 9));
  }
  if (facet === "year") {
    sp.set("yearFrom", key);
    sp.set("yearTo", key);
  }
  return `${sectionHref(section)}?${sp}`;
}

/** A film series' page: its code and its name in the page's language. */
export function collectionHref(c: { code: string; name?: string | null }): string {
  const slug = c.name ? slugify(c.name) : "";
  return `/collection/${c.code}${slug ? `-${slug}` : ""}`;
}

/** A studio's or a network's page. */
export function companyHref(c: { code: string; name?: string | null }): string {
  const slug = c.name ? slugify(c.name) : "";
  return `/company/${c.code}${slug ? `-${slug}` : ""}`;
}

/** An award's page (`/award/<code>-<name>`), or one of its ceremonies' (`…/2026`). */
export function awardHref(a: { code: string; name?: string | null }, year?: number): string {
  const slug = a.name ? slugify(a.name) : "";
  return `/award/${a.code}${slug ? `-${slug}` : ""}${year ? `/${year}` : ""}`;
}
