import type { AwardCeremonyPage, AwardPage, AwardTitle } from "@lumovio/contracts";
import { cache } from "react";
import { parseCodeSlug } from "@/lib/address-read";
import { ApiRequestError } from "@/lib/api";
import { serverApi } from "@/lib/server-api";

/** The page's answer; null only when the API says there is no such page (404) — another failure is the page's error. */
async function pageOrNull<T>(request: Promise<T>): Promise<T | null> {
  try {
    return await request;
  } catch (e) {
    if (e instanceof ApiRequestError && e.status === 404) return null;
    throw e;
  }
}

/** An award's answer, asked once for the head and the body. */
export const awardOf = cache(async (ref: string): Promise<AwardPage | null> => {
  const code = parseCodeSlug(ref);
  return code ? pageOrNull(serverApi<AwardPage>(`/api/catalog/award/${code}`)) : null;
});

/** A ceremony's answer, asked once for the head and the body. */
export const ceremonyOf = cache(async (ref: string, year: number): Promise<AwardCeremonyPage | null> => {
  const code = parseCodeSlug(ref);
  return code ? pageOrNull(serverApi<AwardCeremonyPage>(`/api/catalog/award/${code}/${year}`)) : null;
});

/**
 * The line under a title's poster on an award's page: the category of its one win («Best Picture») or how many it won;
 * before the ceremony, the category of its one nomination or how many it has.
 */
export function awardLine(a: AwardTitle["award"], decided: boolean, t: (key: "wins" | "nominations", v: { count: number }) => string): string {
  if (decided) return a.wins === 1 && a.category ? a.category : t("wins", { count: a.wins });
  return a.nominations === 1 && a.category ? a.category : t("nominations", { count: a.nominations });
}

/** An award's or a ceremony's name in a language: its own there, else English (each language's address). */
export const nameIn = (p: { name: string; names: Record<string, string> }) => (lang: string) => p.names[lang] ?? p.names.en ?? p.name;
