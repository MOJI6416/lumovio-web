"use client";

import type { TitleVoices } from "@lumovio/contracts";
import { useQuery } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useSession } from "@/components/providers/Providers";
import { api } from "@/lib/api";
import { type SeasonVoices, seasonVoices } from "@/lib/media/season-voices";

/**
 * A season's studios and the episodes differing from it, for the active profile: its studios and audio languages (a
 * guest's or a profile's without them — the interface's language).
 */
export function useSeasonVoices(titleId: string, season: number | null, aired: readonly number[], enabled = true): SeasonVoices {
  const { me } = useSession();
  const locale = useLocale();
  const p = me?.activeProfile;
  const studios = p?.voiceStudios ?? [];
  const own = p?.audioLanguages ?? [];
  const languages = own.length > 0 ? own : [locale.split("-")[0]!];
  const q = useQuery({
    queryKey: ["title-voices", titleId],
    queryFn: ({ signal }) => api<TitleVoices>(`/api/releases/title/${encodeURIComponent(titleId)}/voices`, { signal }),
    enabled,
    staleTime: 10 * 60_000,
    retry: false,
  });
  return season === null ? { voices: [], differ: new Map() } : seasonVoices(q.data, season, aired, studios, languages);
}
