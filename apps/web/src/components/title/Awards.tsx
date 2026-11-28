import type { AwardGroup } from "@lumovio/contracts";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Tag } from "@/components/ui/Badge";
import { Link } from "@/components/ui/Link";
import { personHref, titleHref } from "@/lib/slug";

/** Awards shown before «Show all», and lines of an award before its own. */
const GROUPS = 4;
const LINES = 4;

// A native disclosure: no script, the rest under it, 44 px tall on a phone.
const SUMMARY = "inline-flex min-h-11 cursor-pointer list-none items-center text-body-s text-text-2 hover:text-text-1 md:min-h-8 [&::-webkit-details-marker]:hidden";

/**
 * «Awards» of a title or a person: each award (the Academy Awards) with how many it won of how many nominations, then
 * its lines — the year, the category («For best sound»), «Won» on a win, and who was nominated with the title for it
 * (on a title's page) or the work it was for (on a person's). The most won first; past a few, «Show all». No awards, no
 * section. No client code.
 */
export async function Awards({ awards, of }: { awards: AwardGroup[] | undefined; of: "title" | "person" }) {
  if (!awards?.length) return null;
  const t = await getTranslations("awards");
  const count = (g: AwardGroup) => [g.wins > 0 ? t("wins", { count: g.wins }) : null, t("nominations", { count: g.nominations })].filter(Boolean).join(" · ");
  const line = (g: AwardGroup, e: AwardGroup["entries"][number], i: number) => {
    const extra: ReactNode =
      of === "title" && e.people?.length ? (
        <span className="text-body-s text-text-2">
          {e.people.map((p, k) => (
            <span key={p.code}>
              <Link href={personHref({ code: p.code, id: 0 })} className="inline-flex min-h-11 items-center md:min-h-6">
                {p.name}
              </Link>
              {k < e.people!.length - 1 && ", "}
            </span>
          ))}
        </span>
      ) : of === "person" && e.title ? (
        <span className="text-body-s text-text-2">
          <Link href={titleHref({ code: e.title.code, kind: e.title.kind, tmdbId: 0 }, e.title.name)} className="inline-flex min-h-11 items-center md:min-h-6">
            {e.title.name}
          </Link>
        </span>
      ) : null;
    return (
      <li key={`${e.year}-${e.category ?? ""}-${i}`} className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto] items-start gap-x-3 border-b border-line py-2.5 md:grid-cols-[4.5rem_minmax(0,1fr)_auto]">
        <span className="text-body-s text-text-2 tabular-nums">{e.year}</span>
        <span className="flex min-w-0 flex-col break-words text-body text-text-1">
          <span>{e.category ?? g.name}</span>
          {extra}
        </span>
        {e.won ? <Tag>{t("won")}</Tag> : <span />}
      </li>
    );
  };
  const group = (g: AwardGroup) => (
    <li key={g.code} className="min-w-0">
      <h3 className="text-h3 text-text-1">{g.name}</h3>
      <p className="mt-0.5 text-body-s text-text-2">{count(g)}</p>
      <ul className="mt-2 flex flex-col">{g.entries.slice(0, LINES).map((e, i) => line(g, e, i))}</ul>
      {g.entries.length > LINES && (
        <details>
          <summary className={SUMMARY}>{t("showAll", { count: g.entries.length })}</summary>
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
      <ul className="grid gap-x-10 gap-y-8 lg:grid-cols-2">{awards.slice(0, GROUPS).map(group)}</ul>
      {awards.length > GROUPS && (
        <details className="mt-4">
          <summary className={SUMMARY}>{t("allAwards", { count: awards.length })}</summary>
          <ul className="mt-4 grid gap-x-10 gap-y-8 lg:grid-cols-2">{awards.slice(GROUPS).map(group)}</ul>
        </details>
      )}
    </section>
  );
}
