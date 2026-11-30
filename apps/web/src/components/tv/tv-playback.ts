"use client";

import type { TvDevice, TvPlayback } from "@lumovio/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { TVS_KEY, useTvs } from "./cast";

/**
 * What a TV plays, live: the TV says it over the event stream (`/api/events?tv=`), the list of TVs gives the first word
 * and the one after a gap. Between its words a playing viewing's time runs on here.
 */
export function useTvPlayback(tv: TvDevice): TvPlayback | null {
  const tvs = useTvs();
  const listed = tvs.data?.devices.find((d) => d.id === tv.id)?.playback ?? tv.playback;
  const [live, setLive] = useState<{ playback: TvPlayback | null; at: number } | null>(null);
  const qc = useQueryClient();
  useEffect(() => {
    let es: EventSource | null = null;
    let retry = 1000;
    let timer: number | undefined;
    let stopped = false;
    const connect = () => {
      if (stopped) return;
      es = new EventSource(`/api/events?tv=${encodeURIComponent(tv.id)}`);
      es.onopen = () => {
        // Back after a gap: the list says how it is now.
        if (retry > 1000) void qc.invalidateQueries({ queryKey: TVS_KEY });
        retry = 1000;
      };
      es.onmessage = (m) => {
        try {
          const e = JSON.parse(m.data) as { type: string; tv?: string; playback?: TvPlayback | null };
          if (e.type === "tv-state" && e.tv === tv.id) setLive({ playback: e.playback ?? null, at: Date.now() });
        } catch {
          // Not this stream's news.
        }
      };
      es.onerror = () => {
        es?.close();
        es = null;
        timer = window.setTimeout(connect, retry);
        retry = Math.min(30_000, retry * 2);
      };
    };
    connect();
    return () => {
      stopped = true;
      es?.close();
      window.clearTimeout(timer);
    };
  }, [tv.id, qc]);
  // The newer of the two: the stream's word, or the list fetched after it (after a gap).
  return live && live.at > tvs.dataUpdatedAt ? live.playback : listed;
}

/**
 * Where a viewing is now: a playing one's time runs on between the TV's words (a minute at most: the TV says it every
 * 30 s). `live` — playing or paused, so its time and its controls mean something.
 */
export function usePlaybackClock(p: TvPlayback | null) {
  const [now, setNow] = useState(() => Date.now());
  const playing = p?.state === "playing";
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [playing]);
  const run = p && playing ? Math.min(60, Math.max(0, (now - p.at) / 1000)) : 0;
  const pos = p ? Math.min(p.durationSec ?? Number.POSITIVE_INFINITY, p.positionSec + run) : 0;
  return { pos, dur: p?.durationSec ?? null, live: playing || p?.state === "paused" };
}
