/*
 * Dolby Vision profile 5 where the browser has no Dolby Vision decoder: it decodes the picture as plain HEVC, and the
 * numbers it then shows as YCbCr are Dolby's IPT colours — a green and purple picture. Here every frame of the <video>
 * goes through WebGL into a canvas under it: the browser's RGB back to its Y'CbCr (BT.709), read as IPT-PQ-c2 with
 * Dolby's fixed matrices (no per-scene metadata: close to the real thing on releases, not exact), PQ to light,
 * LMS → BT.2020 → BT.709 and a soft curve down to SDR. The video's own picture is moved out of its box
 * (`object-position`), where it is cut off: the element stays where it was, with its subtitles, its touch gestures and
 * its fit (whole, or filling the screen). Loaded only for such a file.
 */

const VERTEX = `#version 300 es
in vec2 p;
out vec2 uv;
void main() {
  uv = vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D frame;
out vec4 color;
const mat3 IPT_TO_LMS = mat3(1.0, 1.0, 1.0, 0.09765625, -0.11376953, 0.0324707, 0.20507812, 0.13305664, -0.67688599);
const mat3 LMS_TO_BT2020 = mat3(3.06441879, -0.65612108, 0.01736321, -2.16597676, 1.78554118, -0.04725154, 0.10155818, -0.12943749, 1.03004253);
const mat3 BT2020_TO_BT709 = mat3(1.6605, -0.1246, -0.0182, -0.5876, 1.1329, -0.1006, -0.0728, -0.0083, 1.1187);
// SMPTE ST 2084 (PQ) to light, in nits.
vec3 pq(vec3 e) {
  vec3 p = pow(max(e, 0.0), vec3(1.0 / 78.84375));
  return pow(max(p - 0.8359375, 0.0) / (18.8515625 - 18.6875 * p), vec3(1.0 / 0.1593017578125)) * 10000.0;
}
vec3 srgb(vec3 x) {
  x = clamp(x, 0.0, 1.0);
  return mix(12.92 * x, 1.055 * pow(x, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, x));
}
void main() {
  vec3 c = texture(frame, uv).rgb;
  float y = dot(c, vec3(0.2126, 0.7152, 0.0722));
  vec3 ipt = vec3(y, (c.b - y) / 1.8556, (c.r - y) / 1.5748);
  vec3 light = BT2020_TO_BT709 * (LMS_TO_BT2020 * pq(IPT_TO_LMS * ipt));
  // 203 nits as SDR white; highlights up to 1000 nits rolled off (extended Reinhard).
  vec3 n = max(light, 0.0) / 203.0;
  float peak = 1000.0 / 203.0;
  color = vec4(srgb(n * (1.0 + n / (peak * peak)) / (1.0 + n)), 1.0);
}`;

/** Over each 4 s of playing (after the first): under 3 in 4 frames drawn, or more than a quarter dropped — it gives up. */
const CHECK_MS = 4000;
const MOST_DROPPED = 0.25;
const LEAST_DRAWN = 0.75;
/** Where the video's own picture goes: far outside its box, which cuts it off. */
const AWAY = "-100000px 0";

export interface DolbyVisionPicture {
  destroy(): void;
}

function program(gl: WebGL2RenderingContext): WebGLProgram | null {
  const shader = (type: number, source: string) => {
    const s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, source);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  };
  const vs = shader(gl.VERTEX_SHADER, VERTEX);
  const fs = shader(gl.FRAGMENT_SHADER, FRAGMENT);
  const p = gl.createProgram();
  if (!vs || !fs || !p) return null;
  gl.attachShader(p, vs);
  gl.attachShader(p, fs);
  gl.linkProgram(p);
  return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null;
}

/**
 * Starts drawing `video` with Dolby Vision 5's colours; null where it can't (no WebGL 2, no per-frame callback). `onFail`:
 * it gave up on its own — the device didn't keep up, or the graphics context was lost — and the video shows its own
 * picture again.
 */
export function startDolbyVisionPicture(video: HTMLVideoElement, onFail: () => void): DolbyVisionPicture | null {
  if (typeof video.requestVideoFrameCallback !== "function") return null;
  const canvas = document.createElement("canvas");
  // Ambient light and the timeline's frames take their colours from here.
  canvas.dataset.picture = "dolby-vision";
  canvas.setAttribute("aria-hidden", "true");
  // Read by others between frames (ambient light, timeline frames): the drawing is kept.
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  const p = gl && program(gl);
  if (!gl || !p) return null;
  // biome-ignore lint/correctness/useHookAtTopLevel: WebGL's useProgram, not a React hook
  gl.useProgram(p);
  // The frame's numbers as decoded (its matrix to RGB only): no tone mapping or gamut change on the way in.
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(p, "p");
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [k, v] of [
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ] as const)
    gl.texParameteri(gl.TEXTURE_2D, k, v);

  // In the video's place and fit (its classes follow "fill the screen"); touches go on to the video above.
  const follow = () => {
    canvas.className = `${video.className} pointer-events-none`;
  };
  follow();
  const before = { position: video.style.objectPosition, background: video.style.background };
  video.insertAdjacentElement("beforebegin", canvas);
  video.style.objectPosition = AWAY;
  video.style.background = "transparent";
  const classes = new MutationObserver(follow);
  classes.observe(video, { attributes: true, attributeFilter: ["class"] });

  // As large as it is shown, at most the video's own size.
  const size = () => {
    const [vw, vh] = [video.videoWidth, video.videoHeight];
    const dpr = window.devicePixelRatio || 1;
    const s = Math.min(1, Math.max((video.clientWidth * dpr) / vw, (video.clientHeight * dpr) / vh));
    const [w, h] = [Math.max(2, Math.round(vw * s)), Math.max(2, Math.round(vh * s))];
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  };
  let stopped = false;
  const draw = () => {
    if (stopped || video.readyState < 2 || !video.videoWidth) return;
    size();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  let drawn = 0;
  let callback = 0;
  const onFrame = () => {
    if (stopped) return;
    draw();
    drawn++;
    callback = video.requestVideoFrameCallback(onFrame);
  };
  callback = video.requestVideoFrameCallback(onFrame);
  // A paused video gets its frame after a seek and on a resize too.
  const events = ["loadeddata", "seeked"] as const;
  for (const e of events) video.addEventListener(e, draw);
  const resized = new ResizeObserver(draw);
  resized.observe(video);

  const quality = () => video.getVideoPlaybackQuality();
  let last = { q: quality(), drawn };
  let warm = true;
  const check = window.setInterval(() => {
    const now = { q: quality(), drawn };
    const decoded = now.q.totalVideoFrames - last.q.totalVideoFrames;
    const dropped = now.q.droppedVideoFrames - last.q.droppedVideoFrames;
    const painted = now.drawn - last.drawn;
    last = now;
    if (video.paused || document.hidden || decoded < 24) return;
    if (warm) {
      warm = false;
      return;
    }
    if (dropped / decoded > MOST_DROPPED || painted / decoded < LEAST_DRAWN) give();
  }, CHECK_MS);

  const destroy = () => {
    if (stopped) return;
    stopped = true;
    video.cancelVideoFrameCallback(callback);
    window.clearInterval(check);
    classes.disconnect();
    resized.disconnect();
    for (const e of events) video.removeEventListener(e, draw);
    video.style.objectPosition = before.position;
    video.style.background = before.background;
    canvas.remove();
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  };
  const give = () => {
    if (stopped) return;
    destroy();
    onFail();
  };
  canvas.addEventListener("webglcontextlost", give);
  return { destroy };
}
