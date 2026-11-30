/*
 * Dolby Vision profile 5 (no HDR10 base layer) in the rebuilt MP4. A browser with a Dolby Vision decoder (Safari on
 * Apple devices) shows it with its colours only when the MP4 says so: the sample entry `dvh1` with the decoder
 * configuration record (`dvcC`), and the type `video/mp4; codecs="dvh1.05.LL"`. Mediabunny copies the HEVC packets,
 * the per-frame metadata (RPU NAL units) among them, but writes a plain `hvc1` entry — decoded as HEVC, the picture is
 * green and purple. The probe gives the record; here it goes into Mediabunny's init segment.
 */

/** The record's fields as probes give them (ffprobe's "DOVI configuration record"). */
export interface DolbyVisionConfig {
  profile: number;
  level: number;
}

type ProbeStream = {
  width?: number;
  height?: number;
  r_frame_rate?: string;
  side_data_list?: { side_data_type?: string; dv_profile?: number; dv_level?: number }[];
};

// The highest picture rate each level takes (luma samples per second), levels 1–13.
const LEVEL_RATES = [22_118_400, 27_648_000, 49_766_400, 62_208_000, 124_416_000, 199_065_600, 248_832_000, 398_131_200, 497_664_000, 995_328_000, 995_328_000, 1_990_656_000, 3_981_312_000];

/** The level a picture of this size and rate needs; an unknown rate counts as 30 fps. */
export function dolbyVisionLevel(width: number, height: number, fps: number | null): number {
  const rate = width * height * (fps && fps > 0 ? fps : 30);
  const i = LEVEL_RATES.findIndex((max) => rate <= max);
  return i < 0 ? LEVEL_RATES.length : i + 1;
}

const frameRate = (r: string | undefined) => {
  const [n, d] = (r ?? "").split("/").map(Number);
  return n && d ? n / d : null;
};

/** Profile 5 of a probed video stream, or null: kept probes have the profile only, so the level is worked out then. */
export function dolbyVision5(stream: ProbeStream | undefined): DolbyVisionConfig | null {
  const dovi = stream?.side_data_list?.find((x) => /dovi|dolby vision/i.test(x.side_data_type ?? ""));
  if (dovi?.dv_profile !== 5) return null;
  const level = dovi.dv_level && dovi.dv_level > 0 ? dovi.dv_level : dolbyVisionLevel(stream?.width ?? 3840, stream?.height ?? 2160, frameRate(stream?.r_frame_rate));
  return { profile: 5, level };
}

const two = (n: number) => String(n).padStart(2, "0");

/**
 * The output's type with its HEVC video as Dolby Vision ("hev1.2.4.L153.B0" → "dvh1.05.06"), or null without HEVC.
 * Always `dvh1`: Mediabunny names HEVC "hev1" but writes the entry as `hvc1`, which becomes `dvh1`.
 */
export function dolbyVisionMime(mime: string, dv: DolbyVisionConfig): string | null {
  const out = mime.replace(/\b(?:hvc1|hev1)(?:\.[\w.]+)?/, `dvh1.${two(dv.profile)}.${two(dv.level)}`);
  return out === mime ? null : out;
}

const fourcc = (b: Uint8Array, at: number) => String.fromCharCode(b[at]!, b[at + 1]!, b[at + 2]!, b[at + 3]!);
const u32 = (b: Uint8Array, at: number) => ((b[at]! << 24) | (b[at + 1]! << 16) | (b[at + 2]! << 8) | b[at + 3]!) >>> 0;

/** The record as a box: `dvcC` up to profile 7, `dvvC` for 8–10, `dvwC` above. Profile 5: base layer and RPU, no enhancement layer. */
export function dolbyVisionBox(dv: DolbyVisionConfig): Uint8Array {
  const box = new Uint8Array(32);
  const view = new DataView(box.buffer);
  view.setUint32(0, 32);
  box.set([...(dv.profile <= 7 ? "dvcC" : dv.profile <= 10 ? "dvvC" : "dvwC")].map((c) => c.charCodeAt(0)), 4);
  box[8] = 1; // version 1.0
  box[9] = 0;
  // profile (7 bits), level (6), rpu_present, el_present, bl_present
  view.setUint16(10, (dv.profile << 9) | (dv.level << 3) | (1 << 2) | (0 << 1) | 1);
  // dv_bl_signal_compatibility_id 0 (none), the rest reserved
  box[12] = 0;
  return box;
}

/** Where a box's children begin, for the boxes on the way to the sample entry. */
const CHILDREN: Record<string, number> = { moov: 8, trak: 8, mdia: 8, minf: 8, stbl: 8, stsd: 16, hvc1: 86 };

/** Whether a write holds the moov among its top-level boxes (Mediabunny writes the ftyp alone first, then the moov with the first fragment). */
export function holdsMoov(chunk: Uint8Array): boolean {
  for (let at = 0; at + 8 <= chunk.length; ) {
    const size = u32(chunk, at);
    if (fourcc(chunk, at + 4) === "moov") return true;
    if (size < 8) return false;
    at += size;
  }
  return false;
}

/**
 * `chunk` (the write of a run that holds its moov, then fragments) with its HEVC sample entry as Dolby Vision:
 * `hvc1` → `dvh1`, the record's box right after `hvcC`, and every box around it that much longer.
 * Null when the chunk holds no whole moov with an HEVC entry — the run then plays as it would without.
 */
export function withDolbyVision(chunk: Uint8Array, dv: DolbyVisionConfig): Uint8Array<ArrayBuffer> | null {
  const path: number[] = [];
  let entry = -1;
  let insertAt = -1;
  const walk = (from: number, to: number): boolean => {
    for (let at = from; at + 8 <= to; ) {
      const size = u32(chunk, at);
      const type = fourcc(chunk, at + 4);
      if (size < 8 || at + size > to) return false;
      if (type === "hvcC" && entry >= 0) {
        insertAt = at + size;
        return true;
      }
      const start = CHILDREN[type];
      if (start !== undefined && start <= size) {
        path.push(at);
        if (type === "hvc1") entry = at;
        if (walk(at + start, at + size)) return true;
        path.pop();
        if (entry === at) entry = -1;
      }
      at += size;
    }
    return false;
  };
  // Only the top level's moov: a fragment's boxes are left alone.
  if (!walk(0, chunk.length) || insertAt < 0 || fourcc(chunk, path[0]! + 4) !== "moov") return null;
  const box = dolbyVisionBox(dv);
  const out = new Uint8Array(chunk.length + box.length);
  out.set(chunk.subarray(0, insertAt));
  out.set(box, insertAt);
  out.set(chunk.subarray(insertAt), insertAt + box.length);
  const view = new DataView(out.buffer);
  for (const at of path) view.setUint32(at, u32(out, at) + box.length);
  out.set([..."dvh1"].map((c) => c.charCodeAt(0)), entry + 4);
  return out;
}
