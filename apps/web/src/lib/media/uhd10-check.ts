import { rememberUhd10, uhd10DecodesNow } from "./capabilities";

/*
 * Does 4K HEVC Main 10 decode here? Asked when such a file is prepared and the answer isn't known yet
 * (`uhd10DecodesNow`): a three-frame clip (6 KB) goes into Media Source in a muted, invisible element on the page. Loaded
 * only then.
 */

const CLIP = "/player-check/hevc10-2160.mp4";
const TYPE = 'video/mp4; codecs="hvc1.2.4.L150.90"';
const WAIT_MS = 4000;

let pending: Promise<boolean | null> | null = null;

/**
 * true once the clip plays, false when the element fails to decode it (kept); null when it can't tell: no standard
 * Media Source, the type refused, no answer in 4 s, or another video playing (a TV may have one decoder).
 */
export function checkUhd10(): Promise<boolean | null> {
  const known = uhd10DecodesNow();
  if (known !== null) return Promise.resolve(known);
  if (typeof MediaSource === "undefined" || !MediaSource.isTypeSupported(TYPE)) return Promise.resolve(null);
  if ([...document.querySelectorAll("video")].some((v) => !v.paused)) return Promise.resolve(null);
  pending ??= decodeClip().finally(() => {
    pending = null;
  });
  return pending;
}

async function decodeClip(): Promise<boolean | null> {
  // No clip (offline, a failed request): no answer.
  const data: Promise<ArrayBuffer | null> = fetch(CLIP).then(
    (r) => (r.ok ? r.arrayBuffer() : null),
    () => null,
  );
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.setAttribute("aria-hidden", "true");
  Object.assign(video.style, { position: "fixed", left: "0", top: "0", width: "2px", height: "2px", opacity: "0", pointerEvents: "none" });
  const ms = new MediaSource();
  const url = URL.createObjectURL(ms);
  try {
    const answer = await new Promise<boolean | null>((resolve) => {
      const timer = setTimeout(() => resolve(null), WAIT_MS);
      const done = (a: boolean | null) => {
        clearTimeout(timer);
        resolve(a);
      };
      video.addEventListener("error", () => done(video.error?.code === MediaError.MEDIA_ERR_DECODE ? false : null), { once: true });
      // Frames shown: the clock moves past the first one.
      video.addEventListener("timeupdate", () => video.currentTime > 0.02 && done(true));
      video.addEventListener("ended", () => done(true), { once: true });
      ms.addEventListener(
        "sourceopen",
        async () => {
          try {
            const bytes = await data;
            if (!bytes) return done(null);
            const sb = ms.addSourceBuffer(TYPE);
            sb.appendBuffer(bytes);
            await new Promise((r) => sb.addEventListener("updateend", r, { once: true }));
            ms.endOfStream();
            await video.play();
          } catch {
            // A refused play or append: the error event or the timer answers.
          }
        },
        { once: true },
      );
      video.src = url;
      document.body.appendChild(video);
    });
    if (answer !== null) rememberUhd10(answer);
    return answer;
  } catch {
    return null;
  } finally {
    video.pause();
    video.removeAttribute("src");
    video.load();
    video.remove();
    URL.revokeObjectURL(url);
  }
}
