"use client";

import { useEffect, useRef, useState } from "react";
import { detectCapabilities } from "@/lib/media/capabilities";

/** How the sound is shaped: as it is, night (loud quieter, quiet louder), clear dialogue (voices over the rest). */
export type SoundMode = "normal" | "night" | "dialogue";
export const SOUND_MODES: SoundMode[] = ["normal", "night", "dialogue"];
/** Volume above 100 %: the gain after the element's own volume, up to twice. */
export const MAX_BOOST = 2;
const KEY = "lumovio.player.sound";

/**
 * Whether the browser hands this video's sound to Web Audio rather than silence. A stream from another address that
 * didn't come with CORS gives Web Audio zeros (and the element its sound only through the graph — silence); so does
 * Safari's own HLS. A Media Source (the rebuild in the browser, hls.js, the WebAssembly decoder) is the page's own; a
 * stream of the page's own address (the service worker's bridge, fetched with CORS) too; another address only when it
 * was loaded with CORS. WebKit (Safari, every iPhone browser) isn't trusted with it.
 */
export function soundProcessable(video: HTMLVideoElement, nativeHls: boolean) {
  if (typeof AudioContext === "undefined" || nativeHls) return false;
  const platform = detectCapabilities().platform;
  if (platform.startsWith("safari") || platform.endsWith("/ios")) return false;
  const src = video.currentSrc;
  if (!src) return false;
  if (src.startsWith("blob:")) return true;
  try {
    if (new URL(src, location.href).origin === location.origin) return true;
  } catch {
    return false;
  }
  return video.crossOrigin !== null && video.readyState > 0;
}

/** One context for the page: every player's element is bound to it once (a binding can't be undone). */
let shared: AudioContext | null = null;
const chains = new WeakMap<HTMLVideoElement, Chain>();

/**
 * The element's sound through Web Audio: source → the mode's shaping → the boost → a limiter → the speakers.
 * - night: a compressor that brings loud parts down, its own make-up gain bringing the quiet ones up;
 * - dialogue, stereo (and mono, and anything until the channels are known): the sound mixed to two channels, split into
 *   middle and side — the middle, where voices stand, lifted in the voice band (1–4 kHz), the side softer — and a gentle
 *   compressor;
 * - dialogue, 5.1 or 7.1 (the browser hands the channels over: something sounds in channels 3–8): the centre, the
 *   dialogue's own channel, lifted in the voice band and mixed into both sides louder than a usual downmix, the
 *   surrounds and LFE quieter, then the same compressor.
 */
class Chain {
  private readonly nodes: AudioNode[] = [];
  /** What the source feeds directly (besides the probe). */
  private fed: AudioNode[] = [];
  private readonly boost: GainNode;
  private probe: { split: ChannelSplitterNode; analyser: AnalyserNode; timer: number } | null = null;
  /** Whether the track has channels beyond the front two: unknown until something sounds there (or long enough nothing). */
  private surround: boolean | null = null;
  private mode: SoundMode = "normal";
  private gain = 1;
  constructor(
    private readonly ctx: AudioContext,
    private readonly source: MediaElementAudioSourceNode,
  ) {
    this.boost = ctx.createGain();
    const limiter = new DynamicsCompressorNode(ctx, { threshold: -1, knee: 0, ratio: 20, attack: 0.001, release: 0.1 });
    this.boost.connect(limiter).connect(ctx.destination);
  }

  set(mode: SoundMode, boost: number) {
    this.mode = mode;
    this.gain = boost;
    this.build();
    if (mode === "dialogue" && this.surround === null) this.listen();
    else this.unlisten();
  }

  /** Listens to channels 3–8 for a while: once something sounds there, the dialogue's surround mix is built. */
  private listen() {
    if (this.probe) return;
    const ctx = this.ctx;
    const split = new ChannelSplitterNode(ctx, { numberOfOutputs: 8 });
    const rest = new ChannelMergerNode(ctx, { numberOfInputs: 6 });
    const analyser = new AnalyserNode(ctx, { fftSize: 2048 });
    this.source.connect(split);
    for (let ch = 2; ch < 8; ch++) split.connect(rest, ch, ch - 2);
    rest.connect(analyser);
    const data = new Float32Array(analyser.fftSize);
    let heard = 0;
    const timer = window.setInterval(() => {
      if (ctx.state !== "running") return;
      analyser.getFloatTimeDomainData(data);
      let peak = 0;
      for (const v of data) peak = Math.max(peak, Math.abs(v));
      if (peak > 1e-4) {
        this.surround = true;
        this.unlisten();
        this.build();
      } else if (++heard > 240) {
        this.surround = false;
        this.unlisten();
      }
    }, 250);
    this.probe = { split, analyser, timer };
  }

  private unlisten() {
    if (!this.probe) return;
    window.clearInterval(this.probe.timer);
    this.source.disconnect(this.probe.split);
    this.probe.split.disconnect();
    this.probe = null;
  }

  private build() {
    for (const n of this.nodes) n.disconnect();
    this.nodes.length = 0;
    for (const to of this.fed) this.source.disconnect(to);
    this.fed = [];
    const { ctx, mode } = this;
    this.boost.gain.value = this.gain;
    // As it is, at 100 %: straight to the speakers, every channel kept.
    if (mode === "normal" && this.gain <= 1) {
      this.source.connect(ctx.destination);
      this.fed.push(ctx.destination);
      return;
    }
    const keep = <T extends AudioNode>(n: T) => {
      this.nodes.push(n);
      return n;
    };
    const gain = (g: number, opts: Partial<AudioNodeOptions> = {}) => keep(new GainNode(ctx, { gain: g, ...opts }));
    const into = <T extends AudioNode>(n: T) => {
      this.source.connect(n);
      this.fed.push(n);
      return n;
    };
    if (mode === "night") {
      const comp = keep(new DynamicsCompressorNode(ctx, { threshold: -45, knee: 30, ratio: 8, attack: 0.005, release: 0.3 }));
      into(comp).connect(this.boost);
      return;
    }
    if (mode !== "dialogue") {
      into(this.boost);
      return;
    }
    const merge = keep(new ChannelMergerNode(ctx, { numberOfInputs: 2 }));
    const left = gain(1);
    const right = gain(1);
    left.connect(merge, 0, 0);
    right.connect(merge, 0, 1);
    const band = (g: number) => keep(new BiquadFilterNode(ctx, { type: "peaking", frequency: 2000, Q: 0.7, gain: g }));
    if (this.surround) {
      const split = keep(new ChannelSplitterNode(ctx, { numberOfOutputs: 8 }));
      into(split);
      const both = (n: AudioNode) => {
        n.connect(left);
        n.connect(right);
      };
      const front = (ch: number, to: AudioNode) => split.connect(gain(0.8), ch).connect(to);
      front(0, left);
      front(1, right);
      const centre = band(3);
      split.connect(centre, 2);
      both(centre.connect(gain(1)));
      both(split.connect(gain(0.3), 3));
      for (const [ch, to] of [
        [4, left],
        [6, left],
        [5, right],
        [7, right],
      ] as const)
        split.connect(gain(0.45), ch).connect(to);
    } else {
      // Two channels of anything (a mono track on both sides), then middle and side.
      const two = into(gain(1, { channelCount: 2, channelCountMode: "explicit", channelInterpretation: "speakers" }));
      const split = keep(new ChannelSplitterNode(ctx, { numberOfOutputs: 2 }));
      two.connect(split);
      const mid = gain(0.5);
      const side = gain(0.5);
      split.connect(mid, 0);
      split.connect(mid, 1);
      split.connect(side, 0);
      split.connect(gain(-1), 1).connect(side);
      const voice = mid.connect(band(4)).connect(gain(1.1));
      voice.connect(left);
      voice.connect(right);
      side.connect(gain(0.75)).connect(left);
      side.connect(gain(-0.75)).connect(right);
    }
    merge.connect(keep(new DynamicsCompressorNode(ctx, { threshold: -26, knee: 12, ratio: 2.5, attack: 0.01, release: 0.25 }))).connect(this.boost);
  }
}

interface Saved {
  mode: SoundMode;
  boost: number;
}
function load(): Saved {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Saved> | null;
    return { mode: s?.mode && SOUND_MODES.includes(s.mode) ? s.mode : "normal", boost: Math.min(MAX_BOOST, Math.max(1, Number(s?.boost) || 1)) };
  } catch {
    return { mode: "normal", boost: 1 };
  }
}

/** The player's sound settings: whether they exist for this video, the mode and the boost (remembered on the device). */
export interface SoundControl {
  available: boolean;
  mode: SoundMode;
  boost: number;
  setMode: (mode: SoundMode) => void;
  setBoost: (boost: number) => void;
}

/**
 * The sound of the player's video shaped as chosen. Nothing touches the element until it is needed (a mode or a boost
 * other than "as it is") and the context runs: a context starts only from a press (the menu's choice, the first press in
 * the player) — until then the sound goes as it is, never silent. Where the browser wouldn't hand the sound over, the
 * settings don't exist (`available` false).
 */
export function useSound(container: HTMLElement | null, nativeHls: boolean, enabled: boolean): SoundControl {
  const [saved, setSaved] = useState(load);
  const [available, setAvailable] = useState(false);
  const want = useRef(saved);
  want.current = saved;

  useEffect(() => {
    const video = container?.querySelector("video");
    if (!video || !enabled) {
      setAvailable(false);
      return;
    }
    const check = () => setAvailable(chains.has(video) || soundProcessable(video, nativeHls));
    const events = ["loadstart", "loadedmetadata", "emptied"];
    for (const e of events) video.addEventListener(e, check);
    check();
    return () => {
      for (const e of events) video.removeEventListener(e, check);
    };
  }, [container, nativeHls, enabled]);

  // Bound and shaped once there is something to do, the context running; a press starts a context that waits.
  useEffect(() => {
    const video = container?.querySelector("video");
    if (!video || !available) return;
    const apply = () => {
      const { mode, boost } = want.current;
      let chain = chains.get(video);
      if (!chain && mode === "normal" && boost <= 1) return true;
      shared ??= new AudioContext();
      const ctx = shared;
      if (ctx.state !== "running") {
        void ctx.resume().then(apply, () => {});
        return false;
      }
      if (!chain) {
        if (ctx.destination.maxChannelCount > 2) ctx.destination.channelCount = ctx.destination.maxChannelCount;
        chain = new Chain(ctx, ctx.createMediaElementSource(video));
        chains.set(video, chain);
      }
      chain.set(mode, boost);
      return true;
    };
    const onPress = () => {
      if (apply() && shared?.state === "running") stop();
    };
    const stop = () => {
      window.removeEventListener("pointerdown", onPress, true);
      window.removeEventListener("keydown", onPress, true);
    };
    if (!apply()) {
      window.addEventListener("pointerdown", onPress, true);
      window.addEventListener("keydown", onPress, true);
    }
    // A context the system stopped (another app took the sound) starts again with the next press.
    const ctx = shared;
    const onState = () => {
      if (ctx && ctx.state !== "running" && chains.has(video)) {
        window.addEventListener("pointerdown", onPress, true);
        window.addEventListener("keydown", onPress, true);
      }
    };
    ctx?.addEventListener("statechange", onState);
    return () => {
      stop();
      ctx?.removeEventListener("statechange", onState);
    };
  }, [container, available, saved]);

  const save = (next: Saved) => {
    setSaved(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable: for this viewing only */
    }
  };
  return {
    available,
    mode: saved.mode,
    boost: saved.boost,
    setMode: (mode) => save({ ...saved, mode }),
    setBoost: (boost) => save({ ...saved, boost: Math.min(MAX_BOOST, Math.max(1, boost)) }),
  };
}
