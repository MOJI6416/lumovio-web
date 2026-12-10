"use client";

import { ArrowLeft } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { TvLoader } from "@/components/player/tv-loader";
import { IconButton } from "@/components/ui/IconButton";
import { TvButton } from "@/components/ui/tv/TvButton";
import type { TvAction } from "./TvSources";

export interface TvLaunchProps {
  title: string;
  /** "Season 1, episode 3 · Its name"; a film's year. */
  subtitle: string | null;
  /** What is being done now, in a few words ("Checking the file"). */
  status: string;
  /** The copy being started: its quality marks and words, and its server. */
  detail: ReactNode;
  /** "←", where the remote's Back goes too: a cancel, or back to the title while nothing is started yet. */
  back: { label: string; run: () => void };
  /** The ways out when it takes a while ("Another source", "Back to watching"): shown after 4 s. */
  actions: TvAction[];
}

/** When the ways out come: the launch has taken a while. */
const LATE_MS = 4000;

/*
 * The launch on a TV, from "Watch" to the player: the dark stage with the title as the player shows it (←, the name,
 * the episode) and the loader in the middle with the step under way and the copy being started — no card, no list of
 * steps. The player then goes on from the same picture: its loader stands in the same place until the first frame.
 */
export function TvLaunch({ title, subtitle, status, detail, back, actions }: TvLaunchProps) {
  const [late, setLate] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setLate(true), LATE_MS);
    return () => window.clearTimeout(id);
  }, []);
  return (
    <div className="stage absolute inset-0 z-10 bg-stage text-text-1">
      {/* The player's header, in the player's place. */}
      <header className="flex items-start gap-3 p-4 md:p-8">
        <div data-zone="launch-back">
          <IconButton icon={ArrowLeft} label={back.label} variant="stage" size="lg" data-tv-initial onClick={back.run} className="[&_svg]:rtl:-scale-x-100" />
        </div>
        <div className="min-w-0 flex-1 pt-1">
          <h1 className="truncate text-h3 md:text-h2">{title}</h1>
          {subtitle && <p className="truncate text-body-s font-medium text-text-2 md:text-body">{subtitle}</p>}
        </div>
      </header>
      <TvLoader status={status} detail={detail} late />
      {late && actions.length > 0 && (
        <div data-zone="launch-actions" data-zone-axis="x" className="absolute inset-x-0 bottom-16 flex animate-fade-in justify-center gap-4">
          {actions.map((a) => (
            <TvButton key={a.label} icon={a.icon} loading={a.loading} onClick={a.run}>
              {a.label}
            </TvButton>
          ))}
        </div>
      )}
    </div>
  );
}
