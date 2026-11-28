import type { OwnReleases } from "@lumovio/contracts";
import { api } from "@/lib/api";
import type { TsSearchResult } from "./torrserver";

/*
 * Lumovio's own release database: the releases its service keeps for a title, each with a magnet the account's own
 * TorrServer can add — listed at once, before (or without) the account's search of its indexers.
 */

/** A title's releases from the database as search results; none on any failure (the account's search still runs). */
export async function ownResults(titleId: string, signal?: AbortSignal): Promise<TsSearchResult[]> {
  try {
    const r = await api<OwnReleases>(`/api/releases/title/${encodeURIComponent(titleId)}`, { signal });
    return r.releases.map((x) => ({ title: x.name, link: x.magnet, hash: x.hash, size: x.size, seeders: x.seeders, peers: x.peers, tracker: x.tracker, published: x.published }));
  } catch {
    return [];
  }
}

const near = (a: number | null, b: number | null) => a !== null && b !== null && Math.abs(a - b) <= Math.max(1 << 20, 0.01 * Math.max(a, b));
const nameOf = (s: string) => s.toLowerCase().replace(/[._\s]+/g, " ").trim();

/**
 * A search's results with the database's ones it lacks. A torrent both have stays the search's (its link is the account's
 * own indexer's): by its hash, or — a result without one — by its name and size.
 */
export function withOwn(found: readonly TsSearchResult[], own: readonly TsSearchResult[]): TsSearchResult[] {
  if (own.length === 0) return [...found];
  const hashes = new Set(found.flatMap((r) => (r.hash ? [r.hash.toLowerCase()] : [])));
  const named = found.filter((r) => !r.hash).map((r) => ({ name: nameOf(r.title), size: r.size }));
  const extra = own.filter((o) => !(o.hash && hashes.has(o.hash.toLowerCase())) && !named.some((n) => n.name === nameOf(o.title) && near(n.size, o.size)));
  return [...found, ...extra];
}
