/**
 * Where a visit came from, by the link it opened: `utm_source`, `utm_medium` and `utm_campaign`, or a bare `ref` as the
 * source (`?ref=spy`). Each is a short code — lower case Latin letters, digits, `.`, `_` and `-`; anything else is
 * left out, and a link without a source is no landing at all.
 *
 * No zod here: the site reads a page's tags on every page, and a zod object schema built in the browser tries `eval`,
 * which the site's Content-Security-Policy refuses (the schemas are in ./landing).
 */
export const LANDING_CODE = /^[a-z0-9][a-z0-9._-]{0,47}$/;

/** A landing's tags: medium and campaign are "" when the link has none, ref is null when it has none. */
export interface LandingTagValues {
  source: string;
  medium: string;
  campaign: string;
  ref: string | null;
}

const code = (v: string | null) => {
  const s = (v ?? "").trim().toLowerCase();
  return LANDING_CODE.test(s) ? s : "";
};

/** A page address's tags (its URLSearchParams), or null when it names no source. */
export function landingTags(params: { get(name: string): string | null }): LandingTagValues | null {
  const ref = code(params.get("ref")) || null;
  const source = code(params.get("utm_source")) || ref;
  if (!source) return null;
  return { source, medium: code(params.get("utm_medium")), campaign: code(params.get("utm_campaign")), ref };
}

/** How a landing is counted: source, medium and campaign joined with "|". */
export const landingKey = (t: Pick<LandingTagValues, "source" | "medium" | "campaign">) => `${t.source}|${t.medium}|${t.campaign}`;
