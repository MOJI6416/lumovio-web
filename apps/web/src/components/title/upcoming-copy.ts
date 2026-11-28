"use client";

import type { TitleUpcoming } from "@lumovio/contracts";
import { useLocale, useTranslations } from "next-intl";
import { useSession } from "@/components/providers/Providers";
import { useShownZone } from "@/hooks/useShownZone";
import { formatDate } from "@/lib/format";
import { dayIn, timeIn } from "@/lib/zone-time";
import { untilDay } from "./core";

/**
 * What is still to come in words: "Coming 16 December", "Premieres 25 November", "Season 9 premieres 6 January 2027",
 * "New episode 18 November at 21:00", "Release date not announced" — the year only when it isn't this one; `until`
 * says how far off it is. An episode whose time is known is said at its time in the profile's country (its day there
 * too: a US evening is the next morning in Kyiv), the zone named when the device is elsewhere.
 */
export function useUpcomingCopy() {
  const t = useTranslations("titlePage");
  const locale = useLocale();
  const { me } = useSession();
  const shown = useShownZone(me?.activeProfile?.region ?? null);
  return (u: TitleUpcoming, today: string): { text: string; until: string | null } => {
    if (!u.date) return { text: t("upcomingUnannounced"), until: null };
    const at = u.kind !== "release" && u.at && shown ? new Date(u.at) : null;
    const day = at && shown ? dayIn(at, shown.zone) : u.date;
    const now = at && shown ? dayIn(new Date(), shown.zone) : today;
    const words = formatDate(day, locale, { day: "numeric", month: "long", ...(day.slice(0, 4) === now.slice(0, 4) ? {} : { year: "numeric" }) }) ?? day;
    const date = at && shown ? t("dateAtTime", { date: words, time: timeIn(at, shown.zone, locale, shown.named) }) : words;
    const text =
      u.kind === "release"
        ? t("upcomingRelease", { date })
        : u.kind === "premiere"
          ? t("upcomingPremiere", { date })
          : u.kind === "season"
            ? t("upcomingSeason", { season: u.season, date })
            : t("upcomingEpisode", { date });
    return { text, until: untilDay(day, now, locale) };
  };
}
