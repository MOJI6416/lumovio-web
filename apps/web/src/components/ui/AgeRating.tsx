"use client";

import { useLocale, useTranslations } from "next-intl";
import { cn } from "./cn";

/** A country's name in the page's language. */
function countryName(code: string, locale: string): string {
  try {
    return new Intl.DisplayNames([locale], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/**
 * An age rating ("16+", "PG-13"); screen readers hear "Age rating 16+". Another country's label (none in the profile's
 * country) carries that country's code before it, "US PG-13", and its name for screen readers.
 */
export function AgeRating({ rating, country, className }: { rating: string; country?: string | null; className?: string }) {
  const t = useTranslations("ui");
  const locale = useLocale();
  const name = country ? countryName(country, locale) : null;
  return (
    <span
      className={cn(
        "inline-flex h-5.5 shrink-0 items-center gap-1 whitespace-nowrap rounded-xs border border-line-2 px-1.5 text-caption font-bold text-text-1",
        className,
      )}
    >
      <span className="sr-only">{name ? t("ageRatingIn", { country: name }) : t("ageRating")} </span>
      {country && (
        <span aria-hidden className="font-semibold text-text-2">
          {country}
        </span>
      )}
      {rating}
    </span>
  );
}
