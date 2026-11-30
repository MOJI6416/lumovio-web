"use client";

import type { TvDevice } from "@lumovio/contracts";
import { Pause, Play, RotateCcw, RotateCw, Square, Tv } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Button, buttonClass } from "@/components/ui/Button";
import { cn } from "@/components/ui/cn";
import { DialogActions } from "@/components/ui/Dialog";
import { IconButton } from "@/components/ui/IconButton";
import { InlineAlert } from "@/components/ui/InlineAlert";
import { Progress } from "@/components/ui/Progress";
import { Link } from "@/i18n/navigation";
import { formatClock } from "@/lib/format";
import { controlTv } from "./cast";
import { usePlaybackClock, useTvPlayback } from "./tv-playback";

/** A TV that hasn't said it got the viewing in this long didn't answer (a weak TV loads its player anew after a switch). */
const ANSWER_MS = 20_000;

/**
 * The remote of the viewing on the TV: what plays and where — "Playing on TV · Android" —, the
 * time gone and left, −10 · Play/Pause · +10, and "Stop on TV". Until the TV says it got the viewing: "Starting on …";
 * no word in 20 s — it didn't answer; the TV's failure in words, with "Send again". The block of the dialog after
 * "Watch on TV": `full` — its way to the whole remote (/remote: arrows, OK…).
 */
export function CastRemote({
  tv,
  castId,
  name,
  sending = false,
  onResend,
  full = false,
}: {
  tv: TvDevice;
  castId: string | null;
  name: string;
  sending?: boolean;
  onResend?: () => void;
  full?: boolean;
}) {
  const t = useTranslations("cast");
  const tr = useTranslations("remote");
  const tp = useTranslations("player");
  const p = useTvPlayback(tv);
  const mine = castId === null || p?.castId === castId;
  const [late, setLate] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Waiting for the TV's first word about this sending (once heard, what the TV plays is what is shown).
  const [heard, setHeard] = useState(castId === null);
  useEffect(() => {
    if (castId !== null && p?.castId === castId) setHeard(true);
  }, [castId, p?.castId]);
  const waiting = sending || !heard;
  useEffect(() => {
    if (!waiting || sending) return;
    setLate(false);
    const id = window.setTimeout(() => setLate(true), ANSWER_MS);
    return () => window.clearTimeout(id);
  }, [waiting, sending]);
  const shown = waiting ? null : p;
  const { pos, dur, live } = usePlaybackClock(shown);

  const control = async (c: Parameters<typeof controlTv>[1]) => {
    setError(null);
    try {
      const r = await controlTv(tv.id, c);
      if (!r.online) setError(t("offline"));
    } catch {
      setError(t("notSent"));
    }
  };

  if (!waiting && mine && p?.state === "failed")
    return (
      <>
        <InlineAlert tone="danger" title={t("failedTitle")}>
          {t(`fail_${p.failure ?? "other"}`)}
        </InlineAlert>
        {onResend && (
          <DialogActions>
            <Button onClick={onResend}>{t("sendAgain")}</Button>
          </DialogActions>
        )}
      </>
    );
  if (waiting && late)
    return (
      <>
        <InlineAlert tone="warning">{t("noAnswer")}</InlineAlert>
        {onResend && (
          <DialogActions>
            <Button onClick={onResend}>{t("sendAgain")}</Button>
          </DialogActions>
        )}
      </>
    );

  const status = sending ? t("sending") : !shown ? (waiting ? t("starting") : t("stopped")) : shown.state === "preparing" ? t("starting") : shown.state === "ended" ? t("ended") : shown.state === "paused" ? t("paused") : t("playing");
  return (
    <div className="flex flex-col gap-5">
      <p role="status" aria-live="polite" className="flex items-center gap-2 text-body-s text-text-2">
        <Tv aria-hidden className={cn("size-4 shrink-0", live && "text-accent")} />
        <span className="min-w-0 truncate font-semibold text-text-1">{name}</span>
        <span aria-hidden>·</span>
        <span className="shrink-0">{status}</span>
      </p>
      {live && (
        <div className="flex flex-col gap-1.5">
          <Progress value={dur ? (pos / dur) * 100 : null} label={tp("timeline")} />
          <div className="flex justify-between text-body-s font-semibold text-text-2 tabular-nums">
            <span>{formatClock(pos)}</span>
            <span>{dur ? `−${formatClock(Math.max(0, dur - pos))}` : ""}</span>
          </div>
        </div>
      )}
      <div className="flex items-center justify-center gap-4">
        <IconButton icon={RotateCcw} label={tp("back10")} variant="secondary" size="lg" disabled={!live} onClick={() => void control({ action: "seek", delta: -10 })} />
        {/* The one that matters most, the largest (as the player's touch controls). */}
        <IconButton
          icon={shown?.state === "playing" ? Pause : Play}
          label={shown?.state === "playing" ? tp("pause") : tp("play")}
          variant="primary"
          size="xl"
          disabled={!live}
          className="[&_svg]:fill-current"
          onClick={() => void control({ action: "toggle" })}
        />
        <IconButton icon={RotateCw} label={tp("forward10")} variant="secondary" size="lg" disabled={!live} onClick={() => void control({ action: "seek", delta: 10 })} />
      </div>
      <Button variant="secondary" icon={Square} disabled={!shown && !waiting} onClick={() => void control({ action: "stop" })} className="w-full">
        {t("stop")}
      </Button>
      {error && <p className="text-body-s text-danger">{error}</p>}
      {full && (
        <Link href="/remote" className={buttonClass("tertiary", "sm", "self-center")}>
          <Tv aria-hidden />
          {tr("title")}
        </Link>
      )}
    </div>
  );
}
