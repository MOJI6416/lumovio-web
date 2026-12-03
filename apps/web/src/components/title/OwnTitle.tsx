import type { TitleV2 } from "@lumovio/contracts";
import { getLocale, getTranslations } from "next-intl/server";
import { Artwork } from "@/components/media/Artwork";
import { BRAND_NAMES, BrandMark } from "@/components/media/BrandMark";
import { PersonCard } from "@/components/media/PersonCard";
import { Row } from "@/components/media/Row";
import { jobKey } from "@/components/person/jobs";
import { ExpandableText } from "@/components/title/ExpandableText";
import { formatRuntime, latinLang } from "@/lib/format";
import { tmdbImage } from "@/lib/images";
import { elsewhere, personOfV2 } from "@/lib/v2-cards";

/**
 * A title the catalog knows from its own sources only (no TMDB's details): its page shows what there is — the name,
 * the type, the year, the length and the genres, IMDb's score, the overview, who is in it and who made it, and where it
 * is on other sites. The same order as a full title's page; sections without anything aren't there.
 */
export async function OwnTitle({ t: title }: { t: TitleV2 }) {
  const t = await getTranslations();
  const locale = await getLocale();
  const kind = title.isAnime ? t("common.anime") : title.kind === "movie" ? t("common.movie") : t("common.series");
  const runtime = formatRuntime(title.runtime, (k, v) => t(k as "common.minutes", v));
  const genres = title.genreNames.map((g) => g.name).join(", ");
  const facts = [kind, title.year, runtime, genres].filter(Boolean);
  const imdb = title.scores.imdb;
  const one = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const compact = new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 });
  const art = title.posterPath ? tmdbImage(title.posterPath, "w342") : null;
  const links = elsewhere(title.externalIds, "title", title.kind === "tv");
  // Who made it, each once with every job they had ("Director, Screenplay").
  const made = new Map<string, { p: (typeof title.crew)[number] | (typeof title.creators)[number]; jobs: string[] }>();
  for (const c of title.creators) made.set(c.id, { p: c, jobs: ["Creator"] });
  for (const c of title.crew) {
    const m = made.get(c.id);
    if (m) m.jobs.push(c.job);
    else made.set(c.id, { p: c, jobs: [c.job] });
  }
  const job = (j: string) => (jobKey(j) ? t(`personPage.${jobKey(j)}` as "personPage.colleagues") : j);
  return (
    <div className="flex flex-col gap-10 pb-16 md:gap-12">
      <section className="page-x mx-auto grid w-full max-w-media gap-6 pt-6 md:grid-cols-[minmax(0,12rem)_1fr] md:gap-10 md:pt-10">
        {art && <Artwork shape="poster" src={art} placeholder={title.kind} priority className="w-32 rounded-md md:w-48" />}
        <div className={art ? "min-w-0" : "min-w-0 md:col-span-2"}>
          <h1 className="text-h1 text-text-1" lang={latinLang(title.title, locale)}>
            {title.title}
          </h1>
          {title.originalTitle && title.originalTitle !== title.title && (
            <p className="mt-1 text-body text-text-3" lang={title.originalLanguage ?? undefined}>
              {title.originalTitle}
            </p>
          )}
          <p className="mt-3 text-body text-text-2">{facts.join(" · ")}</p>
          {imdb && (
            <p className="mt-3 flex items-center gap-2 text-body text-text-1">
              <BrandMark brand="imdb" />
              <span className="tabular-nums">
                {one.format(imdb.value)}
                <span className="text-text-3">/10</span>
              </span>
              {imdb.votes ? <span className="text-text-3 tabular-nums">· {compact.format(imdb.votes)}</span> : null}
            </p>
          )}
          {title.overview && (
            <div className="mt-4 max-w-measure">
              <ExpandableText text={title.overview} lines={4} label={t("titlePage.readOverview")} className="text-body text-text-2" />
            </div>
          )}
        </div>
      </section>
      {title.cast.length > 0 && (
        <Row id="cast" kind="person" title={t("title.cast")}>
          {title.cast.map((c) => (
            <PersonCard key={c.id} person={personOfV2(c)} subtitle={c.character ?? undefined} />
          ))}
        </Row>
      )}
      {made.size > 0 && (
        <Row id="crew" kind="person" title={t("title.crew")}>
          {[...made.values()].map(({ p, jobs }) => (
            <PersonCard key={p.id} person={personOfV2(p)} subtitle={[...new Set(jobs)].map(job).join(", ")} />
          ))}
        </Row>
      )}
      {links.length > 0 && (
        <section aria-labelledby="elsewhere-h" className="page-x mx-auto w-full max-w-media">
          <h2 id="elsewhere-h" className="mb-3 text-h2 text-text-1">
            {t("title.externalLinks")}
          </h2>
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            {links.map((l) => (
              <li key={l.brand}>
                <a href={l.url} target="_blank" rel="noopener noreferrer" className="text-body text-text-1 underline decoration-line-2 underline-offset-4 hover:decoration-text-1">
                  {BRAND_NAMES[l.brand]}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
