import type { HubLink, HubList, HubSection } from "@lumovio/contracts";
import { getLocale, getTranslations } from "next-intl/server";
import { Row } from "@/components/media/Row";
import { GenreTile } from "@/components/search/GenreTile";
import { LinkChip } from "@/components/ui/Chip";
import { Flag } from "@/components/ui/Flag";
import { companyHref, hubHref } from "@/lib/hub-href";

/**
 * The foot of a section and of each of its trait pages: rows of links to the section's trait pages worth having —
 * genres as tiles with a popular title's art, then the section's best-known studios (films) or networks (series) as
 * tiles with their mark over one of their titles, themes, countries (with their flags) and decades as link pills — the
 * way a person and a search engine reach them without a menu. The page it stands on is left out of its row.
 */
export async function SectionLinks({ section, hubs, current }: { section: HubSection; hubs: HubList | null; current?: { facet: string; value: string } }) {
  if (!hubs) return null;
  const t = await getTranslations("hub");
  const tt = await getTranslations("title");
  const locale = await getLocale();
  const cap = (s: string) => s.charAt(0).toLocaleUpperCase(locale) + s.slice(1);
  const not = (l: HubLink) => !(current && current.facet === l.facet && current.value === l.value);
  const genres = hubs.genres.filter(not);
  const companies = hubs.companies ?? [];
  const pills: { key: string; title: string; links: HubLink[]; name: (l: HubLink) => string }[] = [
    { key: "tags", title: t("themes"), links: hubs.tags.filter(not).slice(0, 16), name: (l) => l.name ?? l.value },
    { key: "countries", title: t("countries"), links: hubs.countries.filter(not).slice(0, 16), name: (l) => l.name ?? l.value },
    { key: "decades", title: t("decades"), links: hubs.decades.filter(not), name: (l) => t("decade", { decade: String(Number.parseInt(l.value, 10)) }) },
  ];
  return (
    <div className="flex flex-col gap-8 md:gap-12">
      {genres.length >= 3 && (
        <Row title={t("genres")} id="genres" kind="landscape" min={3}>
          {genres.map((g) => (
            <GenreTile key={g.value} tile={{ id: 0, name: cap(g.name ?? g.value), href: hubHref(section, "genre", g.value), art: g.backdropPath ?? null }} />
          ))}
        </Row>
      )}
      {companies.length >= 3 && (
        <Row title={section === "tv" ? tt("networks") : tt("studios")} id="companies" kind="landscape" min={3}>
          {companies.map((c) => (
            <GenreTile
              key={c.code}
              tile={{ id: 0, name: c.localName ?? c.name, href: companyHref(c), art: c.backdropPath, logo: c.logoPath && c.logoTone ? { path: c.logoPath, tone: c.logoTone } : null }}
            />
          ))}
        </Row>
      )}
      {pills
        .filter((p) => p.links.length >= 3)
        .map((p) => (
          <section key={p.key} aria-labelledby={`links-${p.key}`} className="page-x">
            <h2 id={`links-${p.key}`} className="mb-3 text-h2 text-text-1 md:mb-4">
              {p.title}
            </h2>
            {/* One line on a phone, scrolled sideways like the filters' row; wrapped from a tablet. */}
            <ul className="scroll-row flex gap-2 max-md:-m-2 max-md:overflow-x-auto max-md:p-2 md:flex-wrap">
              {p.links.map((l) => (
                <li key={l.value} className="shrink-0">
                  <LinkChip href={hubHref(section, l.facet, l.value)}>
                    {l.facet === "country" && <Flag code={l.value} className="me-0.5" />}
                    {cap(p.name(l))}
                  </LinkChip>
                </li>
              ))}
            </ul>
          </section>
        ))}
    </div>
  );
}
