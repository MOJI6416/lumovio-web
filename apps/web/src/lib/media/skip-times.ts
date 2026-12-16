import type { ReleaseFileMarks, SkipMark, SkipTimes } from "@lumovio/contracts";
import { api } from "@/lib/api";
import type { MediaSegment } from "./types";

/*
 * Fill missing skip times using the episode's cut in the open databases and marks confirmed in this file.
 * A dubbing studio's intro or a different edit can shift the times. The opening, identified by a chapter
 * or by its sound, can place the recap even when the runtime differs.
 */

/** A file's length that tells it is the database's cut: within two seconds. */
const SAME_LENGTH = 2;

export async function fetchSkipTimes(q: { title: string; season: number | null; episode: number | null; torrent?: string | null; file?: number | null }, signal?: AbortSignal): Promise<SkipTimes | null> {
  const p = new URLSearchParams({ title: q.title });
  // A film has neither.
  if (q.season !== null && q.episode !== null) {
    p.set("season", String(q.season));
    p.set("episode", String(q.episode));
  }
  if (q.torrent && q.file !== null && q.file !== undefined) {
    p.set("torrent", q.torrent);
    p.set("file", String(q.file));
  }
  try {
    return await api<SkipTimes>(`/api/releases/skips?${p}`, { signal });
  } catch {
    return null;
  }
}

/** Files this device has shared marks of ("<digest>:<file>|<marks>"), the last 300: the same marks go once. */
const SHARED_KEY = "lumovio.sharedSkips.v1";
export async function shareMarks(input: ReleaseFileMarks): Promise<void> {
  const key = `${input.torrent}:${input.file}|${input.marks.map((m) => `${m.kind}${Math.round(m.start)}-${Math.round(m.end)}`).join(",")}`;
  let list: string[] = [];
  try {
    list = JSON.parse(localStorage.getItem(SHARED_KEY) ?? "[]") as string[];
    if (!Array.isArray(list)) list = [];
  } catch {
    list = [];
  }
  if (list.includes(key)) return;
  await api("/api/releases/skips", { method: "POST", json: input });
  try {
    localStorage.setItem(SHARED_KEY, JSON.stringify([...list, key].slice(-300)));
  } catch {
    /* storage unavailable: sent again next time, and kept once */
  }
}

/** A film's file a few seconds off its cut (a studio's logo before it): its credits are placed by the time left. */
const FILM_LOGO = 10;

/** A database's marks moved onto a file by `shift` seconds: credits to the cut's end go to the file's end. */
function moved(e: SkipTimes["episode"][number], marks: readonly SkipMark[], shift: number, duration: number): SkipMark[] {
  return marks
    .map((m) => ({
      kind: m.kind,
      // A recap from the cut's very start starts at the file's, whichever way the file is moved.
      start: Math.max(0, m.start + shift),
      end: (m.kind === "outro" || m.kind === "preview") && e.durationSec !== null && m.end >= e.durationSec - 1 ? duration : Math.min(duration, m.end + shift),
    }))
    .filter((m) => m.end - m.start >= 3);
}

/**
 * The databases' times that fit this file: its length is their cut's (as they are), or their cut's with a dubbing
 * studio's intro before it (`studio`: its end, seconds — moved by it); a film a few seconds off its cut gets its credits
 * and preview by the time left before the end. The first database that has some.
 */
export function fittingTimes(t: SkipTimes | null, duration: number, { studio = 0, film = false }: { studio?: number; film?: boolean } = {}): SkipMark[] {
  for (const e of t?.episode ?? []) {
    if (e.durationSec === null) continue;
    if (Math.abs(e.durationSec - duration) <= SAME_LENGTH) return [...e.marks];
    if (studio > 0 && Math.abs(e.durationSec + studio - duration) <= SAME_LENGTH) return moved(e, e.marks, studio, duration);
    if (film && Math.abs(e.durationSec - duration) <= FILM_LOGO) {
      const late = e.marks.filter((m) => m.kind === "outro" || m.kind === "preview");
      if (late.length) return moved(e, late, duration - e.durationSec, duration);
    }
  }
  return [];
}

/** A database's cut moved onto a file by more than this (seconds) is another cut. */
const MAX_SHIFT = 60;

/** Supplement a partial set of chapters. The stretch before an intro may contain story, so only
 * use an explicit recap. A studio logo and different credits can shift the two ends independently. */
export function missingRecap(times: SkipTimes | null, own: readonly MediaSegment[], duration: number): SkipMark[] {
  if (!times || own.some((s) => s.kind === "recap")) return [];
  const intro = own.find((s) => s.kind === "intro");
  const fits = (m: SkipMark) =>
    m.kind === "recap" && m.start >= 0 && m.end <= duration / 2 && m.end - m.start >= 3 &&
    !own.some((s) => s.start < m.end && s.end > m.start);
  const confirmed = times.file?.find(fits);
  if (confirmed) return [confirmed];
  let fallback: SkipMark | undefined;
  for (const cut of times.episode) {
    const recap = cut.marks.find((m) => m.kind === "recap");
    if (!recap) continue;
    const opening = cut.marks.find((m) => m.kind === "intro");
    if (!intro || !opening) {
      if (cut.durationSec !== null && Math.abs(cut.durationSec - duration) <= SAME_LENGTH && fits(recap)) return [recap];
      continue;
    }

    const shift = intro.start - opening.start;
    const lengthError = Math.abs(opening.end + shift - intro.end);
    const gap = opening.start - recap.end;
    const aligned = Math.abs(shift) <= MAX_SHIFT && lengthError <= SAME_LENGTH &&
      (cut.durationSec === null ? Math.abs(shift) <= 15 : Math.abs(cut.durationSec + shift - duration) <= 5);

    // A recap at the very beginning can be anchored locally, even if the final credits differ.
    // Require a similar theme near the same time and a recap immediately preceding it.
    const atStart = recap.start <= SAME_LENGTH && gap >= -SAME_LENGTH && gap <= 20 &&
      Math.abs(shift) <= 15 && lengthError <= Math.min(10, (intro.end - intro.start) * 0.1) &&
      (cut.durationSec === null || Math.abs(cut.durationSec - duration) <= 15);
    if (!aligned && !atStart) continue;

    const mark = {
      ...recap,
      start: aligned ? Math.max(0, recap.start + shift) : 0,
      end: Math.abs(gap) <= SAME_LENGTH ? intro.start : intro.start - gap,
    };
    if (!fits(mark)) continue;
    // Prefer a confirmed chapter boundary. If a source leaves room for a scene, keep that gap.
    if (mark.end === intro.start) return [mark];
    fallback ??= mark;
  }
  return fallback ? [fallback] : [];
}

/**
 * A database's times placed on a file by the intro its sound found (`intro`, in the file's seconds). The sound's intro
 * starts a few seconds late (each moment's print looks back five seconds) and may end late — the theme's last notes
 * over the episode's first shot are shared too — so the database's intro, moved by some shift, has to start at most 6 s
 * before the sound's and end within 16 s before its end. Shifts tried: none (the file is the database's cut), the
 * difference of the lengths (a studio's intro before the episode), and those that line up the starts or the ends —
 * none of more than a minute (more is another cut, whose credits wouldn't move with its intro). Then the database's own
 * intro, recap and credits, moved by it. Null when no database fits.
 */
export function alignedTimes(t: SkipTimes | null, intro: SkipMark, duration: number): SkipMark[] | null {
  for (const e of t?.episode ?? []) {
    const theirs = e.marks.find((m) => m.kind === "intro");
    if (!theirs) continue;
    const shifts = [0, e.durationSec !== null ? duration - e.durationSec : 0, intro.start - theirs.start, intro.end - theirs.end];
    // A shift is the time the file has more (or less) before the intro: as much as it is longer than the cut, where the
    // database says the cut's length; a studio's few seconds where it doesn't.
    const plausible = (k: number) => k === 0 || (e.durationSec !== null ? Math.abs(duration - e.durationSec - k) <= 5 : Math.abs(k) <= 15);
    const fits = (k: number) =>
      Math.abs(k) <= MAX_SHIFT &&
      plausible(k) &&
      theirs.start + k >= intro.start - 6 && theirs.start + k <= intro.start + 1.5 && theirs.end + k >= intro.end - 16 && theirs.end + k <= intro.end + 2.5;
    const shift = shifts.filter(fits).sort((x, y) => Math.abs(theirs.start + x - (intro.start - 3)) - Math.abs(theirs.start + y - (intro.start - 3)))[0];
    if (shift === undefined) continue;
    return moved(e, e.marks, shift, duration);
  }
  return null;
}

export { asSegments, withKinds } from "./skip-segments";
