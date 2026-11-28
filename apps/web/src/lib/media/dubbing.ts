import { isDubbing } from "@lumovio/contracts/dubbing";

export { DUBBING, isDubbing } from "@lumovio/contracts/dubbing";

/**
 * A studio of the profile in words: its "Dubbing" as `dubbing` — the interface's word for a dub (`title.voice_dub`),
 * capitalised where the studios are named as a list — any other studio as written.
 */
export const studioWord = (studio: string, dubbing: string) => (isDubbing(studio) ? dubbing : studio);
