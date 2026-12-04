"use client";

import type { MediaKind } from "@lumovio/contracts";
import { BRAND_NAMES, type Brand } from "@/components/media/BrandMark";
import { useHydrated } from "./hydrated";
import { useTitleExternal } from "./ratings";
import { SiteTile } from "./SiteTile";

/** Cross-links to other film databases (Letterboxd, Kinopoisk, MyAnimeList…) found via Wikidata, beside TMDB's own: tiles. */
export function ExternalLinks({ kind, tmdbId, exclude }: { kind: MediaKind; tmdbId: number | string; exclude: string[] }) {
  const q = useTitleExternal(kind, tmdbId);
  const hydrated = useHydrated();
  const links = hydrated ? (q.data?.links ?? []).filter((l) => !exclude.includes(l.source)) : [];
  return (
    <>
      {links.map((l) =>
        l.source in BRAND_NAMES ? <SiteTile key={l.url} href={l.url} brand={l.source as Brand} /> : <SiteTile key={l.url} href={l.url} label={l.source} />,
      )}
    </>
  );
}
