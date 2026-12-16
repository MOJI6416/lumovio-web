"use client";

import type { SkipMark, SkipTimes } from "@lumovio/contracts";
import { type RefObject, useEffect, useState } from "react";
import { torrentDigest } from "@/lib/media/release-files";
import type { PrintRow, SkipFinder, SoundTap } from "@/lib/media/skip-prints";
import { asSegments, withKinds } from "@/lib/media/skip-segments";
import type { MediaSegment, PreparedPlayback } from "@/lib/media/types";
import { soundProcessable } from "./sound";

/** The episode a playback is, as Lumovio numbers it (the title's code or "tv:<id>"): its skip times are kept by it. */
export interface SkipEpisode {
  title: string;
  /** Null for a film: only the databases' times and the file's, no sound to compare with. */
  season: number | null;
  episode: number | null;
  /** What this file's sound confirmed goes to Lumovio for the file's next viewers (not from a kids profile). */
  share: boolean;
}

const breathe = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * The intro, recap and credits the player offers to skip. The file's own chapters (or the server's segments) when it
 * has them, supplemented only with a missing recap. Otherwise, for an episode: what devices confirmed in this very file, the open
 * databases' times when the file is their cut (its length), and — for a torrent's file whose sound this browser hands
 * over (`listen`) — what its sound says against the season's other files this device played (`skip-prints`): the
 * databases' times placed by an intro found so, the intro and credits found so. What its sound confirmed is shared as
 * numbers, by the file, for the next viewer of it.
 */
export function useSkipTimes(ref: RefObject<HTMLVideoElement | null>, prepared: PreparedPlayback, episode: SkipEpisode | null, listen: boolean): MediaSegment[] {
  const own = prepared.segments;
  const [found, setFound] = useState<{ marks: SkipMark[]; duration: number | null }>({ marks: [], duration: null });
  const hash = prepared.torrentFile?.hash;
  const file = prepared.torrentFile?.file;
  const title = episode?.title;
  const season = episode?.season;
  const number = episode?.episode;
  const sharing = episode?.share ?? false;
  const hasOwn = Boolean(own?.length);

  useEffect(() => {
    const video = ref.current;
    if (!video || title === undefined || season === undefined || number === undefined) return;
    const film = season === null || number === null;
    if (hasOwn && (film || own?.some((s) => s.kind === "recap"))) return;
    let stopped = false;
    const ctl = new AbortController();
    let times: SkipTimes | null = null;
    let row: PrintRow | null = null;
    let finder: SkipFinder | null = null;
    let tap: SoundTap | null = null;
    // Loaded when an episode plays: the times' part, and the sound's only for a torrent's file whose sound is handed over.
    let lib: typeof import("@/lib/media/skip-times") | null = null;
    let prints: typeof import("@/lib/media/skip-prints") | null = null;
    let dirty = false;
    // Slots heard since the last search for shared stretches: none new, nothing to search again.
    let heard = 0;

    const duration = () => (Number.isFinite(video.duration) && video.duration > 0 ? video.duration : (prepared.durationSec ?? null));
    // A database's times for this very cut first (timed by people, to the frame), then what devices confirmed in the
    // file, then what this device found.
    const current = (): SkipMark[] => {
      const d = duration();
      if (hasOwn && own) return d && lib ? lib.missingRecap(times, own, d) : [];
      // A studio's intro the file is known to start with moves a database's cut onto it.
      const known = withKinds(times?.file ?? [], row?.marks ?? []);
      const studio = known.find((m) => m.kind === "studio")?.end ?? 0;
      let marks: SkipMark[] = d && lib ? lib.fittingTimes(times, d, { studio, film }) : [];
      marks = withKinds(marks, times?.file ?? []);
      if (row) marks = withKinds(marks, row.marks);
      if (!film && d && lib && !marks.some((m) => m.kind === "recap")) {
        marks = withKinds(marks, lib.missingRecap(times, marks, d));
      }
      return marks;
    };
    const show = () => {
      if (!stopped) setFound({ marks: current(), duration: duration() });
    };
    // A database's times placed by the intro this file's sound found: they take the place of what the sound found.
    const align = () => {
      const intro = row?.marks.find((m) => m.kind === "intro");
      if (!row || !intro || row.placed) return;
      const placed = lib?.alignedTimes(times, intro, row.duration);
      if (placed?.length) {
        row.marks = withKinds(placed, row.marks);
        row.placed = true;
        dirty = true;
      }
    };
    const share = (r: PrintRow) => {
      if (sharing && r.marks.length) void lib?.shareMarks({ torrent: r.torrent, file: r.file, durationSec: Math.round(r.duration * 10) / 10, marks: r.marks }).catch(() => {}); // ui-lint-ignore swallowed-error: sharing in the background — a failure only means the next viewer finds them again
    };
    const save = async () => {
      if (!row || !dirty) return;
      dirty = false;
      await prints?.savePrint(row);
    };
    const discover = async () => {
      if (!finder || !row || heard < 50) return;
      heard = 0;
      const { mine, theirs } = await finder.discover(video.currentTime, breathe);
      if (mine.length) {
        align();
        dirty = true;
        show();
        share(row);
      }
      for (const o of theirs) {
        await prints?.savePrint(o);
        share(o);
      }
      if (mine.length) await save();
    };

    const begin = async () => {
      const digest = hash ? await torrentDigest(hash) : null;
      lib = await import("@/lib/media/skip-times");
      times = await lib.fetchSkipTimes({ title, season, episode: number, torrent: digest, file }, ctl.signal);
      if (stopped) return;
      show();
      // The sound is printed for a torrent's episode (the print is kept by the file), where the browser hands it over.
      if (hasOwn || !listen || film || !digest || file === undefined || season === null || number === null) return;
      const d = duration();
      if (!d || d < 300) return;
      const key = `${digest}:${file}`;
      prints = await import("@/lib/media/skip-prints");
      if (stopped) return;
      const kept = await prints.loadPrint(key);
      row = kept && Math.abs(kept.duration - d) <= 1 ? kept : prints.newPrint({ key, title, season, episode: number, torrent: digest, file, duration: d });
      const others = await prints.seasonPrints(row);
      if (stopped) return;
      // The same release's files start with the same studio's intro.
      const sibling = others.find((o) => o.torrent === row?.torrent && o.marks.some((m) => m.kind === "studio"))?.marks.find((m) => m.kind === "studio");
      if (sibling && !row.marks.some((m) => m.kind === "studio")) row.marks = withKinds([sibling], row.marks);
      finder = new prints.SkipFinder(row, others);
      align();
      show();
    };
    const go = () => void begin().catch(() => {}); // ui-lint-ignore swallowed-error: no skip times known is the button not shown, not an error
    if (duration()) go();
    else video.addEventListener("loadedmetadata", go, { once: true });
    const stopLookup = () => {
      stopped = true;
      ctl.abort();
      video.removeEventListener("loadedmetadata", go);
    };
    if (hasOwn || film || !listen || !hash || file === undefined) return stopLookup;

    // What plays, ten frames a second — at normal speed only (another speed stretches the sound).
    // The copy of the sound is taken once the element plays something this browser hands over (a rebuild's source is
    // set after the preparation).
    let noTap = false;
    const frames = window.setInterval(() => {
      if (!row || noTap) return;
      if (!tap) {
        if (video.readyState < 2 || !soundProcessable(video, false)) return;
        tap = prints?.SoundTap.open(video) ?? null;
        if (!tap) noTap = true;
        return;
      }
      if (video.paused || video.seeking || video.playbackRate !== 1 || video.readyState < 3) {
        tap.reset();
        return;
      }
      const t = video.currentTime;
      if (prints?.record(row, t, tap.frame(t))) {
        dirty = true;
        heard++;
      }
    }, 100);
    // Every second: an intro or credits known in another file, placed here; every 20 s: what this file shares with them.
    let n = 0;
    const checks = window.setInterval(() => {
      if (!tap || !row || !finder) return;
      n++;
      if (!video.paused && finder.locateNow(video.currentTime).length) {
        align();
        dirty = true;
        show();
        share(row);
      }
      if (n % 20 === 0 && !video.paused) void discover();
      if (n % 30 === 0) void save();
    }, 1000);
    const onPause = () => void discover().then(save);
    const onHide = () => void save();
    video.addEventListener("pause", onPause);
    window.addEventListener("pagehide", onHide);
    return () => {
      stopLookup();
      window.clearInterval(frames);
      window.clearInterval(checks);
      video.removeEventListener("pause", onPause);
      window.removeEventListener("pagehide", onHide);
      tap?.close();
      // Kept first (the next episode reads it), then searched once more.
      void save().then(discover).then(save).catch(() => {}); // ui-lint-ignore swallowed-error: the player is gone; an unsaved print is taken again next time
    };
  }, [ref, hash, file, title, season, number, sharing, own, hasOwn, listen, prepared.durationSec]);

  const extra = asSegments(found.marks, found.duration);
  return hasOwn && own ? [...own, ...extra].sort((a, b) => a.start - b.start) : extra;
}
