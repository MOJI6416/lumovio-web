import type { SkipMark } from "@lumovio/contracts";
import type { MediaSegment } from "./types";

/**
 * Marks as the player's segments: one of each kind, inside the file, in order. An intro or recap in the file's second
 * half, or credits in its first, is a database's mislabelled entry and is left out.
 */
export function asSegments(marks: readonly SkipMark[], duration: number | null): MediaSegment[] {
  const out: MediaSegment[] = [];
  for (const m of [...marks].sort((a, b) => a.start - b.start)) {
    if (out.some((s) => s.kind === m.kind)) continue;
    if (duration && (m.kind === "outro" ? m.start < duration / 2 : m.start > duration / 2)) continue;
    const end = duration ? Math.min(m.end, duration) : m.end;
    if (end - m.start >= 3) out.push({ kind: m.kind, start: Math.max(0, m.start), end });
  }
  return out;
}

/** `a`'s marks, with the kinds only `b` has. */
export const withKinds = (a: readonly SkipMark[], b: readonly SkipMark[]): SkipMark[] => [...a, ...b.filter((m) => !a.some((x) => x.kind === m.kind))].sort((x, y) => x.start - y.start);
