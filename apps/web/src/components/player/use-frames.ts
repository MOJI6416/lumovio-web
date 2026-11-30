"use client";

import { type RefObject, useEffect, useState } from "react";
import { FRAME_STEP, timelineFrames } from "@/lib/media/frames";
import type { PreparedPlayback, TrickplayInfo } from "@/lib/media/types";

/**
 * The timeline's frames for a torrent's file, which comes with none of its own: one frame a sheet, taken and kept by this
 * device (`lib/media/frames`). Null until there is a first one.
 */
export function useTimelineFrames(ref: RefObject<HTMLVideoElement | null>, prepared: PreparedPlayback): TrickplayInfo | null {
  const hash = prepared.trickplay ? undefined : prepared.torrentFile?.hash;
  const file = prepared.torrentFile?.file;
  const [tp, setTp] = useState<TrickplayInfo | null>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video || !hash || file === undefined) return;
    const frames = timelineFrames(video, { hash, file }, (width, height) =>
      setTp({ tileUrl: (n) => frames.url(n), width, height, cols: 1, rows: 1, count: Number.MAX_SAFE_INTEGER, intervalMs: FRAME_STEP * 1000 }),
    );
    return () => {
      frames.stop();
      setTp(null);
    };
  }, [ref, hash, file]);
  return tp;
}
