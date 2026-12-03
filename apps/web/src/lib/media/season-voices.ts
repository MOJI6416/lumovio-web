import type { TitleVoice, TitleVoices } from "@lumovio/contracts";
import { DUBBING, isDubbing } from "./dubbing";

/*
 * A season's translations, as Lumovio's own release database has them in live releases: the studios its aired episodes
 * are in (the profile's first, in its order), and the episodes that differ from the season — those without the
 * profile's studio most of the season has.
 */

const loose = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}+]/gu, "");

/** Whether a translation is the profile's studio: the same name (spelling and "Studio" aside), or its "Dubbing". */
export function voiceIsStudio(v: Pick<TitleVoice, "studio" | "voice" | "language">, studio: string, languages: readonly string[]): boolean {
  if (isDubbing(studio)) return v.voice === "dub" && (languages.length === 0 || languages.includes(v.language));
  if (!v.studio) return false;
  const a = loose(v.studio);
  const b = loose(studio);
  return a === b || (b.length >= 4 && (a.startsWith(b) || b.startsWith(a)));
}

export interface SeasonVoice {
  /** The studio's name, or `DUBBING` for a dub without one. */
  studio: string;
  /** Whether it is one of the profile's studios. */
  yours: boolean;
  /** The aired episodes it has, in order. */
  episodes: number[];
}

export interface SeasonVoices {
  voices: SeasonVoice[];
  /** The aired episodes that differ from the season: the profile's other studio each has, or null for none of them. */
  differ: Map<number, string | null>;
}

/**
 * A season's studios in `languages` and the episodes that differ from it. `aired`: the season's aired episodes;
 * `studios`: the profile's, in its order. A translation without a studio counts only as a dub ("Dubbing").
 */
export function seasonVoices(data: TitleVoices | undefined, season: number, aired: readonly number[], studios: readonly string[], languages: readonly string[]): SeasonVoices {
  const differ = new Map<number, string | null>();
  if (!data || aired.length === 0) return { voices: [], differ };
  const airedSet = new Set(aired);
  const byEpisode = new Map<number, TitleVoice[]>();
  for (const e of data.episodes) {
    if (e.season !== season || !airedSet.has(e.episode)) continue;
    byEpisode.set(e.episode, e.voices.filter((v) => v.live > 0 && languages.includes(v.language)));
  }
  const found = new Map<string, { studio: string; voices: TitleVoice[]; episodes: Set<number>; live: number }>();
  for (const [episode, voices] of byEpisode) {
    for (const v of voices) {
      const studio = v.studio ?? (v.voice === "dub" ? DUBBING : null);
      if (!studio) continue;
      const k = v.studio ? loose(v.studio) : DUBBING;
      const f = found.get(k) ?? { studio, voices: [], episodes: new Set<number>(), live: 0 };
      f.voices.push(v);
      f.episodes.add(episode);
      f.live += v.live;
      found.set(k, f);
    }
  }
  const rank = (f: { voices: TitleVoice[] }) => studios.findIndex((s) => f.voices.some((v) => voiceIsStudio(v, s, languages)));
  const voices = [...found.values()]
    .map((f) => ({ ...f, rank: rank(f) }))
    .sort(
      (a, b) =>
        (a.rank < 0 ? studios.length : a.rank) - (b.rank < 0 ? studios.length : b.rank) ||
        b.episodes.size - a.episodes.size ||
        b.live - a.live ||
        a.studio.localeCompare(b.studio),
    )
    .map((f) => ({ studio: f.studio, yours: f.rank >= 0, episodes: [...f.episodes].sort((a, b) => a - b) }));

  // Each episode's studios of the profile; the season's is the one most of them have (the profile's order on a tie).
  const theirs = (episode: number) => studios.filter((s) => (byEpisode.get(episode) ?? []).some((v) => voiceIsStudio(v, s, languages)));
  const mine = new Map(aired.map((n) => [n, theirs(n)]));
  let main: string | null = null;
  let most = 0;
  for (const s of studios) {
    const n = [...mine.values()].filter((list) => list.includes(s)).length;
    if (n > most) [main, most] = [s, n];
  }
  if (main) for (const [n, list] of mine) if (!list.includes(main)) differ.set(n, list[0] ?? null);
  return { voices, differ };
}

/** The part of the aired episodes a studio has: all (null), a run ("3–8"), or a count ("8 of 10"). */
export function seasonShare(episodes: readonly number[], aired: readonly number[]): { from: number; to: number } | { count: number; total: number } | null {
  if (episodes.length >= aired.length) return null;
  const order = [...aired].sort((a, b) => a - b);
  const at = order.indexOf(episodes[0]!);
  const run = episodes.length >= 2 && at >= 0 && episodes.every((n, i) => order[at + i] === n);
  return run ? { from: episodes[0]!, to: episodes.at(-1)! } : { count: episodes.length, total: aired.length };
}
