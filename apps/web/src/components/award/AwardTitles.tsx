import type { AwardTitle } from "@lumovio/contracts";
import { getTranslations } from "next-intl/server";
import { GRID_COLS } from "@/components/media/card-sizes";
import { PosterCard } from "@/components/media/PosterCard";
import { cn } from "@/components/ui/cn";
import { awardLine } from "./award-data";

/** A ceremony's titles as a poster grid, each with how it did there under its poster. */
export async function AwardTitles({ titles, decided }: { titles: AwardTitle[]; decided: boolean }) {
  const t = await getTranslations("awards");
  return (
    <ul className={cn("grid gap-x-2 gap-y-6 md:gap-x-3 xl:gap-x-4", GRID_COLS.poster)}>
      {titles.map((x) => (
        <li key={x.id}>
          <PosterCard title={x} subtitle={awardLine(x.award, decided, t)} />
        </li>
      ))}
    </ul>
  );
}
