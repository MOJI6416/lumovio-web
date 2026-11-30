import { describe, expect, it } from "vitest";
import { dolbyVision5, dolbyVisionBox, dolbyVisionLevel, dolbyVisionMime, withDolbyVision } from "../src/lib/media/codecs/dolby-vision";

const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
const be32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const box = (type: string, ...body: number[][]) => {
  const inner = body.flat();
  return [...be32(8 + inner.length), ...ascii(type), ...inner];
};
const u32 = (b: Uint8Array, at: number) => new DataView(b.buffer, b.byteOffset).getUint32(at);
const fourcc = (b: Uint8Array, at: number) => String.fromCharCode(...b.subarray(at, at + 4));

// A visual sample entry: 78 bytes of fields, then its boxes.
const entry = (type: string, ...children: number[][]) => box(type, new Array(78).fill(0), ...children);
const stsd = (...entries: number[][]) => box("stsd", [0, 0, 0, 0], be32(entries.length), ...entries);
const trak = (sampleEntry: number[]) => box("trak", box("tkhd", new Array(84).fill(0)), box("mdia", box("mdhd", new Array(24).fill(0)), box("minf", box("stbl", stsd(sampleEntry), box("stts", new Array(8).fill(0))))));
const HVCC = box("hvcC", [1, 0x22, 0, 0, 0, 0x90, 0, 0, 0, 0, 0, 0x99, 0xf0, 0, 0xfc, 0xfd, 0xf8, 0xf8, 0, 0, 0x0f, 0]);
/** What Mediabunny writes first in a run: ftyp, moov (sound, then HEVC video), then the first fragment. */
const init = () =>
  new Uint8Array([
    ...box("ftyp", ascii("iso5"), be32(512), ascii("iso5iso6mp41")),
    ...box("moov", box("mvhd", new Array(100).fill(0)), trak(entry("mp4a", box("esds", [0, 0, 0, 0]))), trak(entry("hvc1", HVCC, box("pasp", be32(1), be32(1)), box("btrt", be32(0), be32(1), be32(1)))), box("mvex", box("trex", new Array(24).fill(0)))),
    ...box("moof", box("mfhd", [0, 0, 0, 0, 0, 0, 0, 1])),
    ...box("mdat", [1, 2, 3, 4]),
  ]);

/** The boxes of `b` from `from` to `to`, each with its children where `open` says they begin, as [type, size]. */
function tree(b: Uint8Array, from = 0, to = b.length): unknown[] {
  const open: Record<string, number> = { moov: 8, trak: 8, mdia: 8, minf: 8, stbl: 8, mvex: 8, moof: 8, stsd: 16, hvc1: 86, dvh1: 86, mp4a: 86 };
  const out: unknown[] = [];
  for (let at = from; at < to; ) {
    const size = u32(b, at);
    const type = fourcc(b, at + 4);
    out.push(open[type] ? [type, size, tree(b, at + open[type]!, at + size)] : [type, size]);
    at += size;
  }
  return out;
}

describe("Dolby Vision 5 in the rebuilt MP4", () => {
  it("names the entry dvh1, puts the record right after hvcC and makes every box around it longer", () => {
    const before = init();
    const after = withDolbyVision(before, { profile: 5, level: 6 })!;
    expect(after.length).toBe(before.length + 32);
    const t = JSON.stringify(tree(after));
    expect(t).toContain('["dvh1",');
    expect(t).not.toContain("hvc1");
    // Sizes add up all the way: the walk would fail on a box that ends past its parent.
    expect(tree(after).map((x) => (x as [string])[0])).toEqual(["ftyp", "moov", "moof", "mdat"]);
    const boxAt = (type: string) => after.findIndex((_, i) => fourcc(after, i) === type) - 4;
    expect(boxAt("dvcC")).toBe(boxAt("hvcC") + HVCC.length);
    // The fragment after the moov is untouched.
    expect(after.subarray(after.length - 12)).toEqual(before.subarray(before.length - 12));
  });

  it("writes profile 5, its level, a base layer and RPU, no enhancement layer, version 1.0", () => {
    const b = dolbyVisionBox({ profile: 5, level: 6 });
    expect(b.length).toBe(32);
    expect(fourcc(b, 4)).toBe("dvcC");
    expect([b[8], b[9]]).toEqual([1, 0]);
    const bits = (b[10]! << 8) | b[11]!;
    expect({ profile: bits >> 9, level: (bits >> 3) & 63, rpu: (bits >> 2) & 1, el: (bits >> 1) & 1, bl: bits & 1 }).toEqual({ profile: 5, level: 6, rpu: 1, el: 0, bl: 1 });
    expect(b[12]! >> 4).toBe(0);
    expect(fourcc(dolbyVisionBox({ profile: 8, level: 6 }), 4)).toBe("dvvC");
  });

  it("leaves a write without a whole moov or without HEVC as it is", () => {
    const b = init();
    const moofOnly = b.subarray(b.findIndex((_, i) => fourcc(b, i + 4) === "moof"));
    expect(withDolbyVision(moofOnly, { profile: 5, level: 6 })).toBeNull();
    expect(withDolbyVision(b.subarray(0, 200), { profile: 5, level: 6 })).toBeNull();
    const avc = new Uint8Array(box("moov", trak(entry("avc1", box("avcC", [1, 2, 3])))));
    expect(withDolbyVision(avc, { profile: 5, level: 6 })).toBeNull();
  });

  it("types the output dvh1 with profile and level", () => {
    expect(dolbyVisionMime('video/mp4; codecs="hev1.2.4.L153.B0, ec-3"', { profile: 5, level: 6 })).toBe('video/mp4; codecs="dvh1.05.06, ec-3"');
    expect(dolbyVisionMime('video/mp4; codecs="hvc1.2.4.L150.90,mp4a.40.2"', { profile: 5, level: 9 })).toBe('video/mp4; codecs="dvh1.05.09,mp4a.40.2"');
    expect(dolbyVisionMime('video/mp4; codecs="avc1.640028"', { profile: 5, level: 6 })).toBeNull();
  });

  it("reads profile 5 from a probe, working the level out when a kept probe has none", () => {
    const side = (x: object) => [{ side_data_type: "DOVI configuration record", ...x }];
    expect(dolbyVision5({ width: 3840, height: 2160, side_data_list: side({ dv_profile: 5, dv_level: 6 }) })).toEqual({ profile: 5, level: 6 });
    expect(dolbyVision5({ width: 3840, height: 2160, r_frame_rate: "24000/1001", side_data_list: side({ dv_profile: 5 }) })).toEqual({ profile: 5, level: 6 });
    expect(dolbyVision5({ width: 3840, height: 2160, side_data_list: side({ dv_profile: 5 }) })).toEqual({ profile: 5, level: 7 });
    expect(dolbyVision5({ width: 3840, height: 2160, side_data_list: side({ dv_profile: 8 }) })).toBeNull();
    expect(dolbyVision5({ width: 1920, height: 1080 })).toBeNull();
    expect(dolbyVisionLevel(1920, 1080, 24)).toBe(3);
    expect(dolbyVisionLevel(3840, 2160, 60)).toBe(9);
  });
});
