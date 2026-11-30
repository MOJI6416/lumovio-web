import * as mediabunny from "mediabunny";
import { BufferTarget, EncodedPacket, EncodedVideoPacketSource, MkvOutputFormat, Mp4OutputFormat, Output } from "mediabunny";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { FRAGMENTED, mediabunnySource } from "../src/lib/media/remux";

const SPS = [0x67, 0x64, 0x00, 0x1f, 0xac, 0xd9, 0x40, 0x50, 0x05, 0xbb, 0x01, 0x10, 0x00, 0x00, 0x03, 0x00, 0x10, 0x00, 0x00, 0x03, 0x03, 0xc0, 0xf1, 0x83, 0x19, 0x60];
const PPS = [0x68, 0xeb, 0xe3, 0xcb, 0x22, 0xc0];
const lengthPrefixed = (...nals: number[][]) => new Uint8Array(nals.flatMap((n) => [0, 0, 0, n.length, ...n]));
const SECONDS = 30;
const FRAME_BYTES = 40_000;

/** 30 s of video, a key frame every second, every frame the same size: a place in time is the same share of the bytes. */
async function film() {
  const avcc = new Uint8Array([1, SPS[1]!, SPS[2]!, SPS[3]!, 0xff, 0xe1, 0, SPS.length, ...SPS, 1, 0, PPS.length, ...PPS]);
  const output = new Output({ format: new MkvOutputFormat(), target: new BufferTarget() });
  const source = new EncodedVideoPacketSource("avc");
  output.addVideoTrack(source, { frameRate: 25 });
  await output.start();
  const decoderConfig = { codec: "avc1.64001f", codedWidth: 1280, codedHeight: 720, description: avcc };
  const filler = new Array<number>(FRAME_BYTES).fill(0x11);
  for (let i = 0; i < SECONDS * 25; i++) {
    const key = i % 25 === 0;
    const data = key ? lengthPrefixed(SPS, PPS, [0x65, 0x88, ...filler]) : lengthPrefixed([0x41, 0x9a, ...filler]);
    await source.add(new EncodedPacket(data, key ? "key" : "delta", i / 25, 1 / 25), i === 0 ? { decoderConfig } : undefined);
  }
  await output.finalize();
  return new Uint8Array(output.target.buffer!);
}

/**
 * The file served by ranges as a slow server does it (a torrent fetching pieces): 64 KB every few milliseconds, until the
 * reader stops or aborts. `sent(from, to)`: bytes sent from that share of the file since `since` (performance.now()).
 */
function slowServer(bytes: Uint8Array) {
  const sends: { at: number; start: number; length: number }[] = [];
  const watchers: ((start: number) => void)[] = [];
  const fetchFn = async (_url: RequestInfo | URL, init?: RequestInit) => {
    const from = Number(/bytes=(\d+)-/.exec(new Headers(init?.headers).get("range") ?? "bytes=0-")?.[1] ?? 0);
    const signal = init?.signal;
    let at = from;
    const body = new ReadableStream<Uint8Array>({
      async pull(c) {
        await new Promise((r) => setTimeout(r, 3));
        if (signal?.aborted) return c.error(signal.reason);
        if (at >= bytes.length) return c.close();
        const chunk = bytes.slice(at, at + 65_536);
        sends.push({ at: performance.now(), start: at, length: chunk.length });
        for (const w of watchers) w(at);
        at += chunk.length;
        c.enqueue(chunk);
      },
    });
    return new Response(body, { status: 206, headers: { "content-range": `bytes ${from}-${bytes.length - 1}/${bytes.length}`, "content-length": String(bytes.length - from) } });
  };
  const share = (x: number) => Math.round(x * bytes.length);
  return {
    fetchFn,
    /** Resolves when the server first sends bytes from that share of the file. */
    reached: (from: number, to: number) => new Promise<number>((resolve) => watchers.push((start) => start >= share(from) && start < share(to) && resolve(performance.now()))),
    sent: (from: number, to: number, since: number) => sends.filter((s) => s.at > since && s.start >= share(from) && s.start < share(to)).reduce((n, s) => n + s.length, 0),
  };
}

describe("runs of the rebuild that replace each other", () => {
  let bytes: Uint8Array;
  const realFetch = globalThis.fetch;
  beforeAll(async () => {
    bytes = await film();
    vi.stubGlobal("location", { href: "http://files.test/" });
  });
  afterAll(() => {
    globalThis.fetch = realFetch;
    vi.unstubAllGlobals();
  });

  it("a run started while the one before still reads its place stops that reading", async () => {
    const server = slowServer(bytes);
    globalThis.fetch = server.fetchFn as typeof fetch;
    const source = await mediabunnySource(mediabunny, { url: "http://files.test/film.mkv", audioPosition: 0, startAt: 0, durationSec: null, onError: () => undefined, signal: new AbortController().signal });
    const newOutput = () => new Output({ format: new Mp4OutputFormat(FRAGMENTED), target: new BufferTarget() });
    let current = 0;
    const runOf = (n: number, from: number) => source.run({ from, audioPosition: 0, isCurrent: () => current === n, newOutput });
    try {
      // The first run, from the start: its conversion ready, as playback starts.
      current = 1;
      const first = await runOf(1, 0);
      expect(first).not.toBeNull();
      // A seek to 8 s (the engine stops the run it replaces first); while that run still reads its place, a seek to 22 s.
      current = 2;
      await first!.cancel();
      // A replaced run ends with nothing: no conversion, or the error of its reads cut off (the engine ignores both).
      const second = runOf(2, 8).then(
        (j) => j,
        () => null,
      );
      const replacedAt = await server.reached(0.24, 0.36);
      current = 3;
      const third = await runOf(3, 22);
      expect(await second).toBeNull();
      expect(third).not.toBeNull();
      // What was sent for 8 s after the seek to 22 s: the 64 KB chunks already on their way at most, not the place's rest.
      expect(server.sent(0.24, 0.4, replacedAt + 20)).toBeLessThanOrEqual(2 * 65_536);
      // The last run reads its own place.
      expect(server.sent(0.7, 0.8, replacedAt)).toBeGreaterThan(0);
    } finally {
      source.dispose();
    }
  }, 30_000);
});
