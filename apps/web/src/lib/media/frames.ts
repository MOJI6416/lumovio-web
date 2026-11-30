import { torrentDigest } from "./release-files";

/*
 * Frames over the timeline for files that come with none (a torrent's), taken by this device from the picture it plays:
 * one for every `FRAME_STEP` seconds of the file, kept on this device by the file (the digest of its torrent and its
 * number), so the same file continued, rewound or played again shows them over what was watched. Nothing is read for
 * them — only frames the player shows anyway, so a file's frames grow with what this device played of it. A picture from
 * another address that doesn't allow reading it (no CORS) gives none.
 */

/** Seconds of the file one frame stands for. */
export const FRAME_STEP = 10;
const WIDTH = 320;
const QUALITY = 0.7;
/** Frames kept on the device (~10 KB each); past it, the files played longest ago lose theirs. */
const KEPT = 5000;
/** Real time between two frames taken: playing fast or skipping around takes no more. */
const GAP_MS = 2000;
/**
 * A frame of one flat colour (a black screen, or a picture this device draws as nothing) encodes this small: it shows
 * nothing, so it isn't kept, and the step is tried again. So many in a row, and this device can't read the picture.
 */
const FLAT_BYTES: Record<string, number> = { "image/webp": 1000, "image/jpeg": 1500 };
const FLAT_MAX = 60;

interface FileRow {
  key: string;
  used: number;
  w: number;
  h: number;
}
interface FrameRow {
  slot: number;
  blob: Blob;
}

const ask = <T>(req: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
const ofFile = (key: string) => IDBKeyRange.bound([key, 0], [key, Number.POSITIVE_INFINITY]);

/** Keeps the device's frames under `KEPT`: the files played longest ago go first, never `playing`. */
async function trim(db: IDBDatabase, playing: string) {
  const tx = db.transaction(["files", "frames"], "readwrite");
  const files = tx.objectStore("files");
  const frames = tx.objectStore("frames");
  const rows = (await ask(files.getAll())) as FileRow[];
  const counts = await Promise.all(rows.map((r) => ask(frames.count(ofFile(r.key)))));
  let total = counts.reduce((a, b) => a + b, 0);
  const oldest = rows.map((row, i) => ({ row, n: counts[i] ?? 0 })).filter((x) => x.row.key !== playing).sort((a, b) => a.row.used - b.row.used);
  for (const { row, n } of oldest) {
    if (total <= KEPT) break;
    frames.delete(ofFile(row.key));
    files.delete(row.key);
    total -= n;
  }
}

let opened: Promise<IDBDatabase | null> | null = null;
let trimmed = false;
/** The device's frames (null where IndexedDB isn't there, e.g. some private windows: the frames stay with the page). */
function database(): Promise<IDBDatabase | null> {
  opened ??= new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open("lumovio-frames", 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore("frames");
        req.result.createObjectStore("files", { keyPath: "key" });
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

const webp = () => {
  try {
    const c = document.createElement("canvas");
    c.width = c.height = 1;
    return c.toDataURL("image/webp").startsWith("data:image/webp");
  } catch {
    return false;
  }
};
const later = (fn: () => void) => (typeof requestIdleCallback === "function" ? requestIdleCallback(fn, { timeout: 1000 }) : setTimeout(fn, 50));

export interface TimelineFrames {
  /** The frame of this step of the file (`FRAME_STEP` seconds each), or null where this device has none. */
  url(slot: number): string | null;
  stop(): void;
}

/**
 * The frames of a torrent's file: those this device kept, and one taken from `video` for every step it plays that has
 * none (in idle time, one at most every `GAP_MS`). `onSize` tells their size in px once it is known.
 */
export function timelineFrames(video: HTMLVideoElement, file: { hash: string; file: number }, onSize: (w: number, h: number) => void): TimelineFrames {
  const blobs = new Map<number, Blob>();
  const urls = new Map<number, string>();
  let stopped = false;
  // Off for a picture that can't be read, and once stopped.
  let taking = true;
  let busy = false;
  let last = Number.NEGATIVE_INFINITY;
  let flat = 0;
  let size: { w: number; h: number } | null = null;
  let canvas: HTMLCanvasElement | null = null;
  const type = webp() ? "image/webp" : "image/jpeg";
  const sized = (w: number, h: number) => {
    if (size?.w === w && size.h === h) return;
    size = { w, h };
    onSize(w, h);
  };

  // What this device kept of the file; the file counts as played now, so it is the last to lose its frames.
  const key = (async () => {
    const digest = await torrentDigest(file.hash);
    const db = digest ? await database() : null;
    if (!digest || !db || stopped) return null;
    const k = `${digest}:${file.file}`;
    const tx = db.transaction(["files", "frames"], "readwrite");
    const [row, rows] = await Promise.all([ask(tx.objectStore("files").get(k)) as Promise<FileRow | undefined>, ask(tx.objectStore("frames").getAll(ofFile(k))) as Promise<FrameRow[]>]);
    if (row) tx.objectStore("files").put({ ...row, used: Date.now() } satisfies FileRow);
    for (const r of rows) if (!blobs.has(r.slot)) blobs.set(r.slot, r.blob);
    if (row && !size) sized(row.w, row.h);
    // Once a page, after this file counts as played now: so it never loses the frames it is about to show.
    if (!trimmed) {
      trimmed = true;
      void trim(db, k).catch(() => undefined); // ui-lint-ignore swallowed-error: frames are an extra nobody asked for; a failed trim leaves them as they were
    }
    return k;
  })().catch(() => null); // ui-lint-ignore swallowed-error: no storage on this device — the frames stay with the page, nothing to tell

  const keep = async (slot: number, blob: Blob, w: number, h: number) => {
    const k = await key;
    const db = k ? await database() : null;
    if (!k || !db) return;
    try {
      const tx = db.transaction(["files", "frames"], "readwrite");
      tx.objectStore("frames").put({ slot, blob } satisfies FrameRow, [k, slot]);
      tx.objectStore("files").put({ key: k, used: Date.now(), w, h } satisfies FileRow);
    } catch {
      /* the device's storage is full or refuses: the frame stays with the page */
    }
  };

  const off = () => {
    taking = false;
    busy = false;
    video.removeEventListener("timeupdate", tick);
  };
  const shown = () => taking && !video.seeking && video.readyState >= 2 && video.videoWidth > 0 && !document.hidden;
  const grab = (slot: number) => {
    // The picture may have moved on while this waited.
    if (!shown() || Math.floor(video.currentTime / FRAME_STEP) !== slot) {
      busy = false;
      return;
    }
    last = performance.now();
    const w = WIDTH;
    const h = Math.max(2, Math.round((WIDTH * video.videoHeight) / video.videoWidth / 2) * 2);
    canvas ??= document.createElement("canvas");
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return off();
    // A picture drawn in place of the video's own (Dolby Vision 5 with its colours corrected) is the one shown.
    ctx.drawImage(video.parentElement?.querySelector<HTMLCanvasElement>("canvas[data-picture]") ?? video, 0, 0, w, h);
    try {
      canvas.toBlob(
        (blob) => {
          busy = false;
          if (!blob || stopped) return;
          if (blob.size < (FLAT_BYTES[blob.type] ?? 0)) {
            if (++flat >= FLAT_MAX) off();
            return;
          }
          flat = 0;
          blobs.set(slot, blob);
          sized(w, h);
          void keep(slot, blob, w, h);
        },
        type,
        QUALITY,
      );
    } catch {
      // A picture from another address that doesn't allow reading it: none of its frames can be taken.
      off();
    }
  };
  function tick() {
    if (busy || !shown()) return;
    const slot = Math.floor(video.currentTime / FRAME_STEP);
    if (blobs.has(slot) || performance.now() - last < GAP_MS) return;
    busy = true;
    later(() => grab(slot));
  }
  video.addEventListener("timeupdate", tick);

  return {
    url(slot) {
      const blob = blobs.get(slot);
      if (!blob) return null;
      let u = urls.get(slot);
      if (!u) {
        u = URL.createObjectURL(blob);
        urls.set(slot, u);
      }
      return u;
    },
    stop() {
      stopped = true;
      off();
      for (const u of urls.values()) URL.revokeObjectURL(u);
      urls.clear();
    },
  };
}
