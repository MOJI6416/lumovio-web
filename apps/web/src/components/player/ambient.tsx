"use client";

import { useContainer } from "@videojs/react";
import { useEffect, useRef, useState } from "react";

/** The stage drawn this small along its long side (the bars only need colours), every quarter of a second. */
const LONG_SIDE = 32;
const EVERY_MS = 250;
/** The part of the frame beside a bar that is stretched over it: its outer tenth. */
const EDGE = 0.1;
/** 5 % past every edge of the stage: the blur has colour to spread at the screen's edges. */
const OVERSCAN = "-inset-[5%] size-[110%]"; // ui-lint-ignore arbitrary-space: an overscan in percent of the stage, not a spacing step

/**
 * Ambient light, as YouTube's: the bars around the frame (a 2.39:1 film on a 16:9 screen, a 4:3 one, a 21:9 window) take
 * its colours — each bar the frame's own edge beside it, stretched over the bar (top over the top bar, left over the left
 * one, in any shape of screen, a phone held upright too) — blurred
 * and dim, each new look laid softly over the last (at once with reduced motion). The pause's dimming lies over it.
 * Only drawn, never read: a video from another address taints the canvas, which may then be drawn on but not read.
 * Nothing is drawn while it is off, there are no bars (the frame fills the screen), the page is hidden or the video stands.
 * Under the video, whose own black is then transparent.
 */
export function AmbientLight({ on }: { on: boolean }) {
  const container = useContainer();
  const ref = useRef<HTMLCanvasElement>(null);
  const [lit, setLit] = useState(false);
  useEffect(() => {
    const canvas = ref.current;
    const video = container?.querySelector("video");
    const ctx = canvas?.getContext("2d", { alpha: false });
    if (!on || !video || !canvas || !ctx) {
      setLit(false);
      return;
    }
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let drawn = false;
    const draw = () => {
      if (document.hidden || video.readyState < 2 || !video.videoWidth || !video.clientHeight) return;
      const fit = getComputedStyle(video).objectFit;
      const bars = fit !== "cover" && Math.abs(video.videoWidth / video.videoHeight - video.clientWidth / video.clientHeight) > 0.02;
      setLit(bars);
      if (!bars) {
        drawn = false;
        return;
      }
      // The canvas in the stage's shape; the frame where it stands on the stage, its edges stretched over the bars.
      const [sw, sh] = [video.clientWidth, video.clientHeight];
      const cw = sw >= sh ? LONG_SIDE : Math.max(8, Math.round((LONG_SIDE * sw) / sh));
      const ch = sw >= sh ? Math.max(8, Math.round((LONG_SIDE * sh) / sw)) : LONG_SIDE;
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
        drawn = false;
      }
      const [vw, vh] = [video.videoWidth, video.videoHeight];
      const scale = Math.min(cw / vw, ch / vh);
      const [w, h] = [vw * scale, vh * scale];
      const [x, y] = [(cw - w) / 2, (ch - h) / 2];
      ctx.globalAlpha = drawn && !still.matches ? 0.35 : 1;
      ctx.drawImage(video, x, y, w, h);
      if (y > 0.5) {
        ctx.drawImage(video, 0, 0, vw, vh * EDGE, x, 0, w, y + 1);
        ctx.drawImage(video, 0, vh * (1 - EDGE), vw, vh * EDGE, x, y + h - 1, w, ch - y - h + 1);
      }
      if (x > 0.5) {
        ctx.drawImage(video, 0, 0, vw * EDGE, vh, 0, y, x + 1, h);
        ctx.drawImage(video, vw * (1 - EDGE), 0, vw * EDGE, vh, x + w - 1, y, cw - x - w + 1, h);
      }
      drawn = true;
    };
    const id = window.setInterval(() => {
      if (!video.paused) draw();
    }, EVERY_MS);
    // A paused video still gets its frame after a seek, and the first one.
    const events = ["loadeddata", "seeked", "resize"];
    for (const e of events) video.addEventListener(e, draw);
    window.addEventListener("resize", draw);
    draw();
    return () => {
      window.clearInterval(id);
      for (const e of events) video.removeEventListener(e, draw);
      window.removeEventListener("resize", draw);
    };
  }, [container, on]);
  return (
    // Clipped to the stage: a canvas larger than it would make the player scrollable (a menu's focus moved it sideways).
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <canvas
        ref={ref}
        width={LONG_SIDE}
        height={18}
        // A little larger than the stage, strongest beside the frame and fading out towards the screen's edges: light that
        // spills from the picture.
        className={`absolute ${OVERSCAN} blur-2xl transition-opacity duration-slower ease-slow [mask-image:radial-gradient(ellipse_at_center,black_40%,transparent_80%)] ${lit && on ? "opacity-40" : "opacity-0"}`}
      />
    </div>
  );
}
