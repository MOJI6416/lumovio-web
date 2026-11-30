import { beforeAll, describe, expect, it } from "vitest";
import { castable } from "@/components/player/cast";
import type { PreparedPlayback } from "@/lib/media/types";

beforeAll(() => {
  (globalThis as { window?: unknown }).window = { location: new URL("https://lumovio.app/uk/watch/abc") };
});

const file = (over: Partial<PreparedPlayback> & { container?: string; video?: string; audio?: string }): PreparedPlayback =>
  ({
    url: "http://192.168.1.10:8090/stream/film.mp4?link=hash&index=1&play",
    type: "progressive",
    info: { container: over.container ?? "mov", videoCodec: over.video ?? "h264", audioCodec: over.audio ?? "aac" },
    ...over,
  }) as PreparedPlayback;

describe("castable", () => {
  it("lets a receiver play an MP4 at the server's own address", () => {
    expect(castable(file({}), false)).toBe(true);
    expect(castable(file({ container: "mp4", video: "hevc", audio: "eac3" }), false)).toBe(true);
    expect(castable(file({ container: "webm", video: "vp9", audio: "opus" }), false)).toBe(true);
  });

  it("hides it for containers and codecs receivers don't open", () => {
    expect(castable(file({ container: "matroska" }), false)).toBe(false);
    expect(castable(file({ container: "mkv" }), false)).toBe(false);
    expect(castable(file({ container: "avi" }), false)).toBe(false);
    expect(castable(file({ audio: "dts" }), false)).toBe(false);
    expect(castable(file({ info: {} }), false)).toBe(false);
  });

  it("hides it where the browser plays what a TV can't fetch", () => {
    expect(castable(file({ type: "remux" }), false)).toBe(false);
    expect(castable(file({ url: "/__ts/conn/stream/film.mp4?link=hash" }), false)).toBe(false);
    expect(castable(file({ url: "http://127.0.0.1:8090/stream/film.mp4" }), false)).toBe(false);
    expect(castable(file({ url: "http://localhost:8090/stream/film.mp4" }), false)).toBe(false);
  });

  it("casts HLS only where the browser plays it itself", () => {
    expect(castable(file({ type: "hls", url: "https://jf.example/master.m3u8" }), true)).toBe(true);
    expect(castable(file({ type: "hls", url: "https://jf.example/master.m3u8" }), false)).toBe(false);
  });
});
