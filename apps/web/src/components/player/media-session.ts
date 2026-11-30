"use client";

import { useEffect, useRef } from "react";

/** What the system's media controls show: the title, the episode's line (or the year) and the poster. */
export interface SessionInfo {
  title: string;
  line: string | null;
  artwork: string | null;
}

/** What they can do: the player's own play, pause and seeks, and the next episode when there is one. */
export interface SessionActions {
  play: () => void;
  pause: () => void;
  seekTo: (seconds: number) => void;
  next: (() => void) | null;
}

const ACTIONS = ["play", "pause", "seekbackward", "seekforward", "seekto", "nexttrack"] as const;

function handle(action: (typeof ACTIONS)[number], fn: MediaSessionActionHandler | null) {
  try {
    navigator.mediaSession.setActionHandler(action, fn);
  } catch {
    /* an action this browser doesn't know */
  }
}

/**
 * The system's own media controls — Android's notification, an iPhone's lock screen and Control Center, a computer's
 * media keys and its browser's media hub: what plays, with its poster, and play / pause, ±10 s, a seek along the
 * timeline and the next episode from there, each done the player's own way. The position, length and speed there go
 * along with the player.
 */
export function useMediaSession(container: HTMLElement | null, on: boolean, info: SessionInfo, actions: SessionActions) {
  const latest = useRef(actions);
  latest.current = actions;
  const hasNext = Boolean(actions.next);
  const supported = typeof navigator !== "undefined" && "mediaSession" in navigator;

  useEffect(() => {
    if (!supported || !on) return;
    const artwork = info.artwork ? [{ src: info.artwork }] : [];
    navigator.mediaSession.metadata = new MediaMetadata({ title: info.title, artist: info.line ?? "", artwork });
  }, [supported, on, info.title, info.line, info.artwork]);

  useEffect(() => {
    const video = container?.querySelector("video");
    if (!supported || !on || !video) return;
    const step = (sign: number) => (d: MediaSessionActionDetails) => latest.current.seekTo(Math.max(0, video.currentTime + sign * (d.seekOffset || 10)));
    handle("play", () => latest.current.play());
    handle("pause", () => latest.current.pause());
    handle("seekbackward", step(-1));
    handle("seekforward", step(1));
    handle("seekto", (d) => {
      if (d.seekTime === undefined) return;
      // A finger moving along the notification's timeline: the nearest key frame while it moves, the frame itself at the end.
      if (d.fastSeek && typeof video.fastSeek === "function") video.fastSeek(d.seekTime);
      else latest.current.seekTo(d.seekTime);
    });
    handle("nexttrack", hasNext ? () => latest.current.next?.() : null);
    // The browser runs the position on by itself from the last one told; it is told again whenever that changes.
    let toldAt = 0;
    const tell = () => {
      navigator.mediaSession.playbackState = video.paused ? "paused" : "playing";
      const duration = video.duration;
      if (!Number.isFinite(duration) || duration <= 0 || typeof navigator.mediaSession.setPositionState !== "function") return;
      toldAt = Date.now();
      try {
        navigator.mediaSession.setPositionState({ duration, position: Math.min(duration, Math.max(0, video.currentTime)), playbackRate: video.playbackRate || 1 });
      } catch {
        /* a state the browser refuses (a stream of no length yet) */
      }
    };
    // A stall drifts the browser's own count: every few seconds of playback it hears the true position again.
    const drift = () => {
      if (Date.now() - toldAt > 5000) tell();
    };
    const events = ["loadedmetadata", "durationchange", "play", "pause", "ratechange", "seeked", "ended"];
    for (const e of events) video.addEventListener(e, tell);
    video.addEventListener("timeupdate", drift);
    tell();
    return () => {
      for (const e of events) video.removeEventListener(e, tell);
      video.removeEventListener("timeupdate", drift);
      for (const a of ACTIONS) handle(a, null);
    };
  }, [supported, on, container, hasNext]);

  // Gone with the player: the system no longer shows it.
  useEffect(() => {
    if (!supported || !on) return;
    return () => {
      navigator.mediaSession.metadata = null;
      navigator.mediaSession.playbackState = "none";
    };
  }, [supported, on]);
}
