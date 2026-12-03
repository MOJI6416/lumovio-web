import type { AwardGroup, BasedOnWork } from "@lumovio/contracts";
import { getTranslations } from "next-intl/server";
import { regionName } from "@/lib/format";

/*
 * What a search result says of a title: its page's title names what it is («Матрица (1999) — фильм»), its description
 * leads with the facts a reader picks a result by — the kind and the year, the genres, the countries, who directed a
 * film or created a series and who is in it, the awards it won, what it is based on — and goes on with the overview.
 */

export interface TitleFactsForSeo {
  name: string;
  year: number | null;
  kind: "movie" | "tv";
  isAnime: boolean;
  genres: string[];
  /** ISO codes. */
  countries: string[];
  /** A film's directors; a series names its creators (its directors are its episodes'). */
  directors: string[];
  creators: string[];
  cast: string[];
  awards?: AwardGroup[];
  basedOn?: BasedOnWork[];
  overview: string | null;
}

/** About as much as a result shows, then the rest of the word. */
const DESCRIPTION_MAX = 300;

const kindKey = (x: TitleFactsForSeo) => (x.isAnime ? (x.kind === "movie" ? "animeMovie" : "animeTv") : x.kind);

/** The page's title: «Матрица (1999) — фильм». */
export async function seoTitle(x: TitleFactsForSeo): Promise<string> {
  const t = await getTranslations("seo");
  return `${x.name}${x.year ? ` (${x.year})` : ""} — ${t("kind", { kind: kindKey(x) })}`;
}

/** The awards it won, the most first: «Оскар ×4», one win by the name alone. */
const wins = (awards: AwardGroup[] | undefined) =>
  (awards ?? [])
    .filter((g) => g.wins > 0)
    .sort((a, b) => b.wins - a.wins)
    .slice(0, 2)
    .map((g) => (g.wins > 1 ? `${g.name} ×${g.wins}` : g.name));

/** The first work it is based on, with its authors: «Бойцовский клуб (Чак Паланик)»; an author's works name the author. */
const basedOnLine = (works: BasedOnWork[] | undefined) => {
  const w = works?.[0];
  if (!w) return null;
  const authors = w.authors.slice(0, 2).map((a) => a.name).join(", ");
  const name = w.title?.name ?? w.name;
  if (w.kind === "author" || !name) return authors || null;
  return authors ? `${name} (${authors})` : name;
};

/** The page's description: «Фильм · 1999 · Боевик, Фантастика · США. Режиссёр: … В ролях: … Оскар ×4. Жизнь Томаса…». */
export async function seoDescription(x: TitleFactsForSeo, locale: string): Promise<string> {
  const t = await getTranslations();
  const kind = x.isAnime ? t("common.anime") : x.kind === "movie" ? t("common.movie") : t("common.series");
  const lead = [kind, x.year ? String(x.year) : null, x.genres.slice(0, 3).join(", ") || null, x.countries.slice(0, 2).map((c) => regionName(c, locale) ?? c).join(", ") || null]
    .filter(Boolean)
    .join(" · ");
  const based = basedOnLine(x.basedOn);
  const parts = [
    lead,
    x.kind === "movie" && x.directors.length > 0 ? t("seo.directors", { names: x.directors.slice(0, 2).join(", ") }) : null,
    x.kind === "tv" && x.creators.length > 0 ? t("seo.creators", { many: x.creators.length > 1 ? "yes" : "no", names: x.creators.slice(0, 2).join(", ") }) : null,
    x.cast.length > 0 ? t("seo.cast", { names: x.cast.slice(0, 3).join(", ") }) : null,
    wins(x.awards).join(", ") || null,
    based ? `${t("title.basedOn")}: ${based}` : null,
  ].filter((p): p is string => Boolean(p));
  // Each part a sentence: one that starts with a lowercase name («премия …») starts with a capital.
  const sentence = (p: string) => p.charAt(0).toLocaleUpperCase(locale) + p.slice(1).replace(/[.\s]+$/, "");
  const text = [...parts.map(sentence), x.overview?.trim() || null].filter(Boolean).join(". ");
  if (text.length <= DESCRIPTION_MAX) return text;
  const cut = text.slice(0, DESCRIPTION_MAX);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), DESCRIPTION_MAX - 40)).replace(/[\s,.;:—-]+$/, "")}…`;
}
