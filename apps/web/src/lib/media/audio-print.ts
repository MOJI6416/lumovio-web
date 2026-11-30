/*
 * A light print of a file's sound, taken by the device from what it plays: ten frames a second, each 32 bits saying,
 * for 16 bands between 250 Hz and 4 kHz, whether the band is louder now (the last half second) than over the last five
 * seconds, and whether it rose more than the band above it. Episodes of one release share their intro, and usually
 * their credits, sample for sample: their prints agree there — and only there — at one offset, whatever was played
 * before. Measured on a series' episodes: a fifth of the bits differ in their intro, half anywhere else. The prints
 * never leave the device.
 *
 * A print is a Uint32Array of slots, one a tenth of a second of the file: 0 where nothing was heard (not played,
 * silence, the first seconds after a jump), else the frame's bits.
 */

/** Seconds of the file a slot stands for. */
export const SLOT = 0.1;
const BANDS = 17;
const LOW_HZ = 250;
const HIGH_HZ = 4000;
/** Slots a band's "now" and its "lately" are averaged over. */
const NOW = 5;
const LATELY = 50;

/** The FFT bins that bound each band (BANDS + 1 edges, increasing), for an analyser's sample rate and size. */
export function bandEdges(sampleRate: number, fftSize: number): Int32Array {
  const edges = new Int32Array(BANDS + 1);
  const binHz = sampleRate / fftSize;
  for (let k = 0; k <= BANDS; k++) {
    const bin = Math.round((LOW_HZ * (HIGH_HZ / LOW_HZ) ** (k / BANDS)) / binHz);
    edges[k] = k === 0 ? bin : Math.max(bin, edges[k - 1]! + 1);
  }
  return edges;
}

/**
 * The bands' loudness (dB) from a spectrum in dB (an AnalyserNode's `getFloatFrequencyData`), into `out`. False when
 * the frame is silent: its print would be noise.
 */
export function bandLevels(spectrum: Float32Array, edges: Int32Array, out: Float32Array): boolean {
  let loudest = -Infinity;
  for (let k = 0; k < BANDS; k++) {
    let sum = 0;
    for (let b = edges[k]!; b < edges[k + 1]!; b++) {
      const db = spectrum[b]!;
      if (db > -200) sum += 10 ** (db / 10);
    }
    const level = 10 * Math.log10(sum + 1e-20);
    out[k] = level;
    if (level > loudest) loudest = level;
  }
  return loudest > -75;
}

/**
 * Turns the bands' levels at successive slots into slot values: each slot's against the five seconds before it. A jump
 * (a seek, a gap of more than a few slots) starts over: a slot needs half of its five seconds heard.
 */
export class Printer {
  private readonly ring = new Float32Array(LATELY * BANDS);
  private readonly heard = new Uint8Array(LATELY);
  private last = -1;
  private readonly now = new Float32Array(BANDS);
  private readonly lately = new Float32Array(BANDS);

  /** The value of slot `slot` from its levels (null: silent there). 0 until there is enough before it. */
  push(slot: number, levels: Float32Array | null): number {
    if (this.last >= 0 && (slot <= this.last - 1 || slot > this.last + 3)) {
      this.heard.fill(0);
      this.last = -1;
    }
    // Slots skipped since the last (a late frame) heard nothing.
    for (let s = this.last + 1; this.last >= 0 && s < slot; s++) this.heard[s % LATELY] = 0;
    const at = slot % LATELY;
    if (slot === this.last) return 0;
    this.last = slot;
    this.heard[at] = levels ? 1 : 0;
    if (!levels) return 0;
    this.ring.set(levels, at * BANDS);
    let n = 0;
    let m = 0;
    this.now.fill(0);
    this.lately.fill(0);
    for (let k = 0; k < LATELY; k++) {
      const s = slot - k;
      if (s < 0) break;
      if (!this.heard[s % LATELY]) continue;
      const o = (s % LATELY) * BANDS;
      for (let b = 0; b < BANDS; b++) this.lately[b] = this.lately[b]! + this.ring[o + b]!;
      m++;
      if (k < NOW) {
        for (let b = 0; b < BANDS; b++) this.now[b] = this.now[b]! + this.ring[o + b]!;
        n++;
      }
    }
    if (m < LATELY / 2 || n < Math.ceil(NOW / 2)) return 0;
    let h = 0;
    for (let b = 0; b < 16; b++) {
      const d = this.now[b]! / n - this.lately[b]! / m;
      const up = this.now[b + 1]! / n - this.lately[b + 1]! / m;
      if (d > 0) h |= 1 << b;
      if (d > up) h |= 1 << (b + 16);
    }
    // 0 stands for "nothing heard".
    return h >>> 0 || 1;
  }
}

const BITS = new Uint8Array(1 << 16);
for (let i = 1; i < BITS.length; i++) BITS[i] = (i & 1) + BITS[i >> 1]!;
/** Bits two heard slots disagree in (0–32). */
const differ = (x: number, y: number) => {
  const z = x ^ y;
  return BITS[z & 0xffff]! + BITS[z >>> 16]!;
};
const B = 32;

/** A stretch both prints share: where it starts in each (slots), how long it is and the share of bits that differ. */
export interface Shared {
  a: number;
  b: number;
  len: number;
  ber: number;
}

/** Chances for a long search to let the page breathe (a resolved promise when there's no need). */
export type Breathe = () => Promise<void>;

// A stretch counts when, over a window of this many slots (three seconds), fewer bits than this share differ: two
// unrelated sounds differ in half their bits, the same sound heard twice (other moments, other analysers) in a fifth.
const WINDOW = 30;
const SAME = 0.3;
// The search's first pass looks at every other slot of a ten-second window.
const COARSE = 100;

/**
 * The stretches two prints share, the longest first: each at least `minLen` slots long. A gap of up to `gap` slots
 * where they differ (a voice over the music, a frame lost) doesn't end a stretch.
 */
export async function sharedStretches(a: Uint32Array, b: Uint32Array, opts: { minLen: number; gap?: number; max?: number; breathe?: Breathe }): Promise<Shared[]> {
  const gap = opts.gap ?? 30;
  // Pass 1: every offset (a slot i of `a` against i - off of `b`), its best ten-second window on every other slot.
  const half = COARSE / 2;
  const ringMiss = new Int32Array(half);
  const ringSeen = new Uint8Array(half);
  const scored: { off: number; ber: number }[] = [];
  let work = 0;
  for (let off = -(b.length - 1); off < a.length; off++) {
    const from = Math.max(0, off);
    const to = Math.min(a.length, b.length + off);
    if (to - from < opts.minLen) continue;
    ringMiss.fill(0);
    ringSeen.fill(0);
    let miss = 0;
    let seen = 0;
    let best = 1;
    let r = 0;
    for (let i = from; i < to; i += 2) {
      const x = a[i]!;
      const y = b[i - off]!;
      const heard = x !== 0 && y !== 0;
      miss -= ringMiss[r]!;
      seen -= ringSeen[r]!;
      ringMiss[r] = heard ? differ(x, y) : 0;
      ringSeen[r] = heard ? 1 : 0;
      miss += ringMiss[r]!;
      seen += ringSeen[r]!;
      r = (r + 1) % half;
      if (seen >= half * 0.6) {
        const ber = miss / (B * seen);
        if (ber < best) best = ber;
      }
    }
    work += (to - from) >> 1;
    if (best < SAME + 0.04) scored.push({ off, ber: best });
    if (work > 400_000 && opts.breathe) {
      work = 0;
      await opts.breathe();
    }
  }
  scored.sort((x, y) => x.ber - y.ber);
  const offsets: number[] = [];
  for (const s of scored) {
    if (offsets.some((o) => Math.abs(o - s.off) <= 3)) continue;
    offsets.push(s.off);
    if (offsets.length >= 8) break;
  }
  // Pass 2: at each candidate offset (and its neighbours), the stretches every slot of a three-second window agrees in.
  const found: Shared[] = [];
  for (const center of offsets) {
    // The offset is the one of its neighbours the stretch agrees best at (a near one may stretch a little longer).
    const near: Shared[] = [];
    for (let off = center - 2; off <= center + 2; off++) {
      const s = longestAt(a, b, off, opts.minLen, gap);
      if (s) near.push(s);
    }
    const longest = Math.max(0, ...near.map((s) => s.len));
    const pick = near.filter((s) => s.len >= longest * 0.8).sort((x, y) => x.ber - y.ber)[0] ?? null;
    if (pick && !found.some((f) => overlaps(f, pick))) found.push(pick);
  }
  // Parts of one stretch at one offset, split where something differs over it (a dub's voice over the intro's middle).
  found.sort((x, y) => x.a - y.a);
  const joined: Shared[] = [];
  for (const s of found) {
    const j = joined.find((x) => Math.abs(x.a - x.b - (s.a - s.b)) <= 5 && s.a - (x.a + x.len) <= JOIN && s.a >= x.a);
    if (!j) {
      joined.push({ ...s });
      continue;
    }
    const end = Math.max(j.a + j.len, s.a + s.len);
    j.ber = (j.ber * j.len + s.ber * s.len) / (j.len + s.len);
    j.len = end - j.a;
  }
  return joined.sort((x, y) => y.len - x.len).slice(0, opts.max ?? 4);
}

/** Parts of a stretch this far apart (slots) at one offset are one stretch, each part at least `JOIN_PART` long. */
const JOIN = 300;
const JOIN_PART = 50;

const overlaps = (x: Shared, y: Shared) => x.a < y.a + y.len && y.a < x.a + x.len;

/** The longest stretch where `a` (slot i) and `b` (slot i - off) agree, with its ends trimmed to where they agree. */
function longestAt(a: Uint32Array, b: Uint32Array, off: number, minLen: number, gap: number): Shared | null {
  const from = Math.max(0, off);
  const to = Math.min(a.length, b.length + off);
  if (to - from < minLen) return null;
  const n = to - from;
  const miss = new Int16Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    const x = a[from + i]!;
    const y = b[from + i - off]!;
    if (x !== 0 && y !== 0) miss[i] = differ(x, y);
  }
  // Slots whose window agrees.
  const good = new Uint8Array(n);
  const h = WINDOW >> 1;
  let m = 0;
  let s = 0;
  for (let i = 0; i < Math.min(n, h); i++)
    if (miss[i]! >= 0) {
      m += miss[i]!;
      s++;
    }
  for (let i = 0; i < n; i++) {
    const add = i + h;
    if (add < n && miss[add]! >= 0) {
      m += miss[add]!;
      s++;
    }
    const drop = i - h - 1;
    if (drop >= 0 && miss[drop]! >= 0) {
      m -= miss[drop]!;
      s--;
    }
    good[i] = s >= WINDOW * 0.4 && m / (B * s) < SAME ? 1 : 0;
  }
  // Runs of good slots, joined across short gaps; then runs of five seconds or more joined across longer ones, where
  // something differs over the middle (a dub's voice over a part of the intro): the longest such chain, mostly good.
  const runs: [number, number][] = [];
  let start = -1;
  let lastGood = -1;
  for (let i = 0; i < n; i++) {
    if (!good[i]) continue;
    if (start < 0 || i - lastGood > gap) {
      if (start >= 0) runs.push([start, lastGood]);
      start = i;
    }
    lastGood = i;
  }
  if (start >= 0) runs.push([start, lastGood]);
  let bestStart = -1;
  let bestEnd = -1;
  let chain: { from: number; to: number; good: number } | null = null;
  const consider = (c: { from: number; to: number; good: number } | null) => {
    if (c && c.good >= 0.6 * (c.to - c.from + 1) && c.to - c.from > bestEnd - bestStart) {
      bestStart = c.from;
      bestEnd = c.to;
    }
  };
  for (const [from, to] of runs) {
    if (to - from + 1 < JOIN_PART) continue;
    if (chain && from - chain.to <= JOIN) {
      chain.to = to;
      chain.good += to - from + 1;
    } else {
      consider(chain);
      chain = { from, to, good: to - from + 1 };
    }
  }
  consider(chain);
  // No part that long: the longest run, if it is long enough itself.
  if (bestStart < 0)
    for (const [from, to] of runs)
      if (to - from > bestEnd - bestStart) {
        bestStart = from;
        bestEnd = to;
      }
  if (bestStart < 0) return null;
  // The window reaches half of it past the true ends: trim to the first and last slots that agree themselves.
  const close = (i: number) => miss[i]! >= 0 && miss[i]! <= 8;
  let lo = Math.max(0, bestStart - h);
  while (lo < bestEnd && !(close(lo) && close(lo + 1))) lo++;
  let hi = Math.min(n - 1, bestEnd + h);
  while (hi > lo && !(close(hi) && close(hi - 1))) hi--;
  const len = hi - lo + 1;
  if (len < minLen) return null;
  let mm = 0;
  let ss = 0;
  for (let i = lo; i <= hi; i++)
    if (miss[i]! >= 0) {
      mm += miss[i]!;
      ss++;
    }
  return { a: from + lo, b: from + lo - off, len, ber: ss ? mm / (B * ss) : 1 };
}

/**
 * Where the `n` slots of `a` up to `at` stand in `b` between slots `from` and `to`: the offset (a slot i of `a` is
 * i - off of `b`) where they agree best, if they agree. For the button that shows in the first seconds of an intro
 * already known in another episode.
 */
export function locate(a: Uint32Array, at: number, n: number, b: Uint32Array, from: number, to: number): { off: number; ber: number } | null {
  const lo = Math.max(0, at - n + 1);
  let heard = 0;
  for (let i = lo; i <= at; i++) if (a[i]) heard++;
  if (heard < n * 0.6) return null;
  let best: { off: number; ber: number } | null = null;
  for (let j = Math.max(0, from); j + (at - lo) < Math.min(b.length, to); j++) {
    const off = lo - j;
    let m = 0;
    let s = 0;
    for (let i = lo; i <= at; i++) {
      const x = a[i]!;
      const y = b[i - off]!;
      if (x && y) {
        m += differ(x, y);
        s++;
      }
    }
    if (s < n * 0.5) continue;
    const ber = m / (B * s);
    if (!best || ber < best.ber) best = { off, ber };
  }
  return best && best.ber < SAME - 0.03 ? best : null;
}

/** How many slots of `p` between `from` and `to` were heard. */
export function heardIn(p: Uint32Array, from: number, to: number): number {
  let n = 0;
  for (let i = Math.max(0, from); i < Math.min(p.length, to); i++) if (p[i]) n++;
  return n;
}
