"use client";

import type { TitleVoice, TitleVoices } from "@lumovio/contracts";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useSession } from "@/components/providers/Providers";
import { api } from "@/lib/api";
import { isDubbing } from "@/lib/media/dubbing";

/*
 * A title's translations by episode, as Lumovio's own release database has them, and the profile's studio each episode
 * is in: the first of the profile's studios (in its order) that has it — its "Dubbing" being a dub in one of its
 * languages.
 */

const loose = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}+]/gu, "");

/** Whether a translation is the profile's studio: the same name (spelling and "Studio" aside), or its "Dubbing". */
export function voiceIsStudio(v: Pick<TitleVoice, "studio" | "voice" | "language">, studio: string, languages: readonly string[]): boolean {
  if (isDubbing(studio)) return v.voice === "dub" && (languages.length === 0 || languages.includes(v.language));
  if (!v.studio) return false;
  const a = loose(v.studio);
  const b = loose(studio);
  return a === b || (b.length >= 4 && (a.startsWith(b) || b.startsWith(a)));
}

/** The profile's studio of each episode ("s2e5" → "LostFilm") that its releases have; empty without studios in the profile. */
export function useEpisodeVoices(titleId: string, enabled = true): Map<string, string> {
  const { me } = useSession();
  const p = me?.activeProfile;
  const studios = p?.voiceStudios ?? [];
  const q = useQuery({
    queryKey: ["title-voices", titleId],
    queryFn: ({ signal }) => api<TitleVoices>(`/api/releases/title/${encodeURIComponent(titleId)}/voices`, { signal }),
    enabled: enabled && studios.length > 0,
    staleTime: 10 * 60_000,
    retry: false,
  });
  return useMemo(() => {
    const out = new Map<string, string>();
    for (const e of q.data?.episodes ?? []) {
      const studio = studios.find((s) => e.voices.some((v) => voiceIsStudio(v, s, p?.audioLanguages ?? [])));
      if (studio) out.set(`s${e.season}e${e.episode}`, studio);
    }
    return out;
  }, [q.data, studios, p?.audioLanguages]);
}
