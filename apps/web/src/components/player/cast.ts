import type { PreparedPlayback } from "@/lib/media/types";

/** Containers a Cast or AirPlay receiver opens from a link; Matroska and AVI are not among them. */
const CONTAINERS = new Set(["mp4", "m4v", "mov", "webm"]);
const VIDEO = new Set(["h264", "avc", "avc1", "hevc", "h265", "hvc1", "hev1", "vp8", "vp9", "av1", "av01"]);
const AUDIO = new Set(["aac", "mp4a", "mp3", "opus", "vorbis", "flac", "ac3", "ac-3", "eac3", "e-ac-3", "ec-3"]);
const LOOPBACK = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/i;

const known = (set: Set<string>, codec: string | null | undefined) => !codec || set.has(codec.toLowerCase());

/**
 * Whether a nearby Cast or AirPlay device can play this stream itself. The browser hands the device the stream's link,
 * not the picture, so the device fetches and decodes the file on its own: the file as it is (not rebuilt in this browser,
 * not through hls.js — HLS only where the browser plays it itself, as with AirPlay), at the server's own address a TV
 * can reach too, in a container and codecs receivers open.
 */
export function castable(prepared: PreparedPlayback, nativeHls: boolean): boolean {
  if (prepared.type === "remux") return false;
  if (prepared.type === "hls") return nativeHls;
  let url: URL;
  try {
    url = new URL(prepared.url, window.location.href);
  } catch {
    return false;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  // A same-origin address is the service worker's, which signs in to a TorrServer with a password: a TV has neither.
  if (url.origin === window.location.origin) return false;
  if (LOOPBACK.test(url.hostname)) return false;
  const container = prepared.info?.container?.toLowerCase().split(",")[0]?.trim();
  if (!container || !CONTAINERS.has(container)) return false;
  return known(VIDEO, prepared.info?.videoCodec) && known(AUDIO, prepared.info?.audioCodec);
}
