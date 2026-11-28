/*
 * The seasons and episodes a release name states: its own module, so the places that only ask whether a copy
 * holds a season (the title's copies, lib/watch-state) don't load the whole release ranking (./releases).
 */
import { holdsSeason, packOf } from "@lumovio/contracts/release-packs";

export { holdsSeason, type PackInfo, packOf } from "@lumovio/contracts/release-packs";

/**
 * A whole torrent holds a series' season unless its release name says it holds others only:
 * a season-1 pack is no copy of season 2, so the title searches for season 2 and the player doesn't offer
 * season 1's files. A server's copy (Jellyfin, Plex) isn't judged by a name.
 */
export function holdsByName(s: { kind: string; label: string | null }, season: number): boolean {
  return s.kind !== "torrserver" || !s.label || holdsSeason(packOf(s.label), season) !== false;
}

/** The copies of a series' season (`holdsByName`), as `titleCopies` and `useTitleAvailability` take them; null for a film. */
export const seasonCopies = (season: number | null | undefined) => (season == null ? null : (s: { kind: string; label: string | null }) => holdsByName(s, season));
