"use client";

import type { TitleFranchise } from "@lumovio/contracts";
import { useTranslations } from "next-intl";
import { collectionHref } from "@/lib/hub-href";
import { SeriesBanner } from "./SeriesBanner";

/**
 * The franchise or universe a title is a part of, as the film series' banner: its picture, name, how many films and
 * series over which years, this title's place in the story's order and by release, the parts around it in the order
 * the franchise is best watched in (each with its place) and the way to the franchise's page, opened in that order.
 */
export function FranchiseBanner({ franchise: f, currentId }: { franchise: TitleFranchise; currentId: string }) {
  const t = useTranslations("franchise");
  const ts = useTranslations("filmSeries");
  const { from, to } = f.years;
  const facts = [
    f.films ? ts("parts", { count: f.films }) : null,
    f.series ? t("series", { count: f.series }) : null,
    from !== null ? (to !== null && to !== from ? ts("years", { from, to }) : String(from)) : null,
  ].filter(Boolean);
  const story = f.story !== null && f.order === "story" ? t("placeStory", { n: f.story }) : null;
  const place = [story, t("placeRelease", { n: f.release })].filter(Boolean).join(" · ");
  const placeOf = new Map(f.parts.map((p) => [p.id, p.place]));
  const href = `${collectionHref({ code: f.code, name: f.name })}${f.order === "story" ? "?order=story" : ""}`;
  return (
    <SeriesBanner
      name={f.name}
      href={href}
      // Its own picture; without one, the first other part's.
      backdropPath={f.backdropPath ?? f.parts.find((p) => p.id !== currentId && p.backdropPath)?.backdropPath ?? null}
      parts={f.parts}
      currentId={currentId}
      caption={t(f.kind)}
      facts={facts.join(" · ")}
      place={place}
      allLabel={t(f.kind === "universe" ? "allUniverse" : "allFranchise")}
      currentLabel={t("thisPart")}
      note={(p) => {
        const n = placeOf.get(p.id);
        return n === undefined ? p.year : p.year ? ts("part", { part: n, year: p.year }) : String(n);
      }}
    />
  );
}
