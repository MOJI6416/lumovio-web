"use client";

import type { TitleSummary } from "@lumovio/contracts";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Artwork } from "@/components/media/Artwork";
import { buttonClass } from "@/components/ui/button-class";
import { cn } from "@/components/ui/cn";
import { Link } from "@/i18n/navigation";
import { backdropSrcSet, posterSrcSet, tmdbImage } from "@/lib/images";
import { titleHref } from "@/lib/slug";

/** Parts shown around this one: on a wide screen, on a phone. */
const AROUND = 5;
const AROUND_PHONE = 3;

/** Where a run of `size` items around the `at`-th of `count` starts: it holds the item, centred where it can be. */
const runStart = (at: number, size: number, count: number) => Math.min(Math.max(0, at - Math.floor(size / 2)), Math.max(0, count - size));

/**
 * The film series a title is a part of, as a banner rather than a shelf: the series' picture, its name, how many films
 * over which years, the parts around this one (this one raised and named, the others links to their pages) and the way
 * to the series' page. A franchise or a universe (./FranchiseBanner) is the same banner with its own words.
 */
export function SeriesBanner({
  name,
  href,
  backdropPath,
  parts,
  currentId,
  caption,
  facts,
  place,
  allLabel,
  currentLabel,
  note,
}: {
  name: string;
  href: string | null;
  backdropPath: string | null;
  /** All the parts in the order they came out, this one too. */
  parts: TitleSummary[];
  currentId: string;
  /** What it is, over the name, in place of "Film series". */
  caption?: string;
  /** The line under the name, in place of the films' count and years. */
  facts?: ReactNode;
  /** A line under the facts: this title's place in the order. */
  place?: ReactNode;
  /** The button's words, in place of "Whole series". */
  allLabel?: string;
  /** What this one's poster says under it, in place of "This film". */
  currentLabel?: string;
  /** What a part's poster says under it, in place of its year. */
  note?: (p: TitleSummary) => ReactNode;
}) {
  const t = useTranslations("filmSeries");
  const art = tmdbImage(backdropPath, "w1280");
  const at = Math.max(0, parts.findIndex((p) => p.id === currentId));
  const start = runStart(at, AROUND, parts.length);
  const phoneStart = runStart(at, AROUND_PHONE, parts.length);
  const years = parts.map((p) => p.year).filter((y): y is number => y !== null);
  const from = years.length ? Math.min(...years) : null;
  const to = years.length ? Math.max(...years) : null;
  return (
    <div className="page-x">
    <section aria-labelledby="series-h" className="stage relative isolate overflow-hidden rounded-md bg-stage">
      {/* The series' picture: a 2:1 band over the text on a narrow screen; from md 72 % of the width on the end side, its
          start edge faded, the text before it. Dimmed so the text and the posters on it read. */}
      {art && (
        <img
          src={art}
          srcSet={backdropSrcSet(backdropPath)}
          sizes="(min-width: 48rem) 72vw, 100vw"
          alt=""
          loading="lazy"
          decoding="async"
          className="-z-10 aspect-2/1 w-full object-cover opacity-70 max-md:mask-b-from-50% md:absolute md:inset-y-0 md:end-0 md:aspect-auto md:h-full md:w-[72%] md:ltr:mask-l-from-60% md:rtl:mask-r-from-60%"
        />
      )}
      {/* The years under the posters on a light picture: the stage rises from the bottom under them. */}
      {art && <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-1/2 bg-linear-to-t from-stage/80 to-transparent max-md:hidden" />}
      <div className={cn("relative flex flex-col gap-6 p-4 md:min-h-62 md:flex-row md:items-center md:justify-between md:gap-10 md:p-10", art && "-mt-8 pt-0 md:mt-0 md:pt-10")}>
        <div className="min-w-0">
          <p className="text-caption text-text-2">{caption ?? t("caption")}</p>
          <h2 id="series-h" className="mt-1 text-balance text-h2 text-text-1 md:text-h1">
            {name}
          </h2>
          <p className="mt-2 text-body text-text-2 tabular-nums">
            {facts ?? (
              <>
                {t("parts", { count: parts.length })}
                {from !== null && (
                  <>
                    <span aria-hidden> · </span>
                    {to !== null && to !== from ? t("years", { from, to }) : from}
                  </>
                )}
              </>
            )}
          </p>
          {place && <p className="mt-1 text-body text-text-1 tabular-nums">{place}</p>}
          {href && (
            <Link href={href} className={buttonClass("secondary", "md", "mt-4")}>
              {allLabel ?? t("all")}
            </Link>
          )}
        </div>
        <ol className="flex shrink-0 items-end gap-3 pt-3 md:gap-4">
          {parts.slice(start, start + AROUND).map((p, k) => {
            const i = start + k;
            const onPhone = i >= phoneStart && i < phoneStart + AROUND_PHONE;
            const current = i === at && p.id === currentId;
            const poster = (
              <Artwork
                shape="poster"
                src={tmdbImage(p.posterPath, "w342")}
                srcSet={posterSrcSet(p.posterPath)}
                sizes="112px"
                alt={p.title}
                placeholder={p.kind}
                className={cn("rounded-sm shadow-float", current ? "ring-2 ring-text-1" : "opacity-85 transition-[opacity,scale,box-shadow] group-hover/card:opacity-100 group-focus-visible/link:opacity-100")}
              />
            );
            return (
              <li key={p.id} aria-current={current ? "page" : undefined} className={cn("w-24 shrink-0 md:w-28", !onPhone && "max-md:hidden", current && "-translate-y-3")}>
                {current ? (
                  poster
                ) : (
                  <Link href={titleHref(p)} className="group/link group/card block rounded-sm focus-visible:outline-none">
                    {poster}
                  </Link>
                )}
                <p className={cn("mt-2 text-center text-caption", current ? "text-text-1" : "text-text-2")}>{current ? (currentLabel ?? t("thisPart")) : ((note ? note(p) : p.year) ?? "\u00a0")}</p>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
    </div>
  );
}
