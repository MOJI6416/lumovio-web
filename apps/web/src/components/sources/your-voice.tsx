import { useTranslations } from "next-intl";
import { Tag } from "@/components/ui/Badge";
import { studioWord } from "@/lib/media/dubbing";
import { hasStudioMark, StudioMark } from "./StudioMark";

/*
 * The profile's studio as every place names it — a module of its own, so the places that only say "your voice-over"
 * (a series' episodes) don't load the release ranking.
 */

/** A studio of the profile as it is shown: the profile's "Dubbing" (`DUBBING`) in the interface language. `t`: "title". */
export const studioShown = (t: ReturnType<typeof useTranslations>, studio: string) => {
  const word = t("voice_dub");
  return studioWord(studio, word.charAt(0).toUpperCase() + word.slice(1));
};

/** "Your voice-over · LostFilm": the profile's studio, with its mark at the start. */
export function YourVoiceTag({ studio }: { studio: string }) {
  const t = useTranslations("title");
  return (
    <Tag className={hasStudioMark(studio) ? "ps-1" : undefined}>
      <StudioMark studio={studio} className="-me-0.5 size-4" />
      {t("tsYourVoice", { studio: studioShown(t, studio) })}
    </Tag>
  );
}
