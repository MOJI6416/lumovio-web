import type { SkipMark } from "@lumovio/contracts";
import type { MediaSegment } from "./types";

/** Between two pieces of credits, a scene this long (seconds) or longer — and not longer than the second. */
const SCENE_MIN = 5;
const SCENE_MAX = 600;

/**
 * Marks as the player's segments, in order, inside the file. One of each kind but the credits: a second piece of them
 * only with a scene between the two (5 s to 10 min). An intro, recap or studio's intro in the file's second half, or
 * credits and a preview in its first, is a database's mislabelled entry and is left out; a studio's intro starts the file.
 */
export function asSegments(marks: readonly SkipMark[], duration: number | null): MediaSegment[] {
  const out: MediaSegment[] = [];
  for (const m of [...marks].sort((a, b) => a.start - b.start)) {
    const end = duration ? Math.min(m.end, duration) : m.end;
    if (end - m.start < (m.kind === "studio" ? 2 : 3)) continue;
    const late = m.kind === "outro" || m.kind === "preview";
    if (duration && (late ? m.start < duration / 2 : m.start > duration / 2)) continue;
    if (m.kind === "studio" && m.start > 5) continue;
    const same = out.filter((s) => s.kind === m.kind);
    if (m.kind === "outro") {
      const gap = same.length ? m.start - same[0]!.end : 0;
      if (same.length > 1 || (same.length === 1 && (gap < SCENE_MIN || gap > SCENE_MAX))) continue;
    } else if (same.length) continue;
    out.push({ kind: m.kind, start: Math.max(0, m.start), end });
  }
  return out;
}

/** `a`'s marks, with the kinds only `b` has. */
export const withKinds = (a: readonly SkipMark[], b: readonly SkipMark[]): SkipMark[] => [...a, ...b.filter((m) => !a.some((x) => x.kind === m.kind))].sort((x, y) => x.start - y.start);
