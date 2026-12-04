import type { AwardGroup } from "@lumovio/contracts";
import { ChevronRight } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Tag } from "@/components/ui/Badge";
import { Link } from "@/components/ui/Link";
import { Mark } from "@/components/ui/Mark";
import { Link as PlainLink } from "@/i18n/navigation";
import { awardHref } from "@/lib/hub-href";
import { personHref, titleHref } from "@/lib/slug";

/** Awards shown before «All awards», and lines of an award before its «Show all». */
const GROUPS = 4;
const LINES = 3;

// A native disclosure: no script, the rest under it, 44 px tall on a phone.
const SUMMARY = "inline-flex min-h-11 cursor-pointer list-none items-center text-body-s text-text-2 hover:text-text-1 md:min-h-8 [&::-webkit-details-marker]:hidden";
const LINK = "inline-flex min-h-11 items-center underline-offset-3 hover:underline focus-visible:underline md:min-h-6";

/** The first letter or digit of an award's name, for its card without a mark. */
const initial = (name: string, locale: string) => (name.match(/[\p{L}\p{N}]/u)?.[0] ?? "").toLocaleUpperCase(locale);

/**
 * «Awards» of a title or a person, as cards like the ratings': each award (the Academy Awards) with its mark in one
 * colour (without one, its initial in a circle) and how many it won of how many nominations, then its lines, the wins first — the year, the category («For best sound»), «Won», and who was
 * nominated with the title for it (on a title's page) or the work it was for (on a person's). Past a few, «Show all».
 * The award's name leads to its page. No awards, no section. No client code.
 */
export async function Awards({ awards, of }: { awards: AwardGroup[] | undefined; of: "title" | "person" }) {
  if (!awards?.length) return null;
  const t = await getTranslations("awards");
  const tc = await getTranslations("common");
  const locale = await getLocale();
  // The label says what a press does: open the rest, or, open, fold it again.
  // Named groups: a card's own disclosure inside the open «All awards» keeps its own label.
  const toggle = (label: string, of: "card" | "all") => (
    <summary className={SUMMARY}>
      <span className={of === "card" ? "group-open/card:hidden" : "group-open/all:hidden"}>{label}</span>
      <span className={of === "card" ? "hidden group-open/card:inline" : "hidden group-open/all:inline"}>{tc("showLess")}</span>
    </summary>
  );
  const count = (g: AwardGroup) => (g.wins > 0 ? t("winsOf", { wins: g.wins, count: g.nominations }) : t("nominations", { count: g.nominations }));
  const line = (g: AwardGroup, e: AwardGroup["entries"][number], i: number) => {
    const extra: ReactNode =
      of === "title" && e.people?.length ? (
        <span className="text-body-s text-text-2">
          {e.people.map((p, k) => (
            <span key={p.code}>
              <Link href={personHref({ code: p.code, id: 0 })} className={LINK}>
                {p.name}
              </Link>
              {k < e.people!.length - 1 && ", "}
            </span>
          ))}
        </span>
      ) : of === "person" && e.title ? (
        <span className="text-body-s text-text-2">
          <Link href={titleHref({ code: e.title.code, kind: e.title.kind, tmdbId: 0 }, e.title.name)} className={LINK}>
            {e.title.name}
          </Link>
        </span>
      ) : null;
    return (
      <li key={`${e.year}-${e.category ?? ""}-${i}`} className="grid grid-cols-[3rem_minmax(0,1fr)_auto] items-start gap-x-3 border-b border-line py-2.5 last:border-b-0">
        <span className="pt-0.5 text-body-s text-text-2 tabular-nums">{e.year}</span>
        <span className="flex min-w-0 flex-col break-words text-body text-text-1">
          <span>{e.category ?? g.name}</span>
          {extra}
        </span>
        {e.won ? <Tag>{t("won")}</Tag> : <span />}
      </li>
    );
  };
  const group = (g: AwardGroup) => (
    <li key={g.code} className="flex min-w-0 flex-col rounded-md bg-surface-1 p-4 md:p-6">
      <div className="flex items-center gap-3">
        {/* The name is beside it: the mark says nothing. A long logo gets lower, not wider. */}
        {g.picture ? (
          <Mark src={g.picture.url} logoPath={null} logoTone={g.picture.tone} name={g.name} size="md" decorative className="max-w-24" />
        ) : (
          <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-3 text-body font-semibold text-text-1">
            {initial(g.name, locale)}
          </span>
        )}
        <div className="min-w-0">
          <h3 className="text-title text-text-1">
            {/* 44 tall on a phone without moving the line; the chevron says it goes somewhere, as a shelf's heading. */}
            <PlainLink href={awardHref(g)} className="group/award -my-3 inline-flex items-center gap-1 rounded-xs py-3 md:-my-1 md:py-1">
              <span>{g.name}</span>
              <ChevronRight aria-hidden className="size-5 shrink-0 text-text-2 transition-[translate,color] duration-fast ease-fast group-hover/award:translate-x-0.5 group-hover/award:text-text-1 rtl:group-hover/award:-translate-x-0.5" />
            </PlainLink>
          </h3>
          <p className="mt-1 text-body-s text-text-2">{count(g)}</p>
        </div>
      </div>
      <ul className="mt-3 flex flex-col">{g.entries.slice(0, LINES).map((e, i) => line(g, e, i))}</ul>
      {g.entries.length > LINES && (
        <details className="group/card">
          {toggle(t("showAll", { count: g.entries.length }), "card")}
          <ul className="flex flex-col">{g.entries.slice(LINES).map((e, i) => line(g, e, i + LINES))}</ul>
        </details>
      )}
    </li>
  );
  return (
    <section id="awards" aria-labelledby="awards-h" className="page-x scroll-mt-24">
      <h2 id="awards-h" className="mb-3 text-h2 text-text-1 md:mb-4">
        {t("title")}
      </h2>
      <ul className="grid items-start gap-4 lg:grid-cols-2">{awards.slice(0, GROUPS).map(group)}</ul>
      {awards.length > GROUPS && (
        <details className="group/all mt-2">
          {toggle(t("allAwards", { count: awards.length }), "all")}
          <ul className="mt-2 grid items-start gap-4 lg:grid-cols-2">{awards.slice(GROUPS).map(group)}</ul>
        </details>
      )}
    </section>
  );
}
