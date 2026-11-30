"use client";

import { Play } from "lucide-react";
import { useTranslations } from "next-intl";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/components/ui/cn";

/** The sleep timer: minutes of playing left (the preset chosen), or until this episode's end (a film's). */
export type SleepTimer = { kind: "minutes"; preset: number; leftMs: number } | { kind: "episode" } | null;
export const SLEEP_PRESETS = [15, 30, 60] as const;

/** The sleep timer as the menus show and change it: off, a preset of minutes, or until this episode's (film's) end. */
export interface SleepControl {
  timer: SleepTimer;
  /** Seconds until it pauses (an episode's: until its end counts), null when off or not yet known. */
  leftSec: number | null;
  /** A series' episode ("After this episode") rather than a film ("Until the film ends"). */
  episode: boolean;
  set: (choice: (typeof SLEEP_PRESETS)[number] | "episode" | null) => void;
}
/** The card says the pause is coming this long before it does. */
export const SLEEP_WARN_S = 30;

/** How long the sleep timer has left, in minutes ("14 min"), in seconds for the last one; null when off or unknown. */
export function sleepLeft(sleep: SleepControl, tc: ReturnType<typeof useTranslations<"common">>, t: ReturnType<typeof useTranslations<"player">>) {
  if (!sleep.timer || sleep.leftSec === null) return null;
  const s = Math.max(0, sleep.leftSec);
  return s >= 60 ? tc("minutes", { count: Math.ceil(s / 60) }) : t("seconds", { value: Math.ceil(s) });
}

/** What one viewing hands to the one opened right after it for the same title (the next episode, a source reopened). */
const CARRY_MS = 120_000;
let carried: { title: string | null; at: number; timer: SleepTimer } | null = null;
let streak: { title: string | null; episode: string | null; count: number } = { title: null, episode: null, count: 0 };
let autoStartedAt = 0;

/** A minutes timer goes on to the next episode; "after this episode" was this one's. */
export function carrySleep(title: string | null, timer: SleepTimer) {
  carried = timer?.kind === "minutes" ? { title, at: Date.now(), timer } : null;
}
export function takeSleep(title: string | null): SleepTimer {
  const c = carried;
  carried = null;
  return c && c.title === title && Date.now() - c.at < CARRY_MS ? c.timer : null;
}

/** The next episode is being started by the countdown's end, not by a press. */
export function markAutoStart() {
  autoStartedAt = Date.now();
}
/**
 * The episodes in a row started by the countdown without a single press, this one included: counted on as the
 * countdown starts the next one, kept for the same episode opened again (its source reopened), back to 0 otherwise.
 */
export function startEpisode(title: string | null, episode: string | null) {
  const auto = autoStartedAt > 0 && Date.now() - autoStartedAt < CARRY_MS;
  autoStartedAt = 0;
  const same = streak.title === title;
  if (auto && same) streak = { title, episode, count: streak.count + 1 };
  else if (!(same && streak.episode === episode)) streak = { title, episode, count: auto ? 1 : 0 };
  return streak.count;
}
/** A press of any kind (a key, a touch, a click, the system's media buttons): someone is watching. */
export function pressed() {
  streak.count = 0;
}
/** After this many episodes in a row started by the countdown alone, the next one waits for "Continue". */
export const STILL_AFTER = 3;
export const stillWatchingDue = () => streak.count >= STILL_AFTER;

/**
 * The sleep timer of a viewing: a minutes timer counts only while the video plays; `untilEnd` is the time left until
 * this episode's end counts (the credits' start, else the file's end) for "after this episode". `onFire` pauses.
 * `soon` — seconds until it fires, within the last half minute (the card's countdown).
 */
export function useSleepTimer({ title, playing, untilEnd, onFire }: { title: string | null; playing: boolean; untilEnd: number | null; onFire: () => void }) {
  const [timer, setTimer] = useState<SleepTimer>(() => takeSleep(title));
  const fire = useRef(onFire);
  fire.current = onFire;
  const latest = useRef(timer);
  latest.current = timer;
  useEffect(() => () => carrySleep(title, latest.current), [title]);
  // A minutes timer runs down while the video plays.
  const counting = timer?.kind === "minutes" && playing;
  useEffect(() => {
    if (!counting) return;
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const step = now - last;
      last = now;
      setTimer((t) => (t?.kind === "minutes" ? { ...t, leftMs: t.leftMs - step } : t));
    }, 500);
    return () => window.clearInterval(id);
  }, [counting]);
  const left = timer?.kind === "minutes" ? timer.leftMs / 1000 : timer?.kind === "episode" ? untilEnd : null;
  const due = left !== null && left <= 0;
  useEffect(() => {
    if (!due) return;
    setTimer(null);
    fire.current();
  }, [due]);
  const soon = left !== null && left > 0 && left <= SLEEP_WARN_S ? Math.ceil(left) : null;
  return { timer, setTimer, soon, leftSec: left };
}

/** One of the corner's cards: on the site over the controls (as the next episode's), on a TV in the TV's corner. */
function Card({ tv, label, style, children }: { tv: boolean; label: string; style?: CSSProperties; children: ReactNode }) {
  return (
    <section
      aria-label={label}
      data-interactive
      className={cn(
        "pointer-events-auto absolute end-4 z-10 w-80 animate-fade-up flex-col gap-3 border border-line",
        tv
          ? "bottom-36 flex rounded-md bg-stage/85 p-4 backdrop-blur in-data-[tv=1]:backdrop-blur-none md:end-8"
          : "flex max-w-[calc(100%-2rem)] rounded-lg bg-surface-1/95 p-4 shadow-float transition-[bottom] duration-slow ease-slow md:end-10 md:w-88",
      )}
      style={style}
    >
      {children}
    </section>
  );
}

/** Half a minute before the sleep timer pauses: "Pause in 30 s", fifteen minutes more, or the timer off. */
export function SleepCard({ seconds, tv, style, onMore, onCancel }: { seconds: number; tv: boolean; style?: CSSProperties; onMore: () => void; onCancel: () => void }) {
  const t = useTranslations("player");
  const more = useRef<HTMLButtonElement>(null);
  // A TV's remote lands on it at once: OK is "15 minutes more".
  useEffect(() => {
    if (tv) more.current?.focus({ preventScroll: true });
  }, [tv]);
  return (
    <Card tv={tv} label={t("sleep")} style={style}>
      <p className="text-title text-text-1 tabular-nums" aria-hidden>
        {t("sleepIn", { seconds })}
      </p>
      <p className="sr-only" role="status">
        {t("sleepIn", { seconds: SLEEP_WARN_S })}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button ref={more} size={tv ? "sm" : "md"} onClick={onMore} className="grow">
          {t("sleepMore")}
        </Button>
        <Button variant="secondary" size={tv ? "sm" : "md"} onClick={onCancel}>
          {t("sleepCancel")}
        </Button>
      </div>
    </Card>
  );
}

/** Three episodes in a row started by the countdown alone: the next one waits, paused, for "Continue". */
export function StillWatchingCard({ next, tv, style, onContinue }: { next: string; tv: boolean; style?: CSSProperties; onContinue: () => void }) {
  const t = useTranslations("player");
  const go = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    go.current?.focus({ preventScroll: true });
  }, []);
  return (
    <Card tv={tv} label={t("stillWatching")} style={style}>
      <div role="status">
        <p className="text-title text-text-1">{t("stillWatching")}</p>
        <p className="mt-1 line-clamp-2 text-body-s text-text-2">{next}</p>
      </div>
      <Button ref={go} size={tv ? "sm" : "md"} icon={Play} onClick={onContinue} className="[&_svg]:fill-current">
        {t("stillContinue")}
      </Button>
    </Card>
  );
}
