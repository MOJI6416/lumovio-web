import { z } from "zod";
import { LANDING_CODE } from "./landing-tags";

export { type LandingTagValues, landingKey, landingTags } from "./landing-tags";

/** A landing's tags as the API takes them (./landing-tags says what they are). */
const Code = z.string().regex(LANDING_CODE);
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
