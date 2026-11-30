"use client";

import { useContainer } from "@videojs/react";
import { useEffect, useRef, useState } from "react";

/**
 * The stage drawn this large along its long side, every quarter of a second: the bars need only colours, but a canvas much
 * smaller is kept by the browser in the processor's memory, and drawing a video into it reads the whole frame back from
 * the graphics chip each time (tens of milliseconds on a TV, its playback stalling); this one stays on the chip.
 */
const LONG_SIDE = 256;
const EVERY_MS = 250;
/** The part of the frame beside a bar that is stretched over it: its outer tenth. */
const EDGE = 0.1;
/**
 * Whether the canvas blurs what it draws itself (a blur on its few pixels is far cheaper than a CSS blur over the whole
 * screen, which a TV's chip can't afford); tried on a canvas of its own, which may be read.
 */
function canvasBlurs() {
  const c = document.createElement("canvas");
  c.width = c.height = 8;
  const x = c.getContext("2d");
  if (!x || !("filter" in x)) return false;
  x.filter = "blur(2px)";
  x.fillRect(3, 3, 2, 2);
  return (x.getImageData(0, 0, 1, 1).data[3] ?? 0) > 0;
}
/** The canvas' own blur, in its pixels: about as soft as a 40 px blur of the stage. */
const BLUR = Math.round(LONG_SIDE / 40);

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
  const [blurs] = useState(() => typeof document !== "undefined" && canvasBlurs());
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
      const cw = sw >= sh ? LONG_SIDE : Math.max(64, Math.round((LONG_SIDE * sw) / sh));
      const ch = sw >= sh ? Math.max(64, Math.round((LONG_SIDE * sh) / sw)) : LONG_SIDE;
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
        drawn = false;
      }
      // A resized canvas forgets its state.
      if (blurs) ctx.filter = `blur(${BLUR}px)`;
      const [vw, vh] = [video.videoWidth, video.videoHeight];
      const scale = Math.min(cw / vw, ch / vh);
      const [w, h] = [vw * scale, vh * scale];
      const [x, y] = [(cw - w) / 2, (ch - h) / 2];
      // A picture drawn in place of the video's own (Dolby Vision 5 with its colours corrected) is the one shown.
      const picture = container?.querySelector<HTMLCanvasElement>("canvas[data-picture]");
      const src = picture ?? video;
      const [pw, ph] = picture ? [picture.width, picture.height] : [vw, vh];
      ctx.globalAlpha = drawn && !still.matches ? 0.35 : 1;
      ctx.drawImage(src, x, y, w, h);
      if (y > 0.5) {
        ctx.drawImage(src, 0, 0, pw, ph * EDGE, x, 0, w, y + 1);
        ctx.drawImage(src, 0, ph * (1 - EDGE), pw, ph * EDGE, x, y + h - 1, w, ch - y - h + 1);
      }
      if (x > 0.5) {
        ctx.drawImage(src, 0, 0, pw * EDGE, ph, 0, y, x + 1, h);
        ctx.drawImage(src, pw * (1 - EDGE), 0, pw * EDGE, ph, x + w - 1, y, cw - x - w + 1, h);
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
  }, [container, on, blurs]);
  return (
    // Clipped to the stage: a canvas larger than it would make the player scrollable (a menu's focus moved it sideways).
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <canvas
        ref={ref}
        width={LONG_SIDE}
        height={144}
        // A little larger than the stage, strongest beside the frame and fading out towards the screen's edges: light that
        // spills from the picture.
        className={`absolute ${OVERSCAN} ${blurs ? "" : "blur-2xl"} transition-opacity duration-slower ease-slow [mask-image:radial-gradient(ellipse_at_center,black_40%,transparent_80%)] ${lit && on ? "opacity-40" : "opacity-0"}`}
      />
    </div>
  );
}
