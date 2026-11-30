import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The player's sound settings exist only where the browser hands the video's sound to Web Audio rather than silence.
const caps = vi.hoisted(() => ({ platform: "chromium/windows" }));
vi.mock("../src/lib/media/capabilities", () => ({ detectCapabilities: () => caps }));
const { soundProcessable } = await import("../src/components/player/sound");

const video = (currentSrc: string, crossOrigin: string | null = null, readyState = 4) => ({ currentSrc, crossOrigin, readyState }) as unknown as HTMLVideoElement;

describe("the Sound row's condition", () => {
  beforeEach(() => {
    vi.stubGlobal("AudioContext", class {});
    vi.stubGlobal("location", { href: "https://lumovio.app/ru/watch/x", origin: "https://lumovio.app" });
    caps.platform = "chromium/windows";
  });
  afterEach(() => vi.unstubAllGlobals());

  it("takes a Media Source (the rebuild, hls.js, the WebAssembly decoder) and the page's own address", () => {
    expect(soundProcessable(video("blob:https://lumovio.app/1"), false)).toBe(true);
    expect(soundProcessable(video("https://lumovio.app/__ts/c/stream/x"), false)).toBe(true);
  });

  it("takes another address only when it was loaded with CORS", () => {
    expect(soundProcessable(video("http://torr.local:8090/stream/x", "anonymous"), false)).toBe(true);
    expect(soundProcessable(video("http://jellyfin.local/Videos/x/stream"), false)).toBe(false);
    expect(soundProcessable(video("http://torr.local:8090/stream/x", "anonymous", 0), false)).toBe(false);
  });

  it("leaves out Safari's own HLS, WebKit, a browser without Web Audio and an element with nothing yet", () => {
    expect(soundProcessable(video("blob:https://lumovio.app/1"), true)).toBe(false);
    caps.platform = "safari/ios";
    expect(soundProcessable(video("blob:https://lumovio.app/1"), false)).toBe(false);
    caps.platform = "other/ios";
    expect(soundProcessable(video("blob:https://lumovio.app/1"), false)).toBe(false);
    caps.platform = "chromium/android";
    expect(soundProcessable(video(""), false)).toBe(false);
    vi.stubGlobal("AudioContext", undefined);
    expect(soundProcessable(video("blob:https://lumovio.app/1"), false)).toBe(false);
  });
});
