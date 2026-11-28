/**
 * What a release name says, as trackers write it: the picture, the sound, the translations and their studios, the
 * seasons and episodes, and whether it is a given title. One parser for the site (which ranks a search's releases) and
 * the API (which keeps releases of its own). Kept free of the other contracts' imports (zod) so the site's pages can
 * import it alone.
 */
import { isDubbing } from "./dubbing";
import type { TitleDetails, TitleSummary } from "./media";
import { type PackInfo, packOf } from "./release-packs";

export { DUBBING, isDubbing } from "./dubbing";
export { holdsSeason, type PackInfo, packOf } from "./release-packs";

/** Translation kinds as release names list them, best first: dubbing, professional multi- and two-voice, author's, single/amateur voice-over. */
export type Voice = "dub" | "mvo" | "dvo" | "avo" | "vo";
export const VOICES: Voice[] = ["dub", "mvo", "dvo", "avo", "vo"];

/** HDR formats as names list them; "hdr" is HDR without a named format. */
export type HdrFormat = "hdr" | "hdr10" | "hdr10+" | "dv" | "hlg";

/**
 * Where the picture comes from, best first: a disc copied untouched, a disc encode, a streaming
 * service's file as it was, a re-encode of one, a TV recording, a DVD.
 */
export type PictureSource = "remux" | "bluray" | "webdl" | "webrip" | "hdtv" | "dvd";
export const SOURCES: PictureSource[] = ["remux", "bluray", "webdl", "webrip", "hdtv", "dvd"];

/** A resolution as a release names it, one table for every screen that lists releases. */
export const RESOLUTION_LABEL: Record<number, string> = { 2160: "4K", 1080: "1080p", 720: "720p", 480: "SD" };

export interface ReleaseInfo {
  resolution: 2160 | 1080 | 720 | 480 | null;
  /** Picture or sound recorded in a cinema (CAMRip, TS, TC). */
  cam: boolean;
  /** Any HDR format is named. */
  hdr: boolean;
  hdrFormats: HdrFormat[];
  /** The name says SDR. Saying nothing is not SDR, it is unknown. */
  sdr: boolean;
  /** The sound is Dolby Atmos by the name ("TrueHD 7.1 Atmos", "DDP5.1 Atmos", "DDPA5.1"). */
  atmos: boolean;
  /** The name lists subtitles that can be turned on ("Sub (Rus, Eng)", "Eng Subs", "Субтитры: укр"; not "Hardsub"). */
  subtitles: boolean;
  hevc: boolean;
  codec: "hevc" | "avc" | "av1" | null;
  /** A 10-bit picture by the name: it says so ("10-bit", "Hi10P", "Main 10") or names HDR, which is always 10-bit. */
  tenBit: boolean;
  source: PictureSource | null;
  /** Audio languages the name states or, by the tracker's conventions, implies (ISO 639-1). */
  languages: string[];
  /** The best translation the name lists. */
  voice: Voice | null;
  /** Known dubbing and voice-over studios the name credits (`VOICE_STUDIOS` names). */
  studios: string[];
  /**
   * The kind of translation of each studio the name pairs with one ("Dub (Пифагор) + MVO (HDrezka)",
   * "ПМ (LostFilm)"); a studio missing here has no kind of its own in the name.
   */
  studioVoices: Record<string, Voice>;
  /**
   * The audio tracks the name lists, in its order, each with its own language, kind and studio as far as the name
   * links them ("Dub + MVO (Jaskier) + Dub (Ukr) + Original Eng" is a Russian dub, Jaskier's Russian voice-over, a
   * Ukrainian dub and the original) — never one language for every studio. Empty when the name lists none.
   */
  tracks: ReleaseTrack[];
  /** The seasons and episodes the name states, for a series' releases. */
  pack: PackInfo;
}

/** One audio track as a release name lists it; each fact is null when the name doesn't say it. */
export interface ReleaseTrack {
  /** ISO 639-1: written next to it ("Dub (Ukr)", "Ukr Dub"), its studio's, or the tracker's convention. */
  language: string | null;
  voice: Voice | null;
  /** A known studio (`VOICE_STUDIOS` name). */
  studio: string | null;
  /** Another name in its credit that is not a known studio ("DVO (Pazl Voice)"): shown, never matched. */
  credit: string | null;
  /** The title's own soundtrack ("Original Eng"). */
  original: boolean;
}

// Word boundaries that work for Cyrillic too (`\b` is ASCII-only).
const W = (s: string) => new RegExp(`(?<![\\p{L}\\d])(?:${s})(?![\\p{L}\\d])`, "iu");

/**
 * Dubbing and voice-over studios as release names credit them ("MVO (LostFilm)", "Dub (Пифагор)",
 * "P (HDRezka)"), with the spellings trackers use. `lang` groups them in settings; `anime` marks
 * anime groups. Only the studios releases credit often: the rest are any other name a profile adds, matched as written.
 */
export const VOICE_STUDIOS: { name: string; lang: "ru" | "uk"; anime?: boolean; match: RegExp }[] = [
  { name: "LostFilm", lang: "ru", match: W("lostfilm|lost film|лостфильм") },
  { name: "HDrezka Studio", lang: "ru", match: W("hdrezka|rezka|hdrezka studio|резка") },
  { name: "NewStudio", lang: "ru", match: W("newstudio|new studio|нью студио") },
  { name: "Кубик в Кубе", lang: "ru", match: W("кубик в кубе|kubik v kube|kubikvkube|kubik in kub|kubik") },
  { name: "AlexFilm", lang: "ru", match: W("alexfilm|alex film|алекс фильм") },
  { name: "TVShows", lang: "ru", match: W("tvshows|tv shows") },
  { name: "Jaskier", lang: "ru", match: W("jaskier|яскьер|яскиер") },
  { name: "Amedia", lang: "ru", match: W("amedia|амедиа") },
  { name: "BaibaKo", lang: "ru", match: W("baibako|байбако") },
  { name: "Пифагор", lang: "ru", match: W("пифагор|pifagor") },
  { name: "Red Head Sound", lang: "ru", match: W("red head sound|redheadsound|rhs") },
  { name: "Movie Dubbing", lang: "ru", match: W("movie dubbing|moviedubbing") },
  { name: "ColdFilm", lang: "ru", match: W("coldfilm|колдфильм") },
  { name: "Кравец", lang: "ru", match: W("кравец|kravec|kravets") },
  { name: "SDI Media", lang: "ru", match: W("sdi media|iyuno[- ]sdi group|iyuno[- ]sdi|iyuno") },
  { name: "LE-Production", lang: "ru", match: W("le[- ]production|leproduction|ле[- ]продакшн") },
  { name: "NewComers", lang: "ru", match: W("newcomers|new comers") },
  { name: "WStudio", lang: "ru", match: W("wstudio") },
  { name: "RuDub", lang: "ru", match: W("rudub|рудаб") },
  { name: "Amazing Dubbing", lang: "ru", match: W("amazing dubbing|amazing dub") },
  { name: "Dragon Money Studio", lang: "ru", match: W("dragon money studio|dragon money") },
  { name: "Flarrow Films", lang: "ru", match: W("flarrow films|flarrow") },
  { name: "MovieDalen", lang: "ru", match: W("moviedalen|movie dalen") },
  { name: "Videofilm", lang: "ru", match: W("videofilm int|videofilm") },
  { name: "ViruseProject", lang: "ru", match: W("viruseproject|viruse project") },
  { name: "Syncmer", lang: "ru", match: W("syncmer") },
  { name: "GoLTFilm", lang: "ru", match: W("goltfilm|golt film") },
  { name: "Force Media", lang: "ru", match: W("force media") },
  { name: "LineFilm", lang: "ru", match: W("linefilm|line film") },
  { name: "Гоблин", lang: "ru", match: W("гоблин|goblin|пучков") },
  { name: "Гаврилов", lang: "ru", match: W("гаврилов|gavrilov") },
  { name: "Сербин", lang: "ru", match: W("сербин|serbin") },
  { name: "Le Doyen", lang: "uk", match: W("le doyen|ledoyen|ле доєн|ледоєн") },
  { name: "Цікава Ідея", lang: "uk", match: W("цікава ідея|tsikava ideya") },
  { name: "Так Треба Продакшн", lang: "uk", match: W("так треба продакшн|тактреба продакшн|тактребапродакшн|тактреба|так треба|tak treba") },
  { name: "UATeam", lang: "uk", match: W("uateam|ua team") },
  { name: "Postmodern", lang: "uk", match: W("postmodern|постмодерн") },
  { name: "DniproFilm", lang: "uk", match: W("dniprofilm|дніпрофільм") },
  { name: "1+1", lang: "uk", match: /(?<![\p{L}\d])1\s?\+\s?1(?![\p{L}\d])/iu },
  { name: "Новий канал", lang: "uk", match: W("новий канал|novyi kanal|novy kanal|novy") },
  { name: "ICTV", lang: "uk", match: W("ictv") },
  { name: "ТЕТ", lang: "uk", match: W("тет|tet") },
  { name: "AniLibria", lang: "ru", anime: true, match: W("anilibria|анилибрия|aniliberty|анилиберти") },
  { name: "AniDUB", lang: "ru", anime: true, match: W("anidub|анидаб") },
  { name: "SHIZA Project", lang: "ru", anime: true, match: W("shiza|шиза") },
  { name: "Dream Cast", lang: "ru", anime: true, match: W("dream cast|dreamcast|дримкаст") },
  { name: "Studio Band", lang: "ru", anime: true, match: W("studio band|studioband|студийная банда") },
  { name: "AniMaunt", lang: "ru", anime: true, match: W("animaunt|анимаунт") },
  { name: "AniPlague", lang: "ru", anime: true, match: W("aniplague") },
  { name: "Amanogawa", lang: "uk", anime: true, match: W("amanogawa|аманогава") },
];

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Whether a release name credits a studio: a known one by its spellings, any other as written. */
export function creditsStudio(release: string, studio: string): boolean {
  if (isDubbing(studio)) return VOICE_WORDS.dub.test(release.replace(/[._]/g, " "));
  const known = VOICE_STUDIOS.find((s) => s.name.toLowerCase() === studio.toLowerCase());
  return (known?.match ?? W(escapeRe(studio.trim()))).test(release.replace(/[._]/g, " "));
}

const VOICE_WORDS: Record<Voice, RegExp> = {
  dub: W("dub|dubbed|дубляж|дублированн\\p{L}*|дубльован\\p{L}*|дб|лицензия|license|licence|itunes"),
  mvo: W("mvo|многоголос\\p{L}*|багатоголос\\p{L}*|пм"),
  dvo: W("dvo|двухголос\\p{L}*|двоголос\\p{L}*|пд"),
  avo: W("avo|авторск\\p{L}*|авторськ\\p{L}*|ап"),
  vo: W("vo|одноголос\\p{L}*|любительск\\p{L}*|аматорськ\\p{L}*|лм|лд|ло"),
};
// Single letters count only inside a list of such tokens ("D, P, A", "| D |", "Dub + P2"), never in a title.
const LIST_TOKEN = /^(d|p\d?|a|l\d?|dub|mvo|dvo|avo|vo|original|orig|eng|ukr|rus|sub\b.*|subs|дб|пм|пд|ап|лм|лд|ло|ст|укр|рус)$/iu;
// "Kind (Studio)": a translation token right before a parenthesised credit.
const KIND_BEFORE_PARENS = /([\p{L}\d]+)\s*\(([^)]+)\)/gu;
const LETTER_VOICE: Record<string, Voice> = { d: "dub", p: "mvo", p1: "mvo", p2: "dvo", a: "avo", l: "vo", l1: "vo", l2: "vo" };

export const LANG_WORDS: [string, RegExp][] = [
  ["uk", W("ukr|ua|укр|україн\\p{L}*|украин\\p{L}*|ukrainian")],
  ["ru", W("rus|рус|русск\\p{L}*|russian")],
  ["en", W("eng|english|англ\\p{L}*")],
  ["ja", W("jap|jpn|japanese|япон\\p{L}*")],
];
const ORIGINAL = W("original|orig|оригинал\\p{L}*|оригінал\\p{L}*");
// Subtitles name languages too ("Sub (Rus, Eng)", "Eng Subs", "Субтитры: укр"); they say nothing about the audio.
const SUBTITLES = /(?:sub|subs|субтитры|субтитри|сабы)\s*[:(]?\s*(?:[\p{L}]{2,10}\s*[,/+]\s*)*[\p{L}]{2,10}\)?|(?<![\p{L}])[\p{L}]{2,4}\s+subs?(?![\p{L}])/giu;

/** Trackers whose releases are Russian unless they say otherwise, and Ukrainian ones. */
const RU_TRACKERS = /rutracker|kinozal|nnm|noname|rutor|lostfilm|megapeer|anilibria|animelayer|rustorka|riperam|bigfangroup|rudub|newstudio|selezen|exkinoray|new-team|uztracker|anidub/i;
const UK_TRACKERS = /toloka|hurtom|mazepa/i;
/** Kinds of translation only Russian and Ukrainian trackers write (an English name says "Dubbed", never "MVO"). */
const RU_KINDS = /(?<![\p{L}\d])(?:MVO|DVO|AVO)(?![\p{L}\d])/u;

// A kind of translation as a word or an abbreviation (single letters only as a credit's kind: "P (HDRezka)").
const KIND_WORDS =
  "dub|dubbed|mvo|dvo|avo|vo|дб|пм|пд|ап|лм|лд|ло|дубляж|дублированн\\p{L}*|дубльован\\p{L}*|многоголос\\p{L}*|багатоголос\\p{L}*|двухголос\\p{L}*|двоголос\\p{L}*|авторск\\p{L}*|авторськ\\p{L}*|одноголос\\p{L}*|любительск\\p{L}*|аматорськ\\p{L}*";
const LANG_TOKEN = "ukr|ua|укр|україн\\p{L}*|украин\\p{L}*|ukrainian|rus|рус|русск\\p{L}*|russian|eng|english|англ\\p{L}*|jap|jpn|japanese|япон\\p{L}*";
const PAIRED = new RegExp(`(?<![\\p{L}\\d])(${KIND_WORDS}|d|p\\d?|a|l\\d?)\\s*\\(([^()]{1,80})\\)`, "giu");
const BARE = new RegExp(`(?<![\\p{L}\\d])(?:(${LANG_TOKEN})\\s+)?(${KIND_WORDS})(?:\\s+(${LANG_TOKEN}))?(?![\\p{L}\\d])`, "giu");
const ORIGINAL_TRACK = new RegExp(`(?<![\\p{L}\\d])(?:original|orig|оригинал\\p{L}*|оригінал\\p{L}*)(?:\\s*\\(?\\s*(${LANG_TOKEN})\\)?)?(?![\\p{L}\\d])`, "giu");
const LANG_ALONE = new RegExp(`(?<![\\p{L}\\d])(${LANG_TOKEN})(?![\\p{L}\\d])`, "giu");
export const LANG_ONLY = new RegExp(`^(?:${LANG_TOKEN})$`, "iu");
// Names in a credit that say how it was made, not who: never a studio of its own.
export const NOT_A_CREDIT = W("лицензия|license|licence|itunes|netflix|amazon|bd|blu-?ray|web-?dl|cinema|кинотеатр\\p{L}*|театральн\\p{L}*|5\\.1|2\\.0|ac3|dts|eac3|aac|ddp?|\\d+ ?kbps");

export function voiceOfToken(token: string): Voice | null {
  return LETTER_VOICE[token.toLowerCase()] ?? VOICES.find((v) => VOICE_WORDS[v].test(token)) ?? null;
}

function langOfToken(token: string | undefined): string | null {
  if (!token) return null;
  return LANG_WORDS.find(([, re]) => re.test(token))?.[0] ?? null;
}

/**
 * The audio tracks a name lists (`ReleaseInfo.tracks`). A credit in parentheses gives its kind to what it names —
 * each studio in its own language, a language word, another name kept as written; a bare kind takes the language
 * written next to it; a studio credited on its own is a track of its own, with the one bare kind there is when it is
 * the only studio; "Original" is the title's own language. A track without a written language takes the tracker's
 * convention (Russian on Russian trackers, Ukrainian on Ukrainian ones; with no tracker, Russian where the name writes
 * MVO / DVO / AVO), else stays unknown.
 */
export function tracksOf(name: string, tracker: string | null, originalLanguage: string | null): ReleaseTrack[] {
  // No tracker (a torrent already on a TorrServer): MVO / DVO / AVO in the name are those trackers' convention too.
  const fallback = UK_TRACKERS.test(tracker ?? "") ? "uk" : RU_TRACKERS.test(tracker ?? "") || (!tracker && RU_KINDS.test(name)) ? "ru" : null;
  let rest = name.replace(/[._]/g, " ").replace(SUBTITLES, (m) => " ".repeat(m.length));
  const found: { at: number; track: ReleaseTrack }[] = [];
  const used = new Set<string>();
  const blank = (at: number, length: number) => {
    rest = rest.slice(0, at) + " ".repeat(length) + rest.slice(at + length);
  };
  const add = (at: number, t: Partial<ReleaseTrack>) => found.push({ at, track: { language: null, voice: null, studio: null, credit: null, original: false, ...t } });

  for (const m of [...rest.matchAll(PAIRED)]) {
    const voice = voiceOfToken(m[1]!);
    if (!voice) continue;
    const letter = m[1]!.length <= 2 && /^[a-z]\d?$/i.test(m[1]!);
    let any = false;
    for (const part of m[2]!.split(/\s*[,;+&/]\s*|\s+(?:и|and|та)\s+/iu).map((p) => p.trim()).filter(Boolean)) {
      const studio = VOICE_STUDIOS.find((s) => s.match.test(part));
      const lang = LANG_ONLY.test(part) ? langOfToken(part) : null;
      if (studio) {
        used.add(studio.name);
        add(m.index!, { voice, studio: studio.name, language: lang ?? studio.lang });
        any = true;
      } else if (lang) {
        add(m.index!, { voice, language: lang });
        any = true;
      } else if (!letter && /\p{L}{2}/u.test(part) && part.length <= 30 && !NOT_A_CREDIT.test(part)) {
        add(m.index!, { voice, credit: part, language: fallback });
        any = true;
      }
    }
    // "Dub (лицензия)": the kind still names a track.
    if (!any && !letter) add(m.index!, { voice, language: fallback });
    if (any || !letter) blank(m.index!, m[0].length);
  }

  for (const m of [...rest.matchAll(BARE)]) {
    const voice = voiceOfToken(m[2]!);
    if (!voice) continue;
    const lang = langOfToken(m[1]) ?? langOfToken(m[3]);
    // "Дубляж Le Doyen": a studio named right after its kind is that track's.
    const after = rest.slice(m.index! + m[0].length, m.index! + m[0].length + 32);
    const studio = VOICE_STUDIOS.find((s) => {
      if (used.has(s.name)) return false;
      const hit = s.match.exec(after);
      return hit !== null && /^[\s:–-]{1,3}$/u.test(after.slice(0, hit.index));
    });
    if (studio) used.add(studio.name);
    add(m.index!, { voice, studio: studio?.name ?? null, language: lang ?? studio?.lang ?? fallback });
    blank(m.index!, m[0].length);
  }

  // Single letters in a list of such tokens ("D, P, A", "| D |"), as `parseRelease` reads them.
  let offset = 0;
  for (const segment of rest.split(/([|/[\]()])/)) {
    const tokens = segment.split(/[,+]/).map((x) => x.trim()).filter(Boolean);
    if (tokens.length > 0 && tokens.every((x) => LIST_TOKEN.test(x))) {
      for (const x of tokens) {
        const v = LETTER_VOICE[x.toLowerCase()];
        if (v) add(offset + segment.indexOf(x), { voice: v, language: fallback });
      }
    }
    offset += segment.length;
  }

  for (const m of rest.matchAll(ORIGINAL_TRACK)) add(m.index!, { original: true, language: langOfToken(m[1]) ?? originalLanguage });

  // Studios credited on their own ("[AniLibria]", "| HDrezka, LostFilm"): a track each, in its language.
  const alone = VOICE_STUDIOS.filter((s) => !used.has(s.name) && s.match.test(rest));
  const bare = found.filter((f) => !f.track.studio && !f.track.credit && !f.track.original && f.track.voice);
  if (alone.length === 1 && bare.length === 1 && (bare[0]!.track.language === null || bare[0]!.track.language === alone[0]!.lang || bare[0]!.track.language === fallback)) {
    // One studio and one kind with nothing linking them otherwise: that studio's kind (as `kindOf` reads it).
    bare[0]!.track.studio = alone[0]!.name;
    bare[0]!.track.language = alone[0]!.lang;
  } else {
    for (const s of alone) add(rest.search(s.match), { studio: s.name, language: s.lang });
  }

  // Languages written alone ("Ukr/Eng" on Toloka): the original, or a track of that language when none names it.
  for (const m of rest.matchAll(LANG_ALONE)) {
    const lang = langOfToken(m[1]);
    if (!lang || found.some((f) => f.track.language === lang)) continue;
    add(m.index!, lang === originalLanguage ? { original: true, language: lang } : { language: lang });
  }

  return found.sort((a, b) => a.at - b.at).map((f) => f.track);
}

/**
 * What a release name says about the picture and the sound. Heuristic: names follow trackers' habits,
 * not a standard. On Russian trackers a translation without a language ("Dub", "D, P, A", "ДБ, ПМ") is
 * Russian; on Toloka a release is Ukrainian. "Original" is the title's own language.
 */
export function parseRelease(title: string, tracker: string | null = null, originalLanguage: string | null = null): ReleaseInfo {
  const t = title.replace(/[._]/g, " ");
  // The lines stated win over "4K" and "UHD": "UHD-BDRip 1080p" is 1080p taken from a UHD disc.
  const res = /(?<![\d])2160p/i.test(t)
    ? 2160
    : /(?<![\d])1080[pi]/i.test(t)
      ? 1080
      : /(?<![\d])720p/i.test(t)
        ? 720
        : /(?<![\d])(4k|uhd)(?![\p{L}\d])/iu.test(t)
          ? 2160
          : W("dvdrip|satrip|hdtvrip|tvrip|webrip|dvd5|dvd9|xvid|divx|480p|576p").test(t)
            ? 480
            : null;
  const cam = W("camrip|cam|ts|telesync|tc|telecine|hdcam|tsrip|hdts|звук с ts").test(t);
  const hdrFormats: HdrFormat[] = [];
  const plus = /(?<![\p{L}\d])hdr10(?:\+|\s?plus)/iu;
  if (plus.test(t)) hdrFormats.push("hdr10+");
  if (W("hdr10").test(t.replace(new RegExp(plus.source, "giu"), " "))) hdrFormats.push("hdr10");
  if (W("hlg").test(t)) hdrFormats.push("hlg");
  if (hdrFormats.length === 0 && W("hdr").test(t)) hdrFormats.push("hdr");
  if (W("dolby vision|dolbyvision|dv|dovi").test(t)) hdrFormats.push("dv");
  const codec = W("hevc|x265|h 265|h265").test(t) ? "hevc" : W("av1").test(t) ? "av1" : W("avc|x264|h 264|h264").test(t) ? "avc" : null;
  const source: PictureSource | null = /remux/i.test(t)
    ? "remux"
    : /(?<![\p{L}])(?:blu-?ray|bd-?rip|brrip|bdmv|bd(?:25|50|66|100))/iu.test(t)
      ? "bluray"
      : /web-?dl-?rip|web-?rip/i.test(t)
        ? "webrip"
        : /web-?dl/i.test(t) || W("web").test(t)
          ? "webdl"
          : /hdtv|satrip|tvrip|iptv/i.test(t)
            ? "hdtv"
            : /dvd/i.test(t)
              ? "dvd"
              : null;

  const voices = new Set<Voice>();
  for (const v of VOICES) if (VOICE_WORDS[v].test(t)) voices.add(v);
  for (const segment of t.split(/[|/[\]()]/)) {
    const tokens = segment
      .split(/[,+]/)
      .map((x) => x.trim())
      .filter(Boolean);
    if (tokens.length === 0 || !tokens.every((x) => LIST_TOKEN.test(x))) continue;
    for (const x of tokens) {
      const v = LETTER_VOICE[x.toLowerCase()];
      if (v) voices.add(v);
    }
  }
  const voice = VOICES.find((v) => voices.has(v)) ?? null;

  const audio = t.replace(SUBTITLES, " ");
  const languages = new Set<string>();
  for (const [code, re] of LANG_WORDS) if (re.test(audio)) languages.add(code);
  if (originalLanguage && ORIGINAL.test(audio)) languages.add(originalLanguage);
  const tr = tracker ?? "";
  if (UK_TRACKERS.test(tr)) languages.add("uk");
  else if (voice && (RU_TRACKERS.test(tr) || (!tr && RU_KINDS.test(audio)))) {
    // "Dub (Ukr)" or "Ukr Dub" alone is a Ukrainian dub; any other translation on such a tracker is Russian. A torrent
    // with no tracker (one already on a TorrServer) is judged by its name: MVO / DVO / AVO are those trackers' own words
    // ("12 angry men … Dub + 2x MVO + AVO + Original (Eng)" has a Russian dub).
    const ukOnly = languages.has("uk") && !languages.has("ru") && /(?:dub|mvo|dvo|avo|vo|дубляж)[\s(]*(?:ukr|укр)|(?:ukr|укр)\p{L}*[\s)]*(?:dub|mvo|dvo|avo|vo|дубляж)/iu.test(audio);
    if (!ukOnly) languages.add("ru");
  }
  // A credited studio is a track in its language ("[AniLibria]" alone is a Russian voice-over).
  const credited = VOICE_STUDIOS.filter((s) => s.match.test(t));
  const studioVoices: Record<string, Voice> = {};
  for (const m of t.matchAll(KIND_BEFORE_PARENS)) {
    const kind = LETTER_VOICE[m[1]!.toLowerCase()] ?? VOICES.find((v) => VOICE_WORDS[v].test(m[1]!));
    if (!kind) continue;
    for (const s of credited) if (s.match.test(m[2]!) && !studioVoices[s.name]) studioVoices[s.name] = kind;
  }
  for (const s of credited) languages.add(s.lang);
  const tracks = tracksOf(title, tracker, originalLanguage);
  for (const tr of tracks) if (tr.language) languages.add(tr.language);
  return {
    resolution: res,
    cam,
    hdr: hdrFormats.length > 0,
    hdrFormats,
    sdr: W("sdr").test(t),
    // "Atmos" as a word (never "Atmosphere"), or DD+ Atmos as some groups shorten it: "DDPA5.1".
    atmos: W("atmos").test(t) || /(?<![\p{L}\d])ddpa\s?\d/iu.test(t),
    subtitles: W("subs?|subtitles?|softsubs?|sdh|субтитр\\p{L}*|субтитри|сабы").test(t),
    hevc: codec === "hevc",
    codec,
    tenBit: hdrFormats.length > 0 || W("10[ -]?bit|hi10p?|main ?10").test(t),
    source,
    languages: [...languages],
    voice,
    studios: credited.map((s) => s.name),
    studioVoices,
    tracks,
    pack: packOf(title),
  };
}

/** The tracks of a release that are a translation (not the original), with a kind or a studio. */
export const namedTracks = (info: Pick<ReleaseInfo, "tracks">) => info.tracks.filter((t) => !t.original && (t.studio !== null || t.voice !== null || t.credit !== null));

/** The best kind of translation the name lists in a language (by its tracks), or null. */
export function bestVoiceIn(info: ReleaseInfo, language: string): Voice | null {
  const kinds = new Set(info.tracks.filter((t) => t.language === language && t.voice).map((t) => t.voice!));
  return VOICES.find((v) => kinds.has(v)) ?? null;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[._]/g, " ")
    .replace(/['’`]/g, "")
    .replace(/&/g, " and ")
    .replace(/\s+/g, " ")
    .trim();

const EXTRAS = W("саундтрек|soundtrack|ost|making of|бонус\\p{L}*|bonus|трейлер|trailer|featurette");

/**
 * Words a series' release name puts right after the title: season and episode words, the source, languages and kinds of
 * translation, services, codecs. Any other word there starts another title's name ("The Penguin Lessons").
 */
const RELEASE_WORD =
  /^(?:s\d+\p{L}*|e\d+|seasons?|сезон\p{L}*|сезони|сери\p{L}*|episodes?|complete|all|все|tv|ova|ona|specials?|web\p{L}*|hdtv\p{L}*|hdrip|bd\p{L}*|blu|bluray|brrip|remux|dvd\p{L}*|uhd|hdr\p{L}*|sdr|dv|imax|rus|ukr|eng|ru|ua|en|mvo|dvo|avo|vo|dub|sub|subs|multi|dual|proper|repack|amzn|nf|dsnp|atvp|hmax|max|x26[45]|h26[45]|hevc|avc|mkv|mp4|avi|part|vol|extended|uncut)$/iu;

/**
 * A series' name part that goes on with a word of another title's after this one ("the penguin" in "the penguin lessons
 * 2024"). A single letter is an abbreviation of this title's own name ("House M.D.").
 */
function goesOn(part: string, name: string): boolean {
  const word = /^[\p{L}][\p{L}\d'’]*/u.exec(part.slice(name.length).trimStart())?.[0];
  return word !== undefined && word.length > 1 && !RELEASE_WORD.test(word) && !VOICE_STUDIOS.some((s) => s.match.test(word));
}

/** The years a release name states (never a frame size: "1920x1080"). */
const yearsIn = (release: string) => [...release.matchAll(/(?<!\d)(19\d{2}|20\d{2})(?![\dx×])/g)].map((m) => Number(m[1]));

/**
 * Whether a search result is this title: one of the name's parts (Russian trackers write "Рус / Eng")
 * starts with the original or localized title, and a film's year, when the name has one, is within a
 * year of it. A different film that merely contains the words ("The Science of Interstellar") does not count.
 *
 * A series' searches bring other titles that start alike: a
 * name where the title goes on with another word is another title's — "The Penguin Lessons" (a 2024 film) for "The
 * Penguin", "House of the Dragon / S3" for "House", "Lost in Space (S1)" for "Lost" — while a subtitle after a colon or a
 * dash still may be this one ("Arcane: League of Legends"); a name dated before the series began is a film or an older
 * series of the same name ("Fargo (1996)", "Shogun (1980)"); and one dated only after an ended series' last season is a
 * later show ("Dexter: New Blood (2021)" for "Dexter", which ended in 2013). `ended`: that last season's year, for a
 * series that ended.
 */
export function isSameTitle(release: string, names: string[], year: number | null, kind: "movie" | "tv", ended: number | null = null): boolean {
  if (EXTRAS.test(release)) return false;
  // A film is never a release that names seasons: "Avatar: The Last Airbender - S1 - rus 1080p" is not "Avatar" (2009).
  if (kind === "movie") {
    const pack = packOf(release);
    if (pack.seasons && !pack.cours) return false;
    // Nor a broadcast: a season named by its year or a date — "S2025 / 19 / F1 TV [17-19.10.2025, WEB-DL 1080p]" is a
    // race, not "F1" (2025).
    if (/(?<![\p{L}\d])s(?:19|20)\d\d(?![\p{L}\d])/iu.test(release) || /(?<!\d)\d{1,2}\.\d{2}\.(?:19|20)\d\d(?!\d)/u.test(release)) return false;
  }
  const parts = norm(release).split(/\s*[/|]\s*/);
  const wanted = [...new Set(names.filter(Boolean).map(norm))].filter((n) => n.length > 0);
  const starts = parts.some((p) => wanted.some((n) => p.startsWith(n) && !/[\p{L}\d]/u.test(p.charAt(n.length)) && !(kind === "tv" && goesOn(p, n))));
  if (!starts) return false;
  const years = yearsIn(release);
  if (kind === "tv") {
    if (years.length === 0) return true;
    const first = Math.min(...years);
    return !(year && first < year - 1) && !(ended && first > ended + 1);
  }
  if (!year) return true;
  return years.length === 0 || years.some((y) => Math.abs(y - year) <= 1);
}

/**
 * The title a release name gives, as far as it goes on from one of `names` (normalised): its part up to the first
 * bracket, season mark, year or " - " — "dexter: new blood" in "Dexter: New Blood - S1 - rus 1080p WEBDL (LostFilm)" and in
 * "Dexter: New Blood / S1E1-10 of 10 [2021, WEB-DL 1080p]". Null when no part starts with a name.
 */
function titleStem(release: string, wanted: string[]): string | null {
  for (const p of norm(release).split(/\s*[/|]\s*/)) {
    if (!wanted.some((n) => p.startsWith(n))) continue;
    return p.split(/\s*[([]|\s+[-–—]\s+|\s+s\d|\s+(?:19|20)\d\d(?!\d)/u)[0]!.trim();
  }
  return null;
}

/**
 * The search results that are this title (`isSameTitle`). For a series, a show whose name goes on after a colon is told
 * by its dated names and then known in the undated ones too: LostFilm's indexer gives no year, so "Dexter: New Blood - S1"
 * is the 2021 show once "Dexter: New Blood / S1E1-10 [2021]" was found to be it (not "Dexter", ended 2013) — while a
 * subtitle dated within the series ("Arcane: League of Legends [2024]") keeps its undated names too.
 */
export function sameTitleResults<T extends { title: string }>(
  results: T[],
  d: Pick<TitleSummary, "title" | "originalTitle" | "kind" | "year"> & Partial<Pick<TitleDetails, "status" | "seasons" | "localTitles">>,
): T[] {
  // The original, the page's name and the title's name in every site language: trackers name releases in any of them.
  const names = [d.originalTitle ?? "", d.title, ...Object.values(d.localTitles ?? {})];
  const ended = endedIn(d);
  const judged = results.map((r) => ({ r, ok: isSameTitle(r.title, names, d.year, d.kind, ended), dated: yearsIn(r.title).length > 0 }));
  if (d.kind !== "tv") return judged.filter((j) => j.ok).map((j) => j.r);
  const wanted = [...new Set(names.filter(Boolean).map(norm))].filter((n) => n.length > 0);
  const stem = new Map(judged.map((j) => [j.r, titleStem(j.r.title, wanted)]));
  const own = new Set(judged.filter((j) => j.ok && j.dated).map((j) => stem.get(j.r)));
  const other = new Set(judged.filter((j) => !j.ok && j.dated).map((j) => stem.get(j.r)).filter((s): s is string => !!s && !wanted.includes(s) && !own.has(s)));
  return judged.filter((j) => j.ok && (j.dated || !other.has(stem.get(j.r) ?? ""))).map((j) => j.r);
}

/** The year an ended series' last season began (TMDB's "Ended" or "Canceled"), else null: a series going on has no end yet. */
export function endedIn(d: { kind: "movie" | "tv"; status?: string | null; seasons?: readonly { seasonNumber: number; airDate: string | null }[] }): number | null {
  if (d.kind !== "tv" || (d.status !== "Ended" && d.status !== "Canceled")) return null;
  const years = (d.seasons ?? []).filter((s) => s.seasonNumber > 0 && s.airDate).map((s) => Number(s.airDate!.slice(0, 4)));
  return years.length ? Math.max(...years) : null;
}

