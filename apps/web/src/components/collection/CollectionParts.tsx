"use client";

import type { FilmSeriesPage } from "@lumovio/contracts";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useWatchedIds } from "@/components/library/watched";
import { GRID_COLS } from "@/components/media/card-sizes";
import { PosterCard } from "@/components/media/PosterCard";
import { useSession } from "@/components/providers/Providers";
import { cn } from "@/components/ui/cn";
import { Progress } from "@/components/ui/Progress";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Link } from "@/i18n/navigation";
import { titleHref } from "@/lib/slug";

type Part = FilmSeriesPage["parts"][number];
type Order = "release" | "story";

/** Out already: its date has come (without a date, a year before this one). */
const isOut = (p: Part, today: string) => (p.releaseDate ? p.releaseDate <= today : p.year !== null && p.year < Number(today.slice(0, 4)));

/**
 * A collection's parts as a grid of posters, each with its place and year: in the order they came out or, where the
 * collection has one, in the story's (`?order=story`; a story told in several lines — a reboot, another continuity —
 * shows each further line under its own heading). Signed in: how many are watched and the next one to watch, marked
 * on its poster (with none watched yet, the one to start with).
 */
export function CollectionParts({ parts, hasStory }: { parts: Part[]; hasStory: boolean }) {
  const t = useTranslations();
  const params = useSearchParams();
  const order: Order = hasStory && params.get("order") === "story" ? "story" : "release";
  // The page reads the order from the address; no server round trip for it.
  const setOrder = (v: Order) => window.history.replaceState(null, "", `${window.location.pathname}${v === "story" ? "?order=story" : ""}`);
  const { me } = useSession();
  const watched = useWatchedIds(
    parts.map((p) => p.id),
    Boolean(me?.activeProfile),
  ).data;
  const mixed = parts.some((p) => p.kind === "tv");
  const sorted = order === "story" ? [...parts].sort((a, b) => (a.story ?? 9_999) - (b.story ?? 9_999) || a.part - b.part) : parts;
  const placeOf = (p: Part) => (order === "story" ? (p.story ?? null) : p.part);
  // The story's lines, each in its order, in the order their first part comes in it.
  const lines: Part[][] = [];
  if (order === "story") {
    const at = new Map<number, Part[]>();
    for (const p of sorted) {
      const key = p.line ?? 1;
      let line = at.get(key);
      if (!line) {
        line = [];
        at.set(key, line);
        lines.push(line);
      }
      line.push(p);
    }
  } else lines.push(sorted);
  const today = new Date().toISOString().slice(0, 10);
  const seen = watched ? parts.filter((p) => watched.has(p.id)).length : 0;
  const next = watched ? sorted.find((p) => !watched.has(p.id) && isOut(p, today)) : undefined;
  const yearsOf = (line: Part[]) => {
    const years = line.map((p) => p.year).filter((y): y is number => y !== null);
    if (!years.length) return null;
    const from = Math.min(...years);
    const to = Math.max(...years);
    return from === to ? String(from) : t("filmSeries.years", { from, to });
  };

  return (
    <>
      {(hasStory || watched) && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
          {hasStory && (
            <SegmentedControl
              label={t("franchise.order")}
              value={order}
              onValueChange={setOrder}
              options={[
                { value: "release", label: t("franchise.byRelease") },
                { value: "story", label: t("franchise.byStory") },
              ]}
            />
          )}
          {watched && (
            <div className="flex w-full min-w-0 flex-col gap-2 sm:w-80">
              <p className="text-body-s text-text-2 tabular-nums">{t("franchise.watched", { watched: seen, count: parts.length })}</p>
              <Progress value={parts.length ? (seen / parts.length) * 100 : 0} label={t("franchise.watched", { watched: seen, count: parts.length })} />
              {next && (
                // Its own line, as tall as a target needs to be.
                <Link
                  href={titleHref(next)}
                  className="-my-1 inline-flex min-h-11 w-fit max-w-full items-center text-body-s font-semibold text-text-1 transition-colors duration-fast ease-fast hover:text-text-2 sm:min-h-8"
                >
                  <span className="truncate">{t(seen ? "franchise.nextIs" : "franchise.startIs", { title: next.title })}</span>
                </Link>
              )}
            </div>
          )}
        </div>
      )}
      {lines.map((line, i) => (
        <div key={line[0]!.id} className={cn(i > 0 && "mt-10")}>
          {i > 0 && (
            <h2 className="mb-4 text-h3 text-text-1">
              {t("franchise.otherLine")}
              {yearsOf(line) && <span className="font-normal text-text-2 tabular-nums"> · {yearsOf(line)}</span>}
            </h2>
          )}
          <ol className={cn("grid gap-x-2 gap-y-6 md:gap-x-3 xl:gap-x-4", GRID_COLS.poster)}>
            {line.map((p) => {
              const place = placeOf(p);
              const words = [place, p.year, mixed && p.kind === "tv" ? t("common.series") : null].filter((x) => x !== null && x !== undefined);
              return (
                <li key={p.id}>
                  <PosterCard title={p} subtitle={words.join(" · ")} badge={seen && p.id === next?.id ? t("franchise.next") : undefined} />
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </>
  );
}
