import type { Availability, ReleaseQuality, TitleDetails, TitleSummary } from "@lumovio/contracts";
import {
  bestVoiceIn,
  creditsStudio,
  DUBBING,
  holdsSeason,
  isDubbing,
  LANG_ONLY,
  LANG_WORDS,
  NOT_A_CREDIT,
  namedTracks,
  type PackInfo,
  type PictureSource,
  parseRelease,
  type ReleaseInfo,
  type ReleaseTrack,
  SOURCES,
  sameTitleResults,
  tracksOf,
  VOICE_STUDIOS,
  type Voice,
  VOICES,
  voiceOfToken,
} from "@lumovio/contracts/release-names";
import type { TsSearchResult } from "./torrserver";

export {
  creditsStudio,
  DUBBING,
  endedIn,
  type HdrFormat,
  holdsSeason,
  isDubbing,
  isSameTitle,
  namedTracks,
  type PackInfo,
  type PictureSource,
  packOf,
  parseRelease,
  RESOLUTION_LABEL,
  type ReleaseInfo,
  type ReleaseTrack,
  sameTitleResults,
  VOICE_STUDIOS,
  type Voice,
} from "@lumovio/contracts/release-names";

/**
 * The query the sources screen starts with: the original title, and a film's year. An original title
 * in another script (葬送のフリーレン) is not what trackers write, so the localized one is used then.
 */
export function torrentQuery(d: Pick<TitleDetails, "title" | "originalTitle" | "kind" | "year">): string {
  const original = d.originalTitle && /^[\p{Script=Latin}\p{Script=Cyrillic}\p{N}\p{P}\p{Zs}\p{S}]+$/u.test(d.originalTitle) ? d.originalTitle : null;
  return `${original ?? d.title}${d.kind === "movie" && d.year ? ` ${d.year}` : ""}`;
}

export interface ReleasePrefs {
  /** Audio languages in the profile's order of preference (ISO 639-1). */
  languages: string[];
  /** Dubbing and voice-over studios in the profile's order of preference. */
  studios: string[];
  /** How the picture version is picked: the profile's default, or another one for this viewing. */
  quality: ReleaseQuality;
  /**
   * This device: decodes HEVC (most 4K releases are HEVC), shows HDR, has a 4K screen, decodes Dolby Vision without an
   * HDR10 base; and whether 4K HEVC plays smoothly by the browser's MediaCapabilities (`uhdSmoothNow`; null or left out:
   * not known, which changes nothing); decodes AV1, HEVC in 10 bits (`hevc10`), 4K HEVC at all (`uhdDecodesNow`) —
   * left out or null: not known.
   */
  device: { hevc: boolean; hdr: boolean; uhd: boolean; dolbyVision: boolean; uhdSmooth?: boolean | null; av1?: boolean; hevc10?: boolean; uhdDecodes?: boolean | null; uhd10Decodes?: boolean | null };
  /** Trackers whose torrents this device's TorrServer couldn't add lately (`tracker-adds`): their releases come after. */
  failingTrackers?: ReadonlySet<string>;
  /**
   * The most this device got from the TorrServer per second (`line-speed`), null when no playback told it: in "Auto", a
   * release whose bitrate it doesn't carry comes after one it does, as 4K does on a screen without it.
   */
  lineBps?: number | null;
  /**
   * The audio this profile picked for this title on this device (`voice-memory`, a `voiceKeys` key): its option comes
   * first wherever an option is offered with nothing chosen. Null or left out: none was picked.
   */
  voice?: string | null;
}

/**
 * A release's bytes per second: its size over the film's runtime, or over its episodes' for a series (the runtime is an
 * episode's then, and the name has to say how many it holds); null when either isn't known.
 */
export function releaseBps(pack: PackInfo, size: number | null, kind: "movie" | "tv", runtimeMin: number | null | undefined): number | null {
  if (!size || !runtimeMin || runtimeMin <= 0) return null;
  if (kind === "movie") return size / (runtimeMin * 60);
  const e = pack.episodes;
  if (!e || e.open) return null;
  const n = e.to - e.from + 1;
  return n > 0 ? size / (n * runtimeMin * 60) : null;
}

/** A release the line can't carry: its bitrate past 85 % of what this device got from the server (only in "Auto"). */
const tooHeavy = (bps: number | null, prefs: Pick<ReleasePrefs, "quality" | "lineBps">) => prefs.quality === "auto" && Boolean(prefs.lineBps) && bps !== null && bps > prefs.lineBps! * 0.85;

/** Dynamic range as the name states it: HDR (HDR10/HLG-style, Dolby Vision with such a base too), Dolby Vision alone, or SDR. */
export type Range = "hdr" | "dv" | "sdr";

/** The release's dynamic range, or null when its name says nothing. */
export function rangeOf(info: Pick<ReleaseInfo, "hdrFormats" | "sdr">): Range | null {
  if (info.hdrFormats.some((f) => f !== "dv")) return "hdr";
  if (info.hdrFormats.includes("dv")) return "dv";
  return info.sdr ? "sdr" : null;
}

/**
 * A picture version: resolution and dynamic range ("2160-hdr", "2160-sdr", "2160" when the name says
 * nothing, "1080"). Below 4K, SDR said and nothing said are one version: that is what such releases are.
 */
export function pictureKey(info: Pick<ReleaseInfo, "resolution" | "hdrFormats" | "sdr">): string {
  const range = rangeOf(info);
  const res = info.resolution ?? 0;
  return range === null || (range === "sdr" && res !== 2160) ? String(res) : `${res}-${range}`;
}

/**
 * Whether this device plays the picture, as far as the name tells: "poor" when it shows it can't
 * (HEVC or AV1 without a decoder, 10-bit HEVC where it decodes 8 bits only, 4K HEVC — or 4K naming no codec — where it
 * doesn't decode 4K, or 4K in 10 bits or HDR where it decodes 4K in 8 bits only, Dolby Vision alone without support), "unknown" for 4K that names no codec on a device without HEVC
 * (most 4K is HEVC). The file itself is checked only when it is prepared.
 */
export type Fit = "ok" | "unknown" | "poor";

export function fitOf(info: ReleaseInfo, device: ReleasePrefs["device"]): Fit {
  if (info.codec === "hevc" && !device.hevc) return "poor";
  if (info.codec === "hevc" && info.tenBit && device.hevc10 === false) return "poor";
  if (info.resolution === 2160 && (info.codec === "hevc" || info.codec === null) && device.uhdDecodes === false) return "poor";
  if (info.resolution === 2160 && (info.codec === "hevc" || info.codec === null) && (info.tenBit || info.hdrFormats.length > 0) && device.uhd10Decodes === false) return "poor";
  if (info.codec === "av1" && device.av1 === false) return "poor";
  if (rangeOf(info) === "dv" && !device.dolbyVision) return "poor";
  if (info.resolution === 2160 && info.codec === null && !device.hevc) return "unknown";
  return "ok";
}

export interface RankedRelease {
  result: TsSearchResult;
  info: ReleaseInfo;
  /** The first of the profile's languages the release has, or null. */
  language: string | null;
  /** The first of the profile's studios the release credits, or null. */
  studio: string | null;
  /** The release's `pictureKey`. */
  picture: string;
  /**
   * The floor the profile's order of studios holds within (`floorOf`): 2 — plays here and HD, 1 — plays here in SD or
   * a picture the name doesn't state, 0 — this device can't play it. A studio further down the order wins only by this.
   */
  floor: 0 | 1 | 2;
  /** Every tracker it is on failed to add a torrent here lately (`ReleasePrefs.failingTrackers`): it likely won't add. */
  unreachable: boolean;
  /**
   * How well its picture suits this device and the quality mode, higher better: it surely plays here (`fit`), then the
   * mode's resolution order (`resolutionOrder`: 1080p before 4K where 4K doesn't fit) and the dynamic range the screen
   * shows. A film's default cut is chosen among the cuts whose best release suits as well as the best of all
   * (`defaultCut`): a cut found only in 4K HDR isn't a 1080p screen's default.
   */
  suits: number;
  fit: Fit;
  /** The indexer reports no seeders: listed last and never recommended. Unknown seeders are not zero. */
  dead: boolean;
  /** For a wanted episode: whether the release holds its season by the name (`holdsSeason`); null when not asked or not said. */
  holds: boolean | null;
  /** What it is ranked by, in order, higher first (see `rankReleases`). */
  rank: number[];
}

const VOICE_SCORE: Record<Voice, number> = { dub: 5, mvo: 4, dvo: 3, avo: 2, vo: 1 };
const FIT_SCORE: Record<Fit, number> = { ok: 2, unknown: 1, poor: 0 };
const UNKNOWN_SIZE = -Number.MAX_SAFE_INTEGER;

/**
 * The floor the profile's order of studios holds within (`RankedRelease.floor`): its first studio wins over its second
 * at any comparable picture — 720p, 1080p and 4K are all comparable, so a 1080p LostFilm beats a 4K HDRezka — but a
 * release this device plays wins over one it can't (`fitOf` "poor"), and one in HD over one in SD or of a picture its
 * name doesn't state (a studio's only DVDRip loses to another studio's 1080p). "Smaller file" asks for no quality, so
 * it holds only the first.
 */
function floorOf(info: Pick<ReleaseInfo, "resolution">, fit: Fit, prefs: Pick<ReleasePrefs, "quality">): 0 | 1 | 2 {
  if (fit === "poor") return 0;
  return prefs.quality === "small" || (info.resolution ?? 0) >= 720 ? 2 : 1;
}

/**
 * How alive a release's swarm is, by the seeders its indexer counts (an unknown count is not weak): 0 — almost dead (one
 * or two), 1 — thin (under ten), 2 — alive. "4K with 2 peers is worse
 * than Full HD with 20" — an almost dead release never wins over a live one, whatever its picture or studio (`rankReleases`),
 * and among releases of one picture a thin swarm comes after a live one before the source decides (`pictureRank`).
 */
const WEAK_SWARM = 3;
const LIVE_SWARM = 10;
export const swarmOf = (seeders: number | null): 0 | 1 | 2 => (seeders === null ? 2 : seeders < WEAK_SWARM ? 0 : seeders < LIVE_SWARM ? 1 : 2);

/**
 * Where the picture comes from, as "auto" wants it — "what loads at your speed" (Settings → quality): a disc's encode,
 * then a streaming service's file, and only then the disc untouched, whose 30–40 Mbit/s at 1080p (60–90 at 4K) stalls
 * where an encode of the same picture plays (Remux 1080p of a film: 35–55 GB, its BDRip 8–15). "Best" keeps `SOURCES`.
 */
const AUTO_SOURCES: PictureSource[] = ["bluray", "webdl", "remux", "webrip", "hdtv", "dvd"];

/** Whether "auto" puts 4K first: the screen shows it, the device decodes HEVC, and the browser doesn't say it stutters. */
const uhdFits = (d: ReleasePrefs["device"]) => d.uhd && d.hevc && d.uhdSmooth !== false;

/** Resolutions, most wanted first: in "auto", 4K first only where it fits this device (`uhdFits`). */
function resolutionOrder(prefs: ReleasePrefs): (number | null)[] {
  return prefs.quality === "auto" && !uhdFits(prefs.device) ? [1080, 2160, 720, null, 480] : [2160, 1080, 720, null, 480];
}

/**
 * The picture part of the rank, by the quality mode. "auto" and "best": resolution in the mode's order,
 * then HDR only on a screen that shows it (an SDR screen gets the SDR version), then how alive the swarm is (`swarmOf`),
 * then the source — "auto" an encode before the untouched disc (`AUTO_SOURCES`), "best" the disc first; "best"
 * also takes a film's bigger file (an episode's bitrate can't be told from a season pack's size).
 * "small": how alive the swarm is, then the smallest known size, unknown sizes last.
 */
function pictureRank(info: ReleaseInfo, size: number | null, seeders: number | null, prefs: ReleasePrefs, movie: boolean, heavy = false): number[] {
  const order = resolutionOrder(prefs);
  const res = order.length - order.indexOf(info.resolution);
  const range = rangeOf(info);
  const dynamic = range === "hdr" || range === "dv" ? (prefs.device.hdr ? 2 : 0) : 1;
  const healthy = swarmOf(seeders);
  const sources = prefs.quality === "auto" ? AUTO_SOURCES : SOURCES;
  const source = info.source ? sources.length - sources.indexOf(info.source) : 0;
  // "Smaller file" asks for the smallest file of the live ones: almost dead ones aside, size decides.
  if (prefs.quality === "small") return [healthy > 0 ? 1 : 0, size ? -size : UNKNOWN_SIZE, res, dynamic, source];
  if (prefs.quality === "best") return [res, dynamic, healthy, source, movie && size ? size : 0];
  // "Auto": what the line carries before what it doesn't (`ReleasePrefs.lineBps`), then the picture as above.
  return [heavy ? 0 : 1, res, dynamic, healthy, source];
}

/** `RankedRelease.suits`: the fit, then — but for "Smaller file", which asks for no picture — resolution and range. */
function suitsOf(info: ReleaseInfo, fit: Fit, prefs: ReleasePrefs, heavy: boolean): number {
  if (prefs.quality === "small") return FIT_SCORE[fit];
  const order = resolutionOrder(prefs);
  const range = rangeOf(info);
  const dynamic = range === "hdr" || range === "dv" ? (prefs.device.hdr ? 2 : 0) : 1;
  return FIT_SCORE[fit] * 1000 + (heavy ? 0 : 100) + (order.length - order.indexOf(info.resolution)) * 10 + dynamic;
}

function compareRank(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return b[i]! - a[i]!;
  return 0;
}

/**
 * Releases of this title, best for this profile and device first. In order: alive (no seeders sinks to
 * the end), one of the profile's audio languages (earlier ones first), not a cinema recording, not almost dead (one or
 * two seeders, `swarmOf`: "4K with 2 peers is worse than Full HD with 20"), the floor (`floorOf`: plays here, then HD),
 * one of its studios (earlier ones first), the kind of translation (only where no studio of the profile is credited: a
 * studio's own track is heard whatever kind the name writes, or doesn't, beside it), a picture this device surely plays,
 * the picture by the quality mode (`pictureRank`: resolution, dynamic range, how alive the swarm is, the source or the
 * size), for a series a pack before a single episode (the next episodes come with it), and seeders as the indexer reports
 * them for releases equal in all of that; the sort is stable after that. Results for other titles are left out. With a wanted `season` (and `episode`), a release whose name says it holds other seasons (or other episodes of
 * that season) only sinks below the rest, like one without seeders, and is never recommended. `fileOf`: the audio
 * tracks its file was read to have (a release already on the profile's server, `fileTracks`), else null — the name's
 * "6x MVO" then credits the studios the file names.
 */
export function rankReleases(
  results: TsSearchResult[],
  d: Pick<TitleSummary, "title" | "originalTitle" | "kind" | "year" | "originalLanguage"> & Partial<Pick<TitleDetails, "status" | "seasons" | "runtime" | "localTitles">>,
  prefs: ReleasePrefs,
  season: number | null = null,
  episode: number | null = null,
  fileOf: ((r: TsSearchResult) => readonly string[] | null | undefined) | null = null,
): RankedRelease[] {
  const own = sameTitleResults(results, d).map((result) => ({ result, info: withFileTracks(parseRelease(result.title, result.tracker, d.originalLanguage), fileOf?.(result), d.originalLanguage) }));
  const kinds = studioKinds(own.map((x) => x.info));
  return own
    .map(({ result, info: named }) => {
      const info = withStudioKinds(named, kinds);
      const i = prefs.languages.findIndex((l) => info.languages.includes(l));
      // "Dubbing": a dub in the language the release is the profile's by (a Ukrainian dub doesn't make a Russian release dubbed).
      const dubbed = info.tracks.length ? info.tracks.some((t) => t.voice === "dub" && (i < 0 || t.language === null || t.language === prefs.languages[i])) : info.voice === "dub";
      const j = prefs.studios.findIndex((s) =>
        isDubbing(s) ? dubbed : creditsStudio(result.title, s) || info.tracks.some((t) => (t.studio !== null && creditsStudio(t.studio, s)) || (t.credit !== null && creditsStudio(t.credit, s))),
      );
      // Without a studio of the profile: the best translation in the profile's language the release has (its tracks say
      // which), else the release's best one. A studio of the profile decides by itself: "MVO (LostFilm)" and LostFilm's
      // own "rus 1080p WEBDL (LostFilm)" are the same track, and the picture tells them apart (Dexter: Resurrection).
      // Tracks listed in that language speak for it alone: a Russian dub doesn't make a Ukrainian track without a kind a
      // dub ("Dub (Red Head Sound) + Цікава Ідея" for "uk, ru").
      const listed = i >= 0 && info.tracks.some((t) => t.language === prefs.languages[i]);
      const kind = j >= 0 ? null : listed ? bestVoiceIn(info, prefs.languages[i]!) : ((i >= 0 ? bestVoiceIn(info, prefs.languages[i]!) : null) ?? info.voice);
      const fit = fitOf(info, prefs.device);
      const floor = floorOf(info, fit, prefs);
      const dead = result.seeders === 0;
      const heavy = tooHeavy(releaseBps(info.pack, result.size, d.kind, d.runtime), prefs);
      // Every tracker it is on gave TorrServer no torrent lately: after the others, as an almost dead one is.
      const failing = prefs.failingTrackers;
      const unreachable = Boolean(failing?.size) && (result.origins?.map((o) => o.tracker) ?? [result.tracker]).every((t) => t !== null && failing!.has(t));
      const holds = season !== null ? holdsSeason(info.pack, season, episode) : null;
      // A pack before a single episode (the next ones are there too); how big a pack is decides nothing.
      const e = info.pack.episodes;
      const held = season === null ? 0 : e?.bySeason && !e.open && e.from === e.to ? 0 : 1;
      const rank = [
        dead || holds === false ? 0 : 1,
        i >= 0 ? prefs.languages.length - i : 0,
        info.cam ? 0 : 1,
        swarmOf(result.seeders) === 0 ? 0 : 1,
        unreachable ? 0 : 1,
        floor,
        j >= 0 ? prefs.studios.length - j : 0,
        kind ? VOICE_SCORE[kind] : 0,
        FIT_SCORE[fit],
        ...pictureRank(info, result.size, result.seeders, prefs, d.kind === "movie", heavy),
        held,
        result.seeders ?? -1,
      ];
      return { result, info, language: i >= 0 ? prefs.languages[i]! : null, studio: j >= 0 ? prefs.studios[j]! : null, picture: pictureKey(info), floor, unreachable, suits: suitsOf(info, fit, prefs, heavy), fit, dead, holds, rank };
    })
    .sort((a, b) => compareRank(a.rank, b.rank));
}

/**
 * The kind of translation each studio does, as the names of one search pair them ("Dub (Red Head Sound)"): the kind
 * most names give it. For a name that credits the studio without a kind ("WEB-DL [H.264/1080p] RHS"), which would
 * otherwise rank below the same studio's track named "Dub" whatever its picture.
 */
function studioKinds(infos: readonly ReleaseInfo[]): Map<string, Voice> {
  const counts = new Map<string, Map<Voice, number>>();
  for (const info of infos)
    for (const t of info.tracks) {
      if (!t.studio || !t.voice) continue;
      const m = counts.get(t.studio) ?? new Map<Voice, number>();
      m.set(t.voice, (m.get(t.voice) ?? 0) + 1);
      counts.set(t.studio, m);
    }
  return new Map([...counts].map(([studio, m]) => [studio, [...m].sort((a, b) => b[1] - a[1] || VOICES.indexOf(a[0]) - VOICES.indexOf(b[0]))[0]![0]]));
}

/** A name's studio tracks without a kind take the kind the search gives the studio (`studioKinds`); the name's best kind follows. */
function withStudioKinds(info: ReleaseInfo, kinds: ReadonlyMap<string, Voice>): ReleaseInfo {
  if (!info.tracks.some((t) => t.studio && !t.voice && kinds.has(t.studio))) return info;
  const tracks = info.tracks.map((t) => (t.studio && !t.voice && kinds.has(t.studio) ? { ...t, voice: kinds.get(t.studio)! } : t));
  const studioVoices = { ...info.studioVoices };
  for (const t of tracks) if (t.studio && t.voice && !studioVoices[t.studio]) studioVoices[t.studio] = t.voice;
  const voice = VOICES.find((v) => v === info.voice || tracks.some((t) => t.voice === v)) ?? null;
  return { ...info, tracks, studioVoices, voice };
}

/**
 * The kind of translation a studio does in a release: paired in the name, or the release's own kind
 * when it credits that one studio only; null when the name doesn't tell (never another studio's kind).
 */
export function kindOf(info: ReleaseInfo, studio: string): Voice | null {
  const known = VOICE_STUDIOS.find((s) => s.name.toLowerCase() === studio.toLowerCase())?.name ?? studio;
  const track = info.tracks.find((t) => t.studio === known);
  if (track) return track.voice;
  return info.studioVoices[known] ?? (info.studios.length <= 1 ? info.voice : null);
}

/** The release to recommend: the first ranked one, unless nothing is alive (or holds the wanted season). */
export function bestOf(ranked: RankedRelease[]): RankedRelease | undefined {
  const x = ranked[0];
  return x && !x.dead && x.holds !== false ? x : undefined;
}

/**
 * What the audio of a release has to do with the profile: one of its studios ("your dubbing"), or only
 * one of its languages ("your language") — a language match alone is never called the profile's dubbing.
 */
export function audioMatch(x: RankedRelease): { kind: "studio"; studio: string } | { kind: "language"; language: string } | null {
  if (x.studio) return { kind: "studio", studio: x.studio };
  return x.language ? { kind: "language", language: x.language } : null;
}

/**
 * The keys of the audio options a release belongs to, "<language>|<studio or kind>": one per track the name lists,
 * each in its own language (a Russian studio's track is a Russian option, whatever the profile's language);
 * a name that lists none is an option of the profile's language it has, with its kind, or of none.
 */
export function voiceKeys(x: Pick<RankedRelease, "info" | "language">): string[] {
  const tracks = namedTracks(x.info);
  if (tracks.length === 0) return [`${x.language ?? ""}|${kindKey(x.info.voice)}`];
  return [...new Set(tracks.map((t) => `${t.language ?? ""}|${t.studio ?? kindKey(t.voice)}`))];
}

/**
 * A kind of translation as an audio option of its own: a dub only. "Multi-voice", "two-voice", "author's" (MVO, DVO, AVO,
 * VO) say that studios or authors are inside, not which: such a track is an option of its
 * language alone ("Russian"), and its studios come from the file once it is read.
 */
const kindKey = (voice: Voice | null) => (voice === "dub" ? "dub" : "");

export interface PictureVersion {
  /** `pictureKey`. */
  key: string;
  resolution: ReleaseInfo["resolution"];
  range: Range | null;
  /** Its best release, in `rankReleases` order. */
  best: RankedRelease;
  count: number;
}

export interface VoiceOption {
  /** What `voiceKeys` gives its releases. */
  key: string;
  /** The studio, or null for a translation no known studio is credited with. */
  studio: string | null;
  voice: Voice | null;
  /** The language of this option's track (its studio's, or the one written next to it), or null when the name doesn't tell. */
  language: string | null;
  /** The best release with it, in `rankReleases` order. */
  best: RankedRelease;
  /** Every picture version it comes in, lowest resolution first (1080p · 4K SDR · 4K HDR). */
  versions: PictureVersion[];
}

/** Whether an audio option is a studio of the profile's: "Dubbing" is any option whose translation is a dub. */
export const optionIsStudio = (o: Pick<VoiceOption, "studio" | "voice">, studio: string) => (isDubbing(studio) ? o.voice === "dub" : o.studio !== null && creditsStudio(o.studio, studio));

const RANGE_ORDER: (Range | null)[] = [null, "sdr", "hdr", "dv"];

/** Picture versions of some releases, lowest resolution first and unknown resolution last; each with its best release. */
export function pictureVersions(ranked: RankedRelease[]): PictureVersion[] {
  const out = new Map<string, PictureVersion>();
  for (const x of ranked) {
    const v = out.get(x.picture);
    if (v) v.count++;
    else out.set(x.picture, { key: x.picture, resolution: x.info.resolution, range: rangeOf(x.info), best: x, count: 1 });
  }
  return [...out.values()].sort((a, b) => (a.resolution ?? 9999) - (b.resolution ?? 9999) || RANGE_ORDER.indexOf(a.range) - RANGE_ORDER.indexOf(b.range));
}

/**
 * The dubbings and voice-overs a title's releases offer, as sites list them under the player: one
 * option per studio (a release with several credited tracks counts for each), else per kind of
 * translation, in each language; ordered by their best release, each with all its picture versions
 * (a studio's 1080p and 4K, SDR and HDR are versions of one option, never folded into one release).
 * A release that names neither studio nor translation is an option of its language, or of none.
 * Cinema recordings and releases without seeders are not offered.
 */
export function voiceOptions(ranked: RankedRelease[], max = 12): VoiceOption[] {
  const groups = new Map<string, { option: Omit<VoiceOption, "versions">; releases: RankedRelease[] }>();
  for (const x of ranked) {
    if (x.info.cam || x.dead) continue;
    for (const key of voiceKeys(x)) {
      const g = groups.get(key);
      if (g) {
        if (!g.releases.includes(x)) g.releases.push(x);
        continue;
      }
      const [language = "", rest = ""] = key.split("|");
      const studio = rest && !(VOICES as string[]).includes(rest) ? rest : null;
      const voice = studio ? kindOf(x.info, studio) : rest ? (rest as Voice) : null;
      groups.set(key, { option: { key, studio, voice, language: language || null, best: x }, releases: [x] });
    }
  }
  return [...groups.values()].slice(0, max).map((g) => ({ ...g.option, versions: pictureVersions(g.releases) }));
}

/** Why the pick's picture version won among its audio option's versions, in the quality mode's terms. */
export type PictureReason = "uhdHere" | "noUhdScreen" | "noHevc" | "uhdNotSmooth" | "sdrScreen" | "hdrScreen" | "best" | "maxResolution" | "smallest";

/**
 * The reasons for a pick among `among` (its audio option's releases): the resolution or the mode's
 * own measure first, then the screen when an SDR and an HDR version of that resolution were both
 * there. Empty when there was nothing to choose between.
 */
export function pictureReasons(x: RankedRelease, among: RankedRelease[], prefs: ReleasePrefs): PictureReason[] {
  const others = among.filter((o) => !o.dead && !o.info.cam && o.picture !== x.picture);
  if (others.length === 0) return [];
  if (prefs.quality === "small") return x.result.size ? ["smallest"] : [];
  const out: PictureReason[] = [];
  if (prefs.quality === "best") out.push(x.info.source ? "best" : "maxResolution");
  else if (x.info.resolution === 2160) {
    if (uhdFits(prefs.device)) out.push("uhdHere");
  } else if (others.some((o) => o.info.resolution === 2160)) {
    if (!prefs.device.uhd) out.push("noUhdScreen");
    else if (!prefs.device.hevc) out.push("noHevc");
    else if (prefs.device.uhdSmooth === false) out.push("uhdNotSmooth");
  }
  const isHdr = (o: RankedRelease) => o.info.hdrFormats.length > 0;
  if (others.some((o) => o.info.resolution === x.info.resolution && isHdr(o) !== isHdr(x))) {
    if (isHdr(x) && prefs.device.hdr) out.push("hdrScreen");
    if (!isHdr(x) && !prefs.device.hdr) out.push("sdrScreen");
  }
  return out;
}

/** The dubbing or voice-over chosen before the file was read: its studio and language, and a dub chosen without a studio. */
export interface VoiceWish {
  studio: string | null;
  language: string | null;
  dub?: boolean;
}

/** The studio and language of an audio option's key (`voiceKeys`); a key naming only a kind of translation has no studio. */
export function voiceWish(key: string | null): VoiceWish | null {
  if (!key) return null;
  const [language = "", rest = ""] = key.split("|");
  return { studio: rest && !(VOICES as string[]).includes(rest) ? rest : null, language: language || null, ...(rest === "dub" ? { dub: true } : {}) };
}

/** ISO 639-2 codes (bibliographic and terminology) files tag their tracks with, by ISO 639-1. */
const ISO_639_2: Record<string, string[]> = {
  ru: ["rus"],
  uk: ["ukr"],
  en: ["eng"],
  ja: ["jpn"],
  de: ["ger", "deu"],
  fr: ["fre", "fra"],
  es: ["spa"],
  it: ["ita"],
  pl: ["pol"],
  pt: ["por"],
  tr: ["tur"],
};

/** An audio track as ffprobe reads a file: its tags, and whether the file plays it by default. */
export interface FileTrack {
  index: number;
  title: string | null;
  language: string | null;
  default?: boolean;
}

/**
 * Whether a file's track is in a language: by its language tag; untagged ("und" too), by a language its title names
 * ("RUS", "Ukr") or else by the studio it credits ("MVO [LostFilm]" is Russian).
 */
function speaks(t: FileTrack, language: string): boolean {
  const tag = t.language?.toLowerCase() ?? null;
  const base = language.split("-")[0]!;
  if (tag && tag !== "und") return tag === base || (ISO_639_2[base] ?? []).includes(tag);
  if (!t.title) return false;
  const title = t.title.replace(/[._]/g, " ");
  const named = LANG_WORDS.find(([, re]) => re.test(title))?.[0] ?? VOICE_STUDIOS.find((s) => s.match.test(title))?.lang ?? null;
  return named === base;
}

/** Of several tracks that are all it (one studio's "MVO [HDrezka Studio]" and its "… 18+" cut): the default one, else the first. */
const firstOf = (tracks: FileTrack[]) => (tracks.find((t) => t.default) ?? tracks[0])?.index ?? null;

const credits = (t: FileTrack, studio: string) => t.title !== null && creditsStudio(t.title, studio);

/**
 * The audio track a chosen studio is on, by the titles a file gives its tracks ("MVO (HDrezka Studio)"): a track
 * crediting the studio, in the wished language when several do; when several are left they are that studio's own
 * versions ("18+"), and the file's default among them plays, else the first. A file whose tracks credit no studio at
 * all (LostFilm's own: "RUS", "ENG") has it on its one track in the wished language. A wish of a language alone (a
 * Ukrainian dub no studio is credited with) is a track in that language: the one of the profile's first `studios`
 * there is, else the default, else the first. A file with a single track is that track. Null when no track can be
 * told to be it — nothing is guessed then.
 */
export function voiceTrack(tracks: FileTrack[], wish: VoiceWish, studios: string[] = [], name: string | null = null): number | null {
  const studio = wish.studio;
  if (tracks.length === 0) return null;
  // A language alone, or its dub ("Russian · dub"): a dub track there first when the dub was chosen.
  if (!studio) return wish.language && tracks.some((t) => speaks(t, wish.language!)) ? profileTrack(tracks, { languages: [wish.language], studios: wish.dub ? [DUBBING, ...studios] : studios }, name) : null;
  if (tracks.length === 1) return tracks[0]!.index;
  let hits = tracks.filter((t) => credits(t, studio));
  if (hits.length > 1 && wish.language) {
    const inLanguage = hits.filter((t) => speaks(t, wish.language!));
    if (inLanguage.length > 0) hits = inLanguage;
  }
  if (hits.length > 0) return firstOf(hits);
  if (wish.language && !tracks.some((t) => t.title !== null && VOICE_STUDIOS.some((s) => s.match.test(t.title!.replace(/[._]/g, " "))))) {
    const inLanguage = tracks.filter((t) => speaks(t, wish.language!));
    if (inLanguage.length === 1) return inLanguage[0]!.index;
  }
  return null;
}

/**
 * The dub track of a file that names its tracks by studio alone ("Невафильм", "LostFilm", "HDRezka Studio"), told by
 * the release's name: the name credits one dub in this language — by its studio ("Dub (Red Head Sound)"), or beside
 * other studios' tracks ("Dub + 4 x MVO (HDrezka Studio, AlexFilm, TVShows, LostFilm)"), where the one track in the
 * language that credits none of them is the dub. Null when the name doesn't tell.
 */
function dubByName(inLanguage: FileTrack[], language: string, name: string | null): number | null {
  if (!name) return null;
  const named = parseRelease(name).tracks.filter((t) => !t.original && (t.language === null || t.language === language));
  const dubs = named.filter((t) => t.voice === "dub");
  if (dubs.length !== 1) return null;
  const dub = dubs[0]!;
  if (dub.studio) {
    const hits = inLanguage.filter((t) => credits(t, dub.studio!));
    return hits.length > 0 ? firstOf(hits) : null;
  }
  const others = named.flatMap((t) => (t !== dub && t.studio ? [t.studio] : []));
  if (others.length === 0) return null;
  const left = inLanguage.filter((t) => !others.some((o) => credits(t, o)));
  return left.length === 1 ? left[0]!.index : null;
}

/**
 * The track a profile hears first when no audio was chosen for this file (a copy already on the server, the next
 * episode, a viewing sent to a TV): the order "Where to watch" offers audio in (`forProfile`) — the first of the
 * profile's languages a track is in, and in it the track of the profile's first studio there is, else that language's
 * default or first track; with no track in its languages, the track of its first studio there is. Null when neither
 * finds a track: the file's default plays. A file that lists "MVO [HDrezka Studio]" first and "MVO [LostFilm]" fifth
 * plays LostFilm for "1 — LostFilm, 2 — HDRezka". "Dubbing" is a track that says so, else the one the release's `name`
 * tells to be the dub (`dubByName`).
 */
export function profileTrack(tracks: FileTrack[], prefs: Pick<ReleasePrefs, "languages" | "studios">, name: string | null = null): number | null {
  for (const language of prefs.languages) {
    const inLanguage = tracks.filter((t) => speaks(t, language));
    if (inLanguage.length === 0) continue;
    for (const studio of prefs.studios) {
      const hits = inLanguage.filter((t) => credits(t, studio));
      if (hits.length > 0) return firstOf(hits);
      if (isDubbing(studio)) {
        const dub = dubByName(inLanguage, language, name);
        if (dub !== null) return dub;
      }
    }
    return firstOf(inLanguage);
  }
  for (const studio of prefs.studios) {
    const hits = tracks.filter((t) => credits(t, studio));
    if (hits.length > 0) return firstOf(hits);
  }
  return null;
}

/**
 * A file's audio tracks ("<language tag>|<title>", as `torrentTracks` keeps them: "rus|MVO, LostFilm") read as a
 * release name's tracks, in the file's order: each title's kind, studio or other credit and the original, its language
 * by the tag (else by the title or the studio). What a name that says "6x MVO" doesn't tell.
 */
export function fileTracks(list: readonly string[], originalLanguage: string | null = null): ReleaseTrack[] {
  return list.map((entry) => {
    const bar = entry.indexOf("|");
    const tag = bar >= 0 ? entry.slice(0, bar).toLowerCase() : "";
    const title = bar >= 0 ? entry.slice(bar + 1) : entry;
    const byTag = tag && tag !== "und" ? (Object.entries(ISO_639_2).find(([, codes]) => codes.includes(tag))?.[0] ?? (tag.length === 2 ? tag : null)) : null;
    const t = tracksOf(title, null, originalLanguage);
    const own = t.find((x) => !x.original && (x.studio || x.voice || x.credit)) ?? t.find((x) => x.original) ?? t[0];
    const track: ReleaseTrack = own ? { ...own } : { language: null, voice: null, studio: null, credit: null, original: false };
    // A name no studio list knows, after the kind: "Дубляж, Dragon Studio", "MVO [LE-Production]".
    if (!track.studio && !track.credit && !track.original) {
      const name = /(?:,|\(|\[)\s*([^,()[\]|]{2,40}?)\s*[)\]]?\s*(?:18\+)?\s*$/u.exec(title)?.[1]?.trim();
      if (name && /\p{L}{2}/u.test(name) && !LANG_ONLY.test(name) && !NOT_A_CREDIT.test(name) && !voiceOfToken(name)) track.credit = name;
    }
    if (byTag) track.language = byTag;
    if (!track.original && originalLanguage && track.language === originalLanguage && !track.voice && !track.studio && !track.credit) track.original = true;
    return track;
  });
}

/** A release's name as its file's tracks tell it, when they were read (`fileTracks`): its studios and languages too. */
/** What a track's title says about its sound, not its voice: "AC3 2.0 192 Kbps", "DTS @ 5.1 @ 1.5Mbps". */
const SOUND_WORDS = /\b(?:e-?ac-?3|ac-?3|dts(?:-hd)?(?:\s*ma)?|aac|truehd|atmos|flac|opus|mp3|l?pcm|stereo|mono|\d+(?:[.,]\d+)?\s*(?:kbps|mbps|ch)|\d\.\d)\b|@/giu;

/**
 * The audio option a file's track is (`voiceKeys`' "<language>|<studio or kind>"): what picking it in the player means
 * for the title's next episodes. A studio no list knows is the title itself, its sound words aside ("Невафильм",
 * "FoxCrime AC3 2.0 192 Kbps" → FoxCrime), so the next file's track of that name is found. The original is its
 * language alone.
 */
export function trackVoiceKey(lang: string | null, title: string | null, originalLanguage: string | null = null): string {
  const t = fileTracks([`${lang ?? ""}|${title ?? ""}`], originalLanguage)[0];
  if (!t) return `${lang ?? ""}|`;
  if (t.original) return `${t.language ?? ""}|`;
  const bare = (title ?? "").replace(/\(?\s*18\+\s*\)?/g, " ").replace(SOUND_WORDS, " ").replace(/\s+/g, " ").trim();
  const named =
    !t.studio && !t.credit && !t.voice && bare.length >= 2 && bare.length <= 40 && /\p{L}{2}/u.test(bare) && !LANG_ONLY.test(bare) && !NOT_A_CREDIT.test(bare) ? bare : null;
  return `${t.language ?? ""}|${t.studio ?? t.credit ?? named ?? kindKey(t.voice)}`;
}

export function withFileTracks(info: ReleaseInfo, list: readonly string[] | null | undefined, originalLanguage: string | null = null): ReleaseInfo {
  if (!list?.length) return info;
  const tracks = fileTracks(list, originalLanguage);
  const studios = [...new Set([...info.studios, ...tracks.flatMap((t) => (t.studio ? [t.studio] : []))])];
  const languages = [...new Set([...info.languages, ...tracks.flatMap((t) => (t.language ? [t.language] : []))])];
  return { ...info, tracks, studios, languages };
}

/**
 * The track of a release's name the profile hears first (`profileTrack` over the name's tracks, its first listed as
 * the file's default — names list tracks in the file's order): what a copy already on the server says it plays.
 */
export function profileNameTrack(info: Pick<ReleaseInfo, "tracks">, prefs: Pick<ReleasePrefs, "languages" | "studios">, name: string | null = null): ReleaseTrack | null {
  const i = profileTrack(asFileTracks(info), prefs, name);
  return i === null ? null : (info.tracks[i] ?? null);
}

/** The track of a release's name the player starts for an audio picked before (`voiceTrack` over the name's tracks). */
export function pickedNameTrack(info: Pick<ReleaseInfo, "tracks">, wish: VoiceWish, studios: readonly string[], name: string | null = null): ReleaseTrack | null {
  const i = voiceTrack(asFileTracks(info), wish, [...studios], name);
  return i === null ? null : (info.tracks[i] ?? null);
}

// A dub says so in its title, as a file's track does ("Dub, Movie Dubbing"): the profile's "Dubbing" finds it.
const asFileTracks = (info: Pick<ReleaseInfo, "tracks">): FileTrack[] =>
  info.tracks.map((t, index) => ({ index, title: [t.voice === "dub" ? "Dub" : null, t.studio ?? t.credit].filter(Boolean).join(", ") || null, language: t.language, default: index === 0 }));

/**
 * The track of a release's name an audio choice starts, when the choice names no studio — a language alone, or its dub —
 * as the player picks the file's (`voiceTrack` → `profileTrack` in that language, a dub first for a dub): what a heading
 * says is heard, one track, not every one of the language. Null for a studio's choice
 * (its studio names the track) or none.
 */
export function wishNameTrack(info: Pick<ReleaseInfo, "tracks">, wish: VoiceWish | null, studios: readonly string[]): ReleaseTrack | null {
  if (!wish?.language || wish.studio) return null;
  return profileNameTrack(info, { languages: [wish.language], studios: wish.dub ? [DUBBING, ...studios] : [...studios] });
}

/**
 * A found release's name in the page (`data-link`, the TV's `data-key`): a short hash of its link, never the link —
 * an indexer's link carries its key (Jackett's `jackett_apikey`), which stays out of the DOM.
 */
export function releaseDomId(link: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < link.length; i++) h = Math.imul(h ^ link.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

/**
 * The audio tracks the player read in a title's copies on the profile's TorrServers, for `rankReleases`' `fileOf`: a
 * search result that is the same release — by its hash, or the name the copy was saved under — takes its studios from
 * the file ("6x MVO"). The title page reads them as the sources screen does, so both recommend the same.
 * Null when no copy's tracks were read.
 */
export function copyFileTracks(servers: readonly Pick<Availability, "kind" | "externalId" | "label" | "quality">[]): ((r: Pick<TsSearchResult, "hash" | "title">) => readonly string[] | null) | null {
  const m = new Map<string, readonly string[]>();
  const hash = (externalId: string) => externalId.split(":")[0]!.toLowerCase();
  const torrents = servers.filter((s) => s.kind === "torrserver");
  // Any entry of the torrent may hold them (its file bound to the film, the torrent's own entry added again).
  for (const s of torrents) if (s.quality?.audioTracks?.length) m.set(`hash:${hash(s.externalId)}`, s.quality.audioTracks);
  for (const s of torrents) {
    const tracks = s.quality?.audioTracks?.length ? s.quality.audioTracks : m.get(`hash:${hash(s.externalId)}`);
    if (tracks && s.label) m.set(`name:${s.label}`, tracks);
  }
  if (m.size === 0) return null;
  return (r) => (r.hash ? m.get(`hash:${r.hash.toLowerCase()}`) : undefined) ?? m.get(`name:${r.title.slice(0, 190)}`) ?? null;
}
