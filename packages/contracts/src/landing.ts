import { z } from "zod";

/**
 * Where a visit came from, by the link it opened: `utm_source`, `utm_medium` and `utm_campaign`, or a bare `ref` as the
 * source (`?ref=spy`). Each is a short code — lower case Latin letters, digits, `.`, `_` and `-`; anything else is
 * left out, and a link without a source is no landing at all.
 */
const CODE = /^[a-z0-9][a-z0-9._-]{0,47}$/;
const Code = z.string().regex(CODE);
const MaybeCode = z.union([z.literal(""), Code]);

export const LandingTags = z.object({
  source: Code,
  medium: MaybeCode,
  campaign: MaybeCode,
  ref: Code.nullable(),
});
export type LandingTags = z.infer<typeof LandingTags>;

/** The first landing a new account claims, with how long ago it was, ms (a device's clock may be off; a span is not). */
export const LandingClaim = LandingTags.extend({ ago: z.number().int().min(0).max(31 * 86_400_000) });
export type LandingClaim = z.infer<typeof LandingClaim>;

const code = (v: string | null) => {
  const s = (v ?? "").trim().toLowerCase();
  return CODE.test(s) ? s : "";
};

/** A page address's tags (its URLSearchParams), or null when it names no source. */
export function landingTags(params: { get(name: string): string | null }): LandingTags | null {
  const ref = code(params.get("ref")) || null;
  const source = code(params.get("utm_source")) || ref;
  if (!source) return null;
  return { source, medium: code(params.get("utm_medium")), campaign: code(params.get("utm_campaign")), ref };
}

/** How a landing is counted: source, medium and campaign joined with "|". */
export const landingKey = (t: Pick<LandingTags, "source" | "medium" | "campaign">) => `${t.source}|${t.medium}|${t.campaign}`;
