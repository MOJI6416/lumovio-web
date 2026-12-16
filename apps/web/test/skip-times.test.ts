import type { SkipTimes } from "@lumovio/contracts";
import { describe, expect, it } from "vitest";
import { locate, Printer, SLOT, sharedStretches } from "../src/lib/media/audio-print";
import { alignedTimes, asSegments, fittingTimes, missingRecap } from "../src/lib/media/skip-times";

// The sound's prints of two episodes that share a stretch (their intro), from made-up band levels: a random walk
// per band, the shared part the same sound with a little noise of the analyser.

/** Repeatable random numbers in [-1, 1) from a seed. */
function randoms(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return (s / 0x7fffffff) * 2 - 1;
  };
}

function walk(n: number, seed: number): Float32Array[] {
  const rnd = randoms(seed);
  const out: Float32Array[] = [];
  const level = new Float32Array(17).map(() => -40 + rnd() * 20);
  for (let i = 0; i < n; i++) {
    for (let b = 0; b < 17; b++) level[b] = Math.max(-70, Math.min(-10, level[b]! + rnd() * 3));
    out.push(Float32Array.from(level));
  }
  return out;
}
const noisy = (l: Float32Array[], seed: number) => {
  const rnd = randoms(seed);
  return l.map((x) => x.map((v) => v + rnd() * 0.6));
};
function printOf(levels: Float32Array[]): Uint32Array {
  const p = new Printer();
  const out = new Uint32Array(levels.length);
  levels.forEach((l, i) => {
    out[i] = p.push(i, l);
  });
  return out;
}

const intro = walk(400, 7);
const a = printOf([...walk(600, 1), ...intro, ...walk(800, 2)]);
const b = printOf([...walk(300, 3), ...noisy(intro, 9), ...walk(1100, 4)]);

describe("prints of two episodes", () => {
  it("find the stretch they share, where it is in each", async () => {
    const [s] = await sharedStretches(a, b, { minLen: 150 });
    expect(s).toBeDefined();
    // A slot's print looks back five seconds: a slow made-up sound agrees a few seconds late at both ends (real
    // episodes' intros, measured, within a second or two).
    expect(Math.abs(s!.a - 600)).toBeLessThanOrEqual(60);
    expect(s!.a - s!.b).toBe(300);
    expect(Math.abs(s!.a + s!.len - 1000)).toBeLessThanOrEqual(50);
    expect(s!.ber).toBeLessThan(0.2);
  });

  it("find nothing in two unrelated sounds", async () => {
    expect(await sharedStretches(printOf(walk(1500, 11)), printOf(walk(1500, 12)), { minLen: 150 })).toEqual([]);
  });

  it("place the first seconds of an intro known in the other episode", () => {
    const hit = locate(a, 700, 40, b, 300 - 30, 700);
    expect(hit?.off).toBe(300);
    expect(locate(a, 1300, 40, b, 270, 700)).toBeNull();
  });
});

const times = (durationSec: number | null): SkipTimes => ({
  file: null,
  episode: [
    {
      source: "theintrodb",
      durationSec,
      marks: [
        { kind: "recap", start: 0, end: 283 },
        { kind: "intro", start: 283, end: 389 },
        { kind: "outro", start: 3140.9, end: 3211 },
      ],
    },
  ],
});

describe("a database's times on a file", () => {
  it("supplements a partial set of chapters with the recap alone, including a shifted cut", () => {
    const opening = { kind: "intro" as const, start: 290, end: 396 };
    expect(missingRecap(times(3211), [opening], 3218)).toEqual([{ kind: "recap", start: 7, end: 290 }]);
    expect(missingRecap(times(null), [opening], 3218)).toEqual([{ kind: "recap", start: 7, end: 290 }]);
    expect(missingRecap(times(3211), [{ ...opening, end: 409 }], 3218)).toEqual([]);
    expect(missingRecap(times(3211), [opening], 3300)).toEqual([]);
    expect(missingRecap(null, [opening], 3218)).toEqual([]);
  });

  it("keeps the file's own marks and refuses to skip into another chapter", () => {
    const recap = { kind: "recap" as const, start: 0, end: 120 };
    const credits = { kind: "outro" as const, start: 3140, end: 3211 };
    expect(missingRecap(times(3211), [recap], 3211)).toEqual([]);
    expect(missingRecap(times(3211), [credits], 3211)).toEqual([{ kind: "recap", start: 0, end: 283 }]);
    expect(missingRecap({ ...times(3211), file: [recap] }, [credits], 3211)).toEqual([recap]);
    expect(missingRecap({ episode: [], file: [recap] }, [{ kind: "intro", start: 95, end: 175 }], 3211)).toEqual([]);
  });

  it("uses the chapter boundary for a matching opening even when the credits differ, preserving story gaps", () => {
    const own = [{ kind: "intro" as const, start: 110, end: 214 }];
    const db: SkipTimes = {
      file: null,
      episode: [{
        source: "theintrodb", durationSec: 3214,
        marks: [{ kind: "recap", start: 0, end: 97 }, { kind: "intro", start: 107, end: 213 }],
      }],
    };
    expect(missingRecap(db, own, 3200)).toEqual([{ kind: "recap", start: 0, end: 100 }]);
    db.episode.push({
      source: "introdb", durationSec: null,
      marks: [{ kind: "recap", start: 1, end: 106 }, { kind: "intro", start: 105, end: 215 }],
    });
    expect(missingRecap(db, own, 3200)).toEqual([{ kind: "recap", start: 0, end: 110 }]);
    expect(missingRecap(db, [{ kind: "intro", start: 210, end: 314 }], 3200)).toEqual([]);
    expect(missingRecap(db, [{ kind: "intro", start: 110, end: 140 }], 3200)).toEqual([]);
  });

  it("fit as they are only a file of their cut's length", () => {
    expect(fittingTimes(times(3211), 3212.5)).toHaveLength(3);
    expect(fittingTimes(times(3211), 3221)).toEqual([]);
    expect(fittingTimes(times(null), 3211)).toEqual([]);
  });

  it("are placed by the intro the file's sound found: started a little later, its shared sound running on", () => {
    // The file is the cut: the sound's intro starts 2 s late and its music runs 9 s past the picture.
    expect(alignedTimes(times(3211), { kind: "intro", start: 285, end: 398 }, 3211)).toEqual([
      { kind: "recap", start: 0, end: 283 },
      { kind: "intro", start: 283, end: 389 },
      { kind: "outro", start: 3140.9, end: 3211 },
    ]);
    // A studio's 7 s before the episode: moved by the difference of the lengths.
    expect(alignedTimes(times(3211), { kind: "intro", start: 291.5, end: 396.5 }, 3218)).toEqual([
      { kind: "recap", start: 7, end: 290 },
      { kind: "intro", start: 290, end: 396 },
      { kind: "outro", start: 3147.9, end: 3218 },
    ]);
    // Moved earlier: the recap from the cut's start begins at the file's.
    expect(alignedTimes(times(null), { kind: "intro", start: 279.8, end: 383.5 }, 3205)?.find((m) => m.kind === "recap")).toEqual({ kind: "recap", start: 0, end: 277.5 });
    // Lined up by the intro, but 40 s off while the file is as long as the cut: another episode's times — none.
    expect(alignedTimes(times(3211), { kind: "intro", start: 325, end: 428 }, 3211)).toBeNull();
    // An intro the sound places nowhere near the database's: none.
    expect(alignedTimes(times(3211), { kind: "intro", start: 290, end: 340 }, 3220)).toBeNull();
    expect(alignedTimes(times(3211), { kind: "intro", start: 120, end: 225 }, 3150)).toBeNull();
  });

  it("become one segment of each kind inside the file", () => {
    expect(
      asSegments(
        [
          { kind: "intro", start: 10, end: 90 },
          { kind: "intro", start: 12, end: 92 },
          { kind: "outro", start: 3000, end: 3300 },
        ],
        3200,
      ),
    ).toEqual([
      { kind: "intro", start: 10, end: 90 },
      { kind: "outro", start: 3000, end: 3200 },
    ]);
    // A database's "credits" over the intro, an intro in the second half: left out.
    expect(
      asSegments(
        [
          { kind: "outro", start: 276, end: 324.9 },
          { kind: "outro", start: 3193.4, end: 3384 },
          { kind: "intro", start: 2000, end: 2060 },
        ],
        3384,
      ),
    ).toEqual([{ kind: "outro", start: 3193.4, end: 3384 }]);
    expect(SLOT).toBe(0.1);
  });
});

describe("credits, previews and studios' intros", () => {
  it("keep a second piece of credits only with a scene between them", () => {
    const pieces = (gap: number) =>
      asSegments(
        [
          { kind: "outro", start: 2700, end: 2760 },
          { kind: "outro", start: 2760 + gap, end: 2900 },
        ],
        2900,
      ).filter((s) => s.kind === "outro").length;
    expect(pieces(40)).toBe(2);
    expect(pieces(2)).toBe(1);
    expect(pieces(700)).toBe(1);
  });

  it("keep a preview in the second half and a studio's intro at the start", () => {
    expect(
      asSegments(
        [
          { kind: "studio", start: 0, end: 13.5 },
          { kind: "preview", start: 2850, end: 2890 },
          { kind: "preview", start: 100, end: 140 },
          { kind: "studio", start: 30, end: 40 },
        ],
        2900,
      ),
    ).toEqual([
      { kind: "studio", start: 0, end: 13.5 },
      { kind: "preview", start: 2850, end: 2890 },
    ]);
  });

  it("move a database's cut onto a file that starts with a studio's intro", () => {
    // The file is the cut with 13.5 s of a studio before it.
    expect(fittingTimes(times(3211), 3224.6)).toEqual([]);
    expect(fittingTimes(times(3211), 3224.6, { studio: 13.5 })).toEqual([
      { kind: "recap", start: 13.5, end: 296.5 },
      { kind: "intro", start: 296.5, end: 402.5 },
      { kind: "outro", start: 3154.4, end: 3224.6 },
    ]);
  });

  it("give a film a few seconds off its cut its credits by the time left", () => {
    const film: SkipTimes = { file: null, episode: [{ source: "theintrodb", durationSec: 7200, marks: [{ kind: "intro", start: 30, end: 90 }, { kind: "outro", start: 6900, end: 7200 }] }] };
    expect(fittingTimes(film, 7206, { film: true })).toEqual([{ kind: "outro", start: 6906, end: 7206 }]);
    expect(fittingTimes(film, 7206)).toEqual([]);
    expect(fittingTimes(film, 7230, { film: true })).toEqual([]);
  });
});
