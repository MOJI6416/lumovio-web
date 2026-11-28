import type { TitleChange, TitleDetails } from "@lumovio/contracts";
import { getTranslations } from "next-intl/server";
import { formatDate } from "@/lib/format";

// TMDB's statuses, said in the interface language (as «Details» says them).
const STATUSES = ["Rumored", "Planned", "In Production", "Post Production", "Released", "Canceled", "Returning Series", "Ended", "Pilot"];

/**
 * «What changed»: the title's changes the catalog noticed, the newest first — another name or poster in the page's
 * language, a release or premiere date moved, a new status, a season added or its premiere moved — each with the day it
 * was noticed. Nothing changed, no section. The page's last section: reference, not a decision.
 */
export async function TitleChanges({ details: d, locale }: { details: TitleDetails; locale: string }) {
  const list = d.changes ?? [];
  if (!list.length) return null;
  const t = await getTranslations("titlePage");
  const thisYear = new Date().getUTCFullYear();
  const day = (iso: string | null) => {
    if (!iso) return "";
    const date = iso.slice(0, 10);
    return formatDate(date, locale, { day: "numeric", month: "long", ...(Number(date.slice(0, 4)) === thisYear ? {} : { year: "numeric" }) }) ?? date;
  };
  const status = (s: string | null) => (s && STATUSES.includes(s) ? t(`status_${s.replace(/ /g, "")}` as "status_Released") : (s ?? ""));
  const text = (c: TitleChange): string | null => {
    switch (c.what) {
      case "name":
        return c.old && c.new ? t("changeName", { old: c.old, new: c.new }) : null;
      case "first_date":
        return t(d.kind === "movie" ? "changeRelease" : "changePremiere", { old: day(c.old), new: day(c.new) });
      case "status":
        return t("changeStatus", { old: status(c.old), new: status(c.new) });
      case "season":
        return c.new ? t("changeSeasonDated", { season: c.season ?? 0, date: day(c.new) }) : t("changeSeason", { season: c.season ?? 0 });
      case "season_date":
        return t("changeSeasonDate", { season: c.season ?? 0, old: day(c.old), new: day(c.new) });
      case "poster":
        return t("changePoster");
      default:
        return null;
    }
  };
  const rows = list.map((c) => ({ c, text: text(c) })).filter((r): r is { c: TitleChange; text: string } => Boolean(r.text));
  if (!rows.length) return null;
  return (
    <section id="changes" aria-labelledby="changes-h" className="page-x">
      <h2 id="changes-h" className="text-h2 text-text-1">
        {t("changes")}
      </h2>
      <ol className="mt-3 flex flex-col">
        {rows.map(({ c, text }, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: the log's rows in their order
          <li key={i} className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)] gap-x-4 border-b border-line py-2.5 text-body md:grid-cols-[9rem_minmax(0,1fr)]">
            <time dateTime={c.at} className="text-body-s text-text-2 tabular-nums">
              {day(c.at)}
            </time>
            <span className="min-w-0 break-words text-text-1">{text}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
