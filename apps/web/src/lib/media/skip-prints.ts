import type { SkipMark } from "@lumovio/contracts";
import { bandEdges, bandLevels, locate, Printer, SLOT, sharedStretches } from "./audio-print";
import { withKinds } from "./skip-segments";

/*
 * The intro, credits and a dubbing studio's intro of a torrent's episodes found by their sound, on this device: while a file plays, the print of
 * its first minutes and its last (`audio-print`) — from what it plays, nothing read for it — kept on the device with
 * the episode it is. Two episodes of a season share their intro and credits: where their prints agree for 15 seconds or
 * more, that is where those are in each file. An episode whose intro is known in another one is placed in the first
 * seconds of its own (`locate`): the button shows while the intro plays.
 */

const HEAD_MAX = 600;
const TAIL_MAX = 360;
/** The part of a file whose sound is printed: its first minutes (where the intro is) and its last (the credits). */
export const headSeconds = (duration: number) => Math.min(HEAD_MAX, duration * 0.35);
export const tailSeconds = (duration: number) => Math.min(TAIL_MAX, duration * 0.25);
/** A shared stretch shorter than this is a studio's logo, a sting — not an intro or credits. */
const MIN_SLOTS = Math.round(15 / SLOT);
const MAX_INTRO = 200;
/**
 * A stretch is taken once the playhead is this far past its end (slots): a part after a gap (a voice over the intro's
 * middle) still joins it until then.
 */
const SETTLED = 350;
/** A dubbing studio's intro ends within the file's first minute, and lasts 2 s or more (slots). */
const STUDIO_WITHIN = 60;
const STUDIO_MIN = 20;
/**
 * An intro's shared sound often outlasts its picture (the music's last note over the episode's first shot): the skip
 * lands this much before where the sound stops agreeing (seconds).
 */
const END_EARLY = 1.5;
/** Files whose prints the device keeps (~40 KB each); past it, those played longest ago go. */
const KEPT = 400;

export interface PrintRow {
  /** "<torrent digest>:<file>". */
  key: string;
  /** The title (its code, else "tv:<tmdb id>"), the season and episode in the numbers shown. */
  title: string;
  season: number;
  episode: number;
  torrent: string;
  file: number;
  duration: number;
  head: Uint32Array;
  /** Where the tail's slot 0 is in the file (seconds). */
  tailFrom: number;
  tail: Uint32Array;
  /** What this device found or confirmed in the file. */
  marks: SkipMark[];
  /** `marks` are a database's times placed on the file by its sound (not to be placed again). */
  placed?: boolean;
  used: number;
}

export function newPrint(at: Omit<PrintRow, "head" | "tail" | "tailFrom" | "marks" | "used">): PrintRow {
  const tail = tailSeconds(at.duration);
  return {
    ...at,
    head: new Uint32Array(Math.ceil(headSeconds(at.duration) / SLOT)),
    tailFrom: Math.max(0, at.duration - tail),
    tail: new Uint32Array(Math.ceil(tail / SLOT) + 1),
    marks: [],
    used: Date.now(),
  };
}

/* ── The device's store (IndexedDB) ── */

const ask = <T>(req: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
let opened: Promise<IDBDatabase | null> | null = null;
function database(): Promise<IDBDatabase | null> {
  opened ??= new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open("lumovio-skip-prints", 1);
      req.onupgradeneeded = () => {
        const files = req.result.createObjectStore("files", { keyPath: "key" });
        files.createIndex("season", ["title", "season"]);
        files.createIndex("used", "used");
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return opened;
}

export async function loadPrint(key: string): Promise<PrintRow | null> {
  const db = await database();
  if (!db) return null;
  return ((await ask(db.transaction("files").objectStore("files").get(key)).catch(() => null)) as PrintRow | undefined) ?? null; // ui-lint-ignore swallowed-error: an unreadable print is a new one
}

/** The season's other files this device printed, played last first (the same torrent first). */
export async function seasonPrints(row: Pick<PrintRow, "key" | "title" | "season" | "torrent">, max = 4): Promise<PrintRow[]> {
  const db = await database();
  if (!db) return [];
  const rows = ((await ask(db.transaction("files").objectStore("files").index("season").getAll([row.title, row.season])).catch(() => [])) as PrintRow[]).filter((r) => r.key !== row.key);
  return rows.sort((a, b) => Number(b.torrent === row.torrent) - Number(a.torrent === row.torrent) || b.used - a.used).slice(0, max);
}

let trimmed = false;
export async function savePrint(row: PrintRow): Promise<void> {
  const db = await database();
  if (!db) return;
  const tx = db.transaction("files", "readwrite");
  const files = tx.objectStore("files");
  files.put({ ...row, used: Date.now() });
  if (!trimmed) {
    trimmed = true;
    const n = await ask(files.count());
    if (n > KEPT) {
      let drop = n - KEPT;
      const cursor = files.index("used").openKeyCursor();
      cursor.onsuccess = () => {
        const c = cursor.result;
        if (!c || drop <= 0) return;
        if (c.primaryKey !== row.key) {
          files.delete(c.primaryKey);
          drop--;
        }
        c.continue();
      };
    }
  }
  await new Promise<void>((resolve) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
    tx.onabort = () => resolve();
  });
}

/* ── Hearing what plays ── */

/**
 * The sound of a `<video>` as an analyser hears it, beside the speakers rather than instead of them: a copy of the
 * element's stream (`captureStream`, Chromium), so what plays and how loud never change. Null where the browser has no
 * such copy (Firefox's takes the sound off the element, Safari has none).
 */
export class SoundTap {
  private source: MediaStreamAudioSourceNode | null = null;
  private track: MediaStreamTrack | null = null;
  private readonly analyser: AnalyserNode;
  private readonly spectrum: Float32Array<ArrayBuffer>;
  private readonly edges: Int32Array;
  private readonly levels = new Float32Array(17);
  private printer = new Printer();
  private pressed = false;
  private readonly onPress = () => void this.ctx.resume().catch(() => {}); // ui-lint-ignore swallowed-error: tried again with the next press

  private constructor(
    private readonly ctx: AudioContext,
    private readonly stream: MediaStream,
  ) {
    const fftSize = ctx.sampleRate > 30_000 ? 8192 : 4096;
    this.analyser = new AnalyserNode(ctx, { fftSize, smoothingTimeConstant: 0 });
    // Pulled like any node on the way to the speakers, at no volume.
    this.analyser.connect(new GainNode(ctx, { gain: 0 })).connect(ctx.destination);
    this.spectrum = new Float32Array(this.analyser.frequencyBinCount);
    this.edges = bandEdges(ctx.sampleRate, fftSize);
    // A context starts only from a press: until then nothing is heard (and nothing changes for the viewer).
    window.addEventListener("pointerdown", this.onPress, true);
    window.addEventListener("keydown", this.onPress, true);
  }

  static open(video: HTMLVideoElement): SoundTap | null {
    const capture = (video as HTMLVideoElement & { captureStream?: () => MediaStream }).captureStream;
    if (typeof capture !== "function" || typeof AudioContext === "undefined") return null;
    try {
      const stream = capture.call(video);
      const ctx = new AudioContext({ latencyHint: "playback" });
      void ctx.resume().catch(() => {}); // ui-lint-ignore swallowed-error: a context that waits for a press starts with it
      return new SoundTap(ctx, stream);
    } catch {
      return null;
    }
  }

  /**
   * A frame of what plays at `t` (seconds of the file, playing at normal speed): its slot value, 0 when there is none
   * (silence, the first seconds after a jump, nothing heard yet).
   */
  frame(t: number): number {
    // The copy's video is never used; its audio track changes with the element's source.
    for (const v of this.stream.getVideoTracks()) v.stop();
    const audio = this.stream.getAudioTracks()[0] ?? null;
    if (audio !== this.track) {
      this.source?.disconnect();
      this.source = null;
      this.track = audio;
      if (audio) {
        try {
          this.source = this.ctx.createMediaStreamSource(new MediaStream([audio]));
          this.source.connect(this.analyser);
        } catch {
          this.source = null;
        }
      }
      this.printer = new Printer();
    }
    if (!this.source || this.ctx.state !== "running") return 0;
    if (!this.pressed) {
      this.pressed = true;
      window.removeEventListener("pointerdown", this.onPress, true);
      window.removeEventListener("keydown", this.onPress, true);
    }
    this.analyser.getFloatFrequencyData(this.spectrum);
    const heard = bandLevels(this.spectrum, this.edges, this.levels);
    return this.printer.push(Math.round(t / SLOT), heard ? this.levels : null);
  }

  /** Playback jumped or stopped being heard (paused, another speed): what follows starts a new five seconds. */
  reset() {
    this.printer = new Printer();
  }

  close() {
    window.removeEventListener("pointerdown", this.onPress, true);
    window.removeEventListener("keydown", this.onPress, true);
    this.source?.disconnect();
    for (const t of this.stream.getTracks()) t.stop();
    void this.ctx.close().catch(() => {}); // ui-lint-ignore swallowed-error: closing a context already closed
  }
}

/* ── Finding the intro and credits ── */

const slotOf = (t: number) => Math.round(t / SLOT);
const mark = (kind: SkipMark["kind"], start: number, end: number): SkipMark => ({ kind, start: Math.round(start * 10) / 10, end: Math.round(end * 10) / 10 });

/** Puts what played at `t` into the file's print. True when it was a part the print keeps. */
export function record(row: PrintRow, t: number, slot: number): boolean {
  if (!slot) return false;
  const h = slotOf(t);
  if (h < row.head.length) {
    row.head[h] = slot;
    return true;
  }
  const i = slotOf(t - row.tailFrom);
  if (t >= row.tailFrom && i < row.tail.length) {
    row.tail[i] = slot;
    return true;
  }
  return false;
}

/** A place one of the season's other files gave, waiting for a second look a few seconds later to agree. */
interface Seen {
  key: string;
  kind: "intro" | "outro";
  shift: number;
  at: number;
}

export class SkipFinder {
  private seen: Seen | null = null;
  private busy = false;

  constructor(
    readonly row: PrintRow,
    private others: PrintRow[],
  ) {}

  setOthers(others: PrintRow[]) {
    this.others = others;
  }

  /**
   * The intro or credits playing now at `t`, placed by another file of the season where they are known: the same sound
   * there, at one shift, twice a few seconds apart. Returns the marks it found for this file (and keeps them in its row).
   */
  locateNow(t: number): SkipMark[] {
    const row = this.row;
    const inHead = slotOf(t) < row.head.length;
    const kind = inHead ? "intro" : "outro";
    if (row.marks.some((m) => m.kind === kind) || (!inHead && t < row.tailFrom)) return [];
    for (const o of this.others) {
      const known = o.marks.find((m) => m.kind === kind);
      if (!known) continue;
      let shift: number | null = null;
      if (inHead) {
        const hit = locate(row.head, slotOf(t), 40, o.head, slotOf(known.start) - 30, slotOf(known.end));
        if (hit) shift = hit.off * SLOT;
      } else {
        const hit = locate(row.tail, slotOf(t - row.tailFrom), 40, o.tail, slotOf(known.start - o.tailFrom) - 30, slotOf(known.end - o.tailFrom));
        if (hit) shift = row.tailFrom - o.tailFrom + hit.off * SLOT;
      }
      if (shift === null) continue;
      const seen = this.seen;
      if (seen && seen.key === o.key && seen.kind === kind && Math.abs(seen.shift - shift) <= 0.25 && t - seen.at >= 2) {
        this.seen = null;
        const end = kind === "outro" && known.end >= o.duration - 1 ? row.duration : Math.min(row.duration, known.end + shift);
        const found = mark(kind, Math.max(0, known.start + shift), end);
        row.marks = withKinds([found], row.marks);
        return [found];
      }
      if (!seen || seen.key !== o.key || Math.abs(seen.shift - shift) > 0.25) this.seen = { key: o.key, kind, shift, at: t };
      return [];
    }
    return [];
  }

  /**
   * The intro and credits this file shares with the season's other files, where both are heard and the stretch is over
   * (`SETTLED` behind the playhead, or the playhead past that part of the file). Marks found for the other files are
   * kept in their rows.
   */
  async discover(playhead: number, breathe: () => Promise<void>): Promise<{ mine: SkipMark[]; theirs: PrintRow[] }> {
    if (this.busy) return { mine: [], theirs: [] };
    this.busy = true;
    const row = this.row;
    const mine: SkipMark[] = [];
    const theirs: PrintRow[] = [];
    try {
      for (const o of this.others) {
        const needIntro = !row.marks.some((m) => m.kind === "intro") && slotOf(playhead) > MIN_SLOTS;
        const needOutro = !row.marks.some((m) => m.kind === "outro") && playhead > row.tailFrom + 15;
        const needStudio = !row.marks.some((m) => m.kind === "studio") && playhead > STUDIO_WITHIN + 15;
        if (!needIntro && !needOutro && !needStudio) break;
        let changed = false;
        if (needStudio) {
          // A dubbing studio's intro: the same few seconds at the same place from the start of both files, nearly the same
          // sound (unrelated sounds agree by chance only for a moment, and elsewhere).
          const head = slotOf(STUDIO_WITHIN);
          const found = await sharedStretches(row.head.subarray(0, head), o.head.subarray(0, head), { minLen: STUDIO_MIN, gap: 10, max: 3, breathe });
          const s = found.find((x) => Math.abs(x.a - x.b) <= 5 && x.ber <= 0.12 && x.a * SLOT <= 5);
          if (s) {
            const studio = mark("studio", 0, (s.a + s.len) * SLOT);
            row.marks = withKinds([studio], row.marks);
            mine.push(studio);
            if (!o.marks.some((m) => m.kind === "studio")) {
              o.marks = withKinds([mark("studio", 0, (s.b + s.len) * SLOT)], o.marks);
              changed = true;
            }
          }
        }
        if (needIntro) {
          const found = await sharedStretches(row.head, o.head, { minLen: MIN_SLOTS, breathe });
          const s = found.find((x) => x.len * SLOT <= MAX_INTRO && (slotOf(playhead) >= row.head.length || slotOf(playhead) - (x.a + x.len) >= SETTLED));
          if (s) {
            const intro = mark("intro", s.a * SLOT, (s.a + s.len) * SLOT - END_EARLY);
            row.marks = withKinds([intro], row.marks);
            mine.push(intro);
            if (!o.marks.some((m) => m.kind === "intro")) {
              o.marks = withKinds([mark("intro", s.b * SLOT, (s.b + s.len) * SLOT - END_EARLY)], o.marks);
              changed = true;
            }
          }
        }
        if (needOutro) {
          const found = await sharedStretches(row.tail, o.tail, { minLen: MIN_SLOTS, breathe });
          const s = found.find((x) => playhead >= row.duration - 2 || slotOf(playhead - row.tailFrom) - (x.a + x.len) >= SETTLED);
          if (s) {
            const endOf = (r: PrintRow, from: number) => {
              const end = r.tailFrom + (from + s.len) * SLOT;
              return r.duration - end < 30 ? r.duration : end;
            };
            const outro = mark("outro", row.tailFrom + s.a * SLOT, endOf(row, s.a));
            row.marks = withKinds([outro], row.marks);
            mine.push(outro);
            if (!o.marks.some((m) => m.kind === "outro")) {
              o.marks = withKinds([mark("outro", o.tailFrom + s.b * SLOT, endOf(o, s.b))], o.marks);
              changed = true;
            }
          }
        }
        if (changed) theirs.push(o);
      }
    } finally {
      this.busy = false;
    }
    return { mine, theirs };
  }
}
