"use client";

import type { MoreBy, TitleFranchise, TitleSummary } from "@lumovio/contracts";
import { useLocale, useTranslations } from "next-intl";
import { PosterCard } from "@/components/media/PosterCard";
import { Row } from "@/components/media/Row";
import { withNameLang } from "@/components/media/recommendation-copy";
import { collectionHref } from "@/lib/hub-href";
import { FranchiseBanner } from "./FranchiseBanner";
import { SeriesBanner } from "./SeriesBanner";

/** How titles are linked, each said under the card of the linked one. */
const RELATION_WORDS = new Set(["sequel", "prequel", "spin_off", "side_story", "alternative", "summary", "parent"]);

/** Fewer cards than this aren't a shelf of their own: they lead "More like this" instead. */
const SHELF_MIN = 3;
/** A film series keeps its shelf — the way to its page — from two other parts: a trilogy has one. */
const SERIES_MIN = 2;

/**
 * "More like this" on the title page (shelves, not grids):
 * the film series the title belongs to — a banner (SeriesBanner) named without TMDB's "(Collection)", its parts around
 * this one and the way to the series' page; a franchise or universe it is in takes the banner instead (FranchiseBanner),
 * and the series' parts it doesn't show lead "More like this" — then what is
 * like it in the same form, then in another form, then the director's (a series': its creator's) other titles. Each is a
 * shelf of PosterCards; one with fewer than three cards doesn't stand alone: the collection's parts lead "More like
 * this" (as on the TV), another form's follow it. A title shows once: "More by" leaves out what the shelves above show.
 * What each shelf is stays for a screen reader (Row's `note`).
 */
export function RelatedShelves({
  collection,
  franchise,
  relations: allRelations = [],
  related: allRelated,
  relatedOther: allOther,
  moreBy,
}: {
  /** `parts` — the other parts; `all` — every part in order, this one (`currentId`) too. */
  collection: { name: string; code?: string; parts: TitleSummary[]; all: TitleSummary[]; currentId: string; backdropPath: string | null } | null;
  /** The franchise or universe the title is in, with the parts around it (this one too). */
  franchise?: { data: TitleFranchise; currentId: string } | null;
  /** Linked titles (a sequel, a spin-off, another version) and how each is linked. */
  relations?: (TitleSummary & { relation: string })[];
  related: TitleSummary[];
  relatedOther: TitleSummary[];
  moreBy?: MoreBy | null;
}) {
  const t = useTranslations("title");
  const locale = useLocale();
  const inFranchise = new Set(franchise?.data.parts.map((p) => p.id) ?? []);
  const parts = (collection?.parts ?? []).filter((p) => !inFranchise.has(p.id));
  // Each title once: the franchise's and the series' parts first, then the linked titles, then what is like it.
  const inSeries = new Set([...inFranchise, ...parts.map((p) => p.id)]);
  const relations = allRelations.filter((r) => !inSeries.has(r.id));
  const linked = new Set([...inSeries, ...relations.map((r) => r.id)]);
  const related = allRelated.filter((r) => !linked.has(r.id));
  const relatedOther = allOther.filter((r) => !linked.has(r.id));
  const ownCollection = !franchise && parts.length >= SERIES_MIN;
  const ownRelations = relations.length >= SHELF_MIN;
  const ownOther = relatedOther.length >= SHELF_MIN;
  const like = [...(ownCollection ? [] : parts), ...(ownRelations ? [] : relations), ...related, ...(ownOther ? [] : relatedOther)];
  const above = new Set([...inSeries, ...[...relations, ...related, ...relatedOther].map((p) => p.id)]);
  const relationWord = (r: string) => (RELATION_WORDS.has(r) ? t(`relation.${r}` as "relation.sequel") : null);
  const byPerson = moreBy ? moreBy.items.filter((p) => !above.has(p.id)) : [];
  return (
    <div className="flex flex-col gap-8 md:gap-12">
      {franchise && <FranchiseBanner franchise={franchise.data} currentId={franchise.currentId} />}
      {collection && ownCollection && (
        <SeriesBanner
          name={collection.name}
          href={collection.code ? collectionHref({ code: collection.code, name: collection.name }) : null}
          backdropPath={collection.backdropPath}
          parts={collection.all}
          currentId={collection.currentId}
        />
      )}
      {ownRelations && (
        <Row id="linked" title={t("linked")}>
          {relations.map((p) => (
            <PosterCard key={p.id} title={p} subtitle={relationWord(p.relation) ?? undefined} />
          ))}
        </Row>
      )}
      {like.length > 0 && (
        <Row id="related" title={t("related")} note={t("relatedSameNote")}>
          {like.map((p) => (
            <PosterCard key={p.id} title={p} />
          ))}
        </Row>
      )}
      {ownOther && (
        <Row id="related-other" title={t("relatedOther")} note={t("relatedOtherNote")}>
          {relatedOther.map((p) => (
            <PosterCard key={p.id} title={p} />
          ))}
        </Row>
      )}
      {moreBy && byPerson.length >= SHELF_MIN && (
        <Row
          id="more-by"
          title={t(moreBy.person.role === "director" ? "moreByDirector" : "moreByCreator", { name: moreBy.person.name })}
          // A name TMDB has only in Latin letters on a ru/uk page is marked with its language.
          heading={withNameLang(t(moreBy.person.role === "director" ? "moreByDirector" : "moreByCreator", { name: moreBy.person.name }), moreBy.person.name, locale)}
          note={t(moreBy.person.role === "director" ? "moreByDirectorNote" : "moreByCreatorNote", { name: moreBy.person.name })}
        >
          {byPerson.map((p) => (
            <PosterCard key={p.id} title={p} />
          ))}
        </Row>
      )}
    </div>
  );
}
