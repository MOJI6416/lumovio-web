"use client";

import type { CastControl, TvDevice, TvPlayback } from "@lumovio/contracts";
import { ArrowLeft, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, House, Keyboard, type LucideIcon, Mic, Pause, Play, RotateCcw, RotateCw, Send, Square } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { type FormEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import { Button, type ButtonProps } from "@/components/ui/Button";
import { cn } from "@/components/ui/cn";
import { Field } from "@/components/ui/Field";
import { IconButton } from "@/components/ui/IconButton";
import { SearchInput } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { ApiRequestError, api } from "@/lib/api";
import { formatClock } from "@/lib/format";
import { controlTv, useTvName } from "./cast";
import { tick } from "./haptic";
import { usePlaybackClock, useTvPlayback } from "./tv-playback";
import { useVoice } from "./voice";

type Key = "up" | "down" | "left" | "right" | "ok" | "back" | "home" | "play";
type Status = { tone: "ok" | "warn" | "error"; text: string } | null;

/** A swipe moves the focus one step every this many pixels (a long swipe — several, as Apple TV's remote). */
const STEP_PX = 56;
/** Shorter than this, and quick, a touch is OK; a finger that moves less than this rests. */
const TAP_PX = 12;
const TAP_MS = 400;
/** A held arrow, or a finger resting after a swipe, goes on: after this, one step every REPEAT_MS until it lifts. */
const HOLD_MS = 450;
const REPEAT_MS = 150;
/** The text goes to the TV's search this long after the last letter, so the TV finds as you type. */
const TYPE_MS = 400;
/** Seconds a degree of circling moves a viewing: a slow turn is 90 s, a quick one up to 12 minutes. */
const jogRate = (degPerMs: number) => (degPerMs < 0.15 ? 0.25 : degPerMs < 0.4 ? 0.75 : 2);
const ARROWS: Record<string, Key> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };

/**
 * The remote of one TV, inside RemoteControl's frame (which loads it beside the list of TVs): its line at the top, what
 * it plays, the ring and the four keys, and the text and voice for its search.
 */
export function Remote({ devices, tv, onChoose, onFailed }: { devices: TvDevice[]; tv: TvDevice; onChoose: (id: string) => void; onFailed: () => void }) {
  const t = useTranslations("remote");
  const tn = useTranslations("nav");
  const locale = useLocale();
  const name = useTvName();
  const p = useTvPlayback(tv);
  // A viewing that didn't start is the "Watch on TV" dialog's to say; the remote shows what plays.
  const shown = p && p.state !== "failed" ? p : null;
  const clock = usePlaybackClock(shown);
  const [status, setStatus] = useState<Status>(null);
  const [lit, setLit] = useState<Key | null>(null);
  const litTimer = useRef<number | undefined>(undefined);
  // The text row: opened by the keyboard key (its field takes the focus) or by the voice (the words appear in it).
  const [typing, setTyping] = useState<"keys" | "voice" | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  // The text the TV has: what was typed goes once.
  const sentText = useRef("");

  const failed = (e: unknown) => {
    setStatus({ tone: "error", text: e instanceof ApiRequestError && e.status === 404 ? t("gone") : t("notSent") });
    onFailed();
  };
  const send = async (body: { key: Key } | { text: string }) => {
    try {
      const r = await api<{ ok: boolean; online: boolean }>(`/api/devices/${encodeURIComponent(tv.id)}/remote`, { method: "POST", json: body });
      setStatus(r.online ? null : { tone: "warn", text: t("offline") });
      return true;
    } catch (e) {
      failed(e);
      return false;
    }
  };
  // A key of the remote: a tick under the finger, its arrow lit for a moment (on and on while held).
  const press = (k: Key) => {
    tick();
    void send({ key: k });
    setLit(k);
    window.clearTimeout(litTimer.current);
    litTimer.current = window.setTimeout(() => setLit(null), 180);
  };
  // What plays: play/pause, the seeks and Stop take the viewing's own way (as in "Watch on TV").
  const control = async (c: CastControl) => {
    tick();
    try {
      const r = await controlTv(tv.id, c);
      setStatus(r.online ? null : { tone: "warn", text: t("offline") });
    } catch (e) {
      failed(e);
    }
  };

  const voice = useVoice({
    locale,
    onText: (heard) => {
      setTyping((v) => v ?? "voice");
      setText(heard);
    },
    onEnd: (heard) => setText(heard),
    onError: (why) => {
      if (why === "denied") return setStatus({ tone: "error", text: t("micDenied") });
      if (why === "failed") return setStatus({ tone: "warn", text: t("voiceFailed") });
      // Speaking won't work here at all: the keyboard opens instead.
      setTyping("keys");
      setStatus({ tone: "warn", text: t(why === "noMic" ? "noMic" : "voiceUnavailable") });
    },
  });

  // The handlers below outlive a render: they call the newest of these.
  const latest = useRef({ press, send });
  latest.current = { press, send };

  // A success says so for a moment; a warning or a failure stays until a command goes through.
  useEffect(() => {
    if (status?.tone !== "ok") return;
    const id = window.setTimeout(() => setStatus(null), 3000);
    return () => window.clearTimeout(id);
  }, [status]);

  // The TV finds as you type or speak: the whole text, a moment after the last letter (the TV's field takes it in place).
  useEffect(() => {
    const value = text.trim();
    if (!typing || !value || value === sentText.current) return;
    const id = window.setTimeout(() => {
      sentText.current = value;
      void latest.current.send({ text: value });
    }, TYPE_MS);
    return () => window.clearTimeout(id);
  }, [text, typing]);

  // A computer's keyboard is the remote too: arrows anywhere on the page, Backspace — Back, Enter with nothing focused —
  // OK. Not in a field, a list or a dialog, which take their keys themselves.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const el = e.target instanceof HTMLElement ? e.target : null;
      if (el?.closest("input, textarea, select, [contenteditable], [role=listbox], [role=menu], [role=dialog]")) return;
      let k: Key | null = ARROWS[e.key] ?? (e.key === "Backspace" ? "back" : e.key === "Enter" && (!el || el === document.body) ? "ok" : null);
      if (!k) return;
      if (document.documentElement.dir === "rtl" && (k === "left" || k === "right")) k = k === "left" ? "right" : "left";
      e.preventDefault();
      latest.current.press(k);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const closeText = () => {
    voice.stop();
    setTyping(null);
    setText("");
    sentText.current = "";
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;
    if (value !== sentText.current) {
      setBusy(true);
      const ok = await send({ text: value });
      setBusy(false);
      if (!ok) return;
    }
    closeText();
    setStatus({ tone: "ok", text: t("textSent") });
  };
  const speak = () => {
    if (voice.listening) return voice.stop();
    tick();
    setStatus(null);
    voice.start();
  };

  const live = clock.live;
  const said = voice.listening ? t("listening") : status?.text;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {/* Beside the way out: which TV (several — a choice), and the keyboard for the TV's search. */}
      <div className="absolute inset-x-14 top-0 flex h-11 items-center justify-center">
        {devices.length > 1 ? (
          <Select size="sm" aria-label={t("which")} options={devices.map((d) => ({ value: d.id, label: name(d, devices) }))} value={tv.id} onValueChange={onChoose} className="max-w-full" />
        ) : (
          <p className="flex h-11 max-w-full items-center gap-2 rounded-full border border-line bg-surface-1 ps-3.5 pe-4 text-title text-text-1">
            <span aria-hidden className={cn("size-2 shrink-0 rounded-full", tv.online ? "bg-success" : "bg-text-3")} />
            <span className="truncate">{name(tv, devices)}</span>
          </p>
        )}
      </div>
      <IconButton
        icon={Keyboard}
        label={t("textLabel")}
        variant="secondary"
        size="md"
        pressed={typing !== null}
        onClick={() => (typing ? closeText() : setTyping("keys"))}
        className="absolute end-0 top-0"
      />
      {/* Whether Lumovio is open on the TV, in words — or what came of a command, while it matters. */}
      <p role="status" aria-live="polite" className={cn("-mt-2 text-center text-body-s", said ? (status?.tone === "error" ? "text-danger" : status?.tone === "warn" ? "text-warning" : "text-text-2") : tv.online ? "text-success" : "text-text-2")}>
        {said ?? (tv.online ? t("online") : t("notOpen"))}
      </p>

      {/* Keyed by how it opened: a row opened by voice that turns to the keyboard takes the focus. */}
      {typing && (
        <form key={typing} onSubmit={(e) => void submit(e)} className="flex items-center gap-2">
          <Field label={t("textLabel")} hideLabel className="min-w-0 flex-1">
            {(id, d) => (
              <SearchInput
                id={id}
                aria-describedby={d}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => e.key === "Escape" && closeText()}
                placeholder={t("textLabel")}
                maxLength={100}
                enterKeyHint="send"
                autoComplete="off"
                autoFocus={typing === "keys"}
              />
            )}
          </Field>
          <Button type="submit" icon={Send} loading={busy} aria-label={t("sendText")} />
        </form>
      )}

      {shown && <NowOnTv p={shown} />}

      <Ring
        live={live}
        playing={shown?.state === "playing"}
        pos={clock.pos}
        dur={clock.dur}
        lit={lit}
        dim={!tv.online}
        onPress={press}
        onToggle={() => void control({ action: "toggle" })}
        onSeek={(delta) => void control({ action: "seek", delta })}
      />

      <div className="grid shrink-0 grid-cols-2 gap-3">
        <RemoteKey icon={ArrowLeft} onClick={() => press("back")}>
          {t("back")}
        </RemoteKey>
        <RemoteKey icon={House} onClick={() => press("home")}>
          {tn("home")}
        </RemoteKey>
        {shown ? (
          <RemoteKey icon={Square} onClick={() => void control({ action: "stop" })} className="[&_svg]:fill-current">
            {t("stopKey")}
          </RemoteKey>
        ) : (
          <RemoteKey icon={Play} onClick={() => press("play")} aria-label={t("playPause")}>
            {t("playKey")}
          </RemoteKey>
        )}
        {voice.supported ? (
          <RemoteKey icon={Mic} onClick={speak} aria-pressed={voice.listening} className={cn(voice.listening && "border-transparent bg-selected-bg text-selected-fg hover:not-disabled:bg-selected-bg/85")}>
            {t("voice")}
          </RemoteKey>
        ) : (
          <RemoteKey icon={Keyboard} onClick={() => (typing ? closeText() : setTyping("keys"))} aria-pressed={typing !== null}>
            {t("text")}
          </RemoteKey>
        )}
      </div>
    </div>
  );
}

/** A key of the remote under the ring: a large rounded key with its icon and name (Button `secondary` `lg`, 64 high). */
function RemoteKey({ className, ...props }: ButtonProps & { icon: LucideIcon }) {
  return <Button variant="secondary" size="lg" {...props} className={cn("h-16 w-full rounded-lg px-3 text-title", className)} />;
}

/** What the TV plays, over the ring: the title, the episode and "Playing / Paused / Starting…". */
function NowOnTv({ p }: { p: TvPlayback }) {
  const tc = useTranslations("cast");
  const tp = useTranslations("player");
  const state = p.state === "preparing" ? tc("starting") : p.state === "ended" ? tc("ended") : p.state === "paused" ? tc("paused") : tc("playing");
  return (
    <section aria-labelledby="now-on-tv" className="flex shrink-0 flex-col items-center text-center">
      <h2 id="now-on-tv" className="max-w-full truncate text-h3 text-text-1">
        {p.title}
      </h2>
      <p className="flex max-w-full items-center gap-1.5 text-body-s text-text-2">
        {p.season !== null && p.episode !== null && (
          <>
            <span className="truncate">{tp("episodeLabel", { season: p.season, episode: p.episode })}</span>
            <span aria-hidden>·</span>
          </>
        )}
        {/* Lime as on the TV's line in the dark; on white lime is no text colour. */}
        <span className={cn("shrink-0", p.state === "playing" && "text-accent in-data-[theme=light]:text-text-1")}>{state}</span>
      </p>
    </section>
  );
}

type Gesture = { x: number; y: number; lx: number; ly: number; rx: number; ry: number; at: number; moved: boolean; onButton: boolean; dir: Key | null; angle: number; t: number; sec: number; jogging: boolean };

/**
 * The ring, as large as the screen leaves it (up to 340). Idle: a swipe is an arrow — one per 56 px, a long swipe
 * several; a finger that rests after a swipe goes on, as an arrow held at the ring's edge does — and a quick touch is
 * OK. While something plays (`live`) the ring is that viewing's: its progress around it, circling scrubs (slowly 90 s
 * a turn, quickly up to 12 minutes; the middle shows where to and the seek goes on release), the sides are −10 and +10,
 * up and down stay arrows (the TV's player shows its controls), a touch is Play/Pause. A soft light follows the finger;
 * every part is a button too, for a mouse, a keyboard and a screen reader. `dim`: Lumovio isn't open on the TV.
 */
function Ring({
  live,
  playing,
  pos,
  dur,
  lit,
  dim,
  onPress,
  onToggle,
  onSeek,
}: {
  live: boolean;
  playing: boolean;
  pos: number;
  dur: number | null;
  lit: Key | null;
  dim: boolean;
  onPress: (k: Key) => void;
  onToggle: () => void;
  onSeek: (delta: number) => void;
}) {
  const t = useTranslations("remote");
  const tp = useTranslations("player");
  const ring = useRef<HTMLDivElement>(null);
  const glow = useRef<HTMLSpanElement>(null);
  const touch = useRef<Gesture | null>(null);
  // A swipe that started on a button of the ring, or a hold on it, isn't its press too.
  const swiped = useRef(false);
  const hold = useRef<{ wait?: number; repeat?: number }>({});
  const pressRef = useRef(onPress);
  pressRef.current = onPress;
  // While circling: the seconds it has moved, until the finger lifts.
  const [jog, setJog] = useState<number | null>(null);
  const target = (sec: number) => Math.max(0, Math.min(dur ?? Number.POSITIVE_INFINITY, pos + sec));

  const stopHold = () => {
    window.clearTimeout(hold.current.wait);
    window.clearInterval(hold.current.repeat);
    hold.current = {};
  };
  const holdThen = (k: Key) => {
    stopHold();
    hold.current.wait = window.setTimeout(() => {
      swiped.current = true;
      pressRef.current(k);
      hold.current.repeat = window.setInterval(() => pressRef.current(k), REPEAT_MS);
    }, HOLD_MS);
  };
  useEffect(
    () => () => {
      window.clearTimeout(hold.current.wait);
      window.clearInterval(hold.current.repeat);
    },
    [],
  );

  const geometry = (x: number, y: number) => {
    const box = ring.current!.getBoundingClientRect();
    const dx = x - (box.left + box.width / 2);
    const dy = y - (box.top + box.height / 2);
    return { box, angle: (Math.atan2(dy, dx) * 180) / Math.PI, r: Math.hypot(dx, dy) };
  };
  const light = (x: number, y: number, on?: boolean) => {
    const el = glow.current;
    if (!el || !ring.current) return;
    const { box } = geometry(x, y);
    el.style.transform = `translate3d(${x - box.left}px, ${y - box.top}px, 0)`;
    if (on !== undefined) el.style.opacity = on ? "1" : "0";
  };

  const dirOf = (dx: number, dy: number): Key => (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
  // The whole ring takes gestures, its buttons too (as Apple TV's); a button is pressed by a touch that stayed put.
  const down = (e: PointerEvent<HTMLFieldSetElement>) => {
    swiped.current = false;
    const button = (e.target as Element).closest<HTMLElement>("button");
    // On a button the pointer stays its own, so its click comes; elsewhere the ring keeps it past its edges.
    if (!button) e.currentTarget.setPointerCapture(e.pointerId);
    const now = performance.now();
    touch.current = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, rx: e.clientX, ry: e.clientY, at: now, moved: false, onButton: Boolean(button), dir: null, angle: geometry(e.clientX, e.clientY).angle, t: now, sec: 0, jogging: false };
    light(e.clientX, e.clientY, true);
    // An arrow held at the edge goes on, as a remote's key held (not a seek: circling is for long ones).
    const k = button?.dataset.key as Key | undefined;
    if (k && k !== "ok" && !(live && (k === "left" || k === "right"))) holdThen(k);
  };
  const move = (e: PointerEvent<HTMLFieldSetElement>) => {
    const s = touch.current;
    if (!s) return;
    light(e.clientX, e.clientY);
    if (live) {
      // Circling around the middle scrubs: the angle turned, a quicker turn farther. Near the middle the angle jumps.
      const g = geometry(e.clientX, e.clientY);
      const now = performance.now();
      let d = g.angle - s.angle;
      if (d > 180) d -= 360;
      if (d < -180) d += 360;
      const speed = Math.abs(d) / Math.max(1, now - s.t);
      s.angle = g.angle;
      s.t = now;
      if (!s.jogging && Math.max(Math.abs(e.clientX - s.x), Math.abs(e.clientY - s.y)) >= TAP_PX) {
        s.jogging = true;
        swiped.current = true;
        stopHold();
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      if (!s.jogging || g.r < g.box.width * 0.08) return;
      s.sec += d * jogRate(speed);
      setJog(target(s.sec) - pos);
      return;
    }
    // A finger that moves doesn't rest: a hold waits for it to stop again (after a swipe — in the swipe's direction).
    if (Math.max(Math.abs(e.clientX - s.rx), Math.abs(e.clientY - s.ry)) >= TAP_PX) {
      s.rx = e.clientX;
      s.ry = e.clientY;
      if (s.dir) holdThen(s.dir);
      else stopHold();
    }
    const dx = e.clientX - s.lx;
    const dy = e.clientY - s.ly;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < STEP_PX) return;
    s.dir = dirOf(dx, dy);
    onPress(s.dir);
    holdThen(s.dir);
    s.lx = e.clientX;
    s.ly = e.clientY;
    s.moved = true;
  };
  const up = (e: PointerEvent<HTMLFieldSetElement>) => {
    stopHold();
    light(e.clientX, e.clientY, false);
    const s = touch.current;
    touch.current = null;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    const far = Math.max(Math.abs(dx), Math.abs(dy));
    const quick = performance.now() - s.at < TAP_MS;
    if (live) {
      if (s.jogging) {
        setJog(null);
        const delta = Math.round(target(s.sec) - pos);
        if (delta) onSeek(delta);
      } else if (!s.onButton && quick) onToggle();
      return;
    }
    if (s.moved || far >= TAP_PX * 2) swiped.current = true;
    if (s.moved) return;
    // A short swipe is one step; a quick touch that stayed put is OK (on a button — that button's own press).
    if (far >= TAP_PX * 2) onPress(dirOf(dx, dy));
    else if (!s.onButton && far < TAP_PX && quick) onPress("ok");
  };
  const cancel = () => {
    stopHold();
    touch.current = null;
    setJog(null);
    if (glow.current) glow.current.style.opacity = "0";
  };
  const tap = (act: () => void) => {
    if (swiped.current) {
      swiped.current = false;
      return;
    }
    act();
  };

  // The arrows quiet at the ring's edges (--text-3); the step just taken lit for a moment.
  const edge = (k: Key, icon: LucideIcon, label: string, where: string, act = () => onPress(k)) => (
    <IconButton icon={icon} label={label} size="lg" data-key={k} onClick={() => tap(act)} className={cn("absolute", lit === k ? "[&>span]:bg-surface-3 [&>span]:text-text-1" : "[&>span]:text-text-3", where)} />
  );
  // Around the ring: where the viewing is (or, while circling, where it will be).
  const shownPos = jog === null ? pos : pos + jog;
  const frac = live && dur ? Math.min(1, Math.max(0, shownPos / dur)) : null;
  const C = 2 * Math.PI * 47;
  const end = frac === null ? null : ((-90 + frac * 360) * Math.PI) / 180;
  return (
    // The ring as large as the room left for it (a size container), never wider than the column or taller than 340;
    // while something plays the time and the hint under it take their room first.
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center [container-type:size]">
      {/* A fieldset is the group of its buttons, with the ring's gestures on it; the circle is the block inside (a
          fieldset doesn't take an aspect ratio). */}
      <fieldset
        aria-label={live ? t("wheel") : t("pad")}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={cancel}
        // A held arrow is a held key, not the phone's long-press menu.
        onContextMenu={(e) => e.preventDefault()}
        className={cn("m-0 min-w-0 shrink-0 border-0 p-0", live ? "w-[min(100cqw,calc(100cqh-3.75rem),21.25rem)]" : "w-[min(100cqw,100cqh,21.25rem)]")}
      >
        <div ref={ring} className={cn("relative aspect-square w-full touch-none select-none rounded-full border border-line bg-surface-1 transition-opacity duration-base", dim && "opacity-60")}>
          <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-full">
            <span /* ui-lint-ignore physical-direction: placed by the finger's screen coordinates (light()), not the reading direction */ ref={glow} className="absolute top-0 left-0 -mt-16 -ml-16 size-32 rounded-full bg-surface-3 opacity-0 blur-2xl transition-opacity duration-base" />
          </span>
          <span aria-hidden className="pointer-events-none absolute inset-3/20 rounded-full border border-line" />
          {frac !== null && end !== null && (
            <svg aria-hidden viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 size-full">
              <circle cx="50" cy="50" r="47" fill="none" className="stroke-line" strokeWidth="1.2" />
              <circle cx="50" cy="50" r="47" fill="none" className="stroke-progress" strokeWidth="1.2" strokeLinecap="round" strokeDasharray={`${frac * C} ${C}`} transform="rotate(-90 50 50)" />
              <circle cx={50 + 47 * Math.cos(end)} cy={50 + 47 * Math.sin(end)} r="2.4" className="fill-progress stroke-surface-1" strokeWidth="0.9" />
            </svg>
          )}
          {edge("up", ChevronUp, t("up"), "start-1/2 top-1/25 -translate-x-1/2 rtl:translate-x-1/2")}
          {edge("down", ChevronDown, t("down"), "bottom-1/25 start-1/2 -translate-x-1/2 rtl:translate-x-1/2")}
          {live
            ? edge("left", RotateCcw, tp("back10"), "start-1/25 top-1/2 -translate-y-1/2", () => onSeek(-10))
            : edge("left", ChevronLeft, t("left"), "start-1/25 top-1/2 -translate-y-1/2")}
          {live
            ? edge("right", RotateCw, tp("forward10"), "end-1/25 top-1/2 -translate-y-1/2", () => onSeek(10))
            : edge("right", ChevronRight, t("right"), "end-1/25 top-1/2 -translate-y-1/2")}
          {live ? (
            <Button
              variant="primary"
              size="lg"
              data-key="ok"
              aria-label={playing ? tp("pause") : tp("play")}
              onClick={() => tap(onToggle)}
              className="absolute inset-3/10 h-auto min-w-0 flex-col gap-0 rounded-full px-0"
            >
              {jog === null ? (
                (() => {
                  const Icon = playing ? Pause : Play;
                  return <Icon aria-hidden className="size-[34%] fill-current" />;
                })()
              ) : (
                <>
                  <span className="text-h3 tabular-nums">{formatClock(shownPos)}</span>
                  <span className="text-body-s tabular-nums opacity-70">
                    {jog < 0 ? "−" : "+"}
                    {formatClock(Math.abs(jog))}
                  </span>
                </>
              )}
            </Button>
          ) : (
            <Button variant="secondary" size="lg" data-key="ok" onClick={() => tap(() => onPress("ok"))} className={cn("absolute inset-3/10 h-auto min-w-0 rounded-full px-0 text-h3", lit === "ok" && "bg-surface-3")}>
              OK
            </Button>
          )}
        </div>
      </fieldset>
      {live && (
        <div className="flex w-[min(100cqw,21.25rem)] flex-col items-center gap-1 pt-2">
          <div className="flex w-full justify-between px-2 text-body-s font-semibold text-text-2 tabular-nums">
            <span>{formatClock(shownPos)}</span>
            <span>{dur ? `−${formatClock(Math.max(0, dur - shownPos))}` : ""}</span>
          </div>
          <p className="text-body-s text-text-3">{t("jogHint")}</p>
        </div>
      )}
    </div>
  );
}

