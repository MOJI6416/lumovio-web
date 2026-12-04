"use client";

import { ChevronRight, type LucideIcon, X } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { type ButtonHTMLAttributes, forwardRef, type ReactNode } from "react";
import { Link as IntlLink } from "@/i18n/navigation";
import { cn } from "./cn";
import { groupFocusRing } from "./styles";

export interface FilterChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  /** On = the condition is applied (`aria-pressed`). */
  selected: boolean;
  children: ReactNode;
  /** Matches with this condition, shown as a "· 5" suffix. */
  count?: number;
  icon?: LucideIcon;
}

/**
 * A filter chip: turns one condition on or off. Not a tab and not a navigation link.
 * The button is the hit area (at least 44 × 44 on a phone — a short label such as «Усі» is narrower than that);
 * the pill inside is 36 px: a veil of the text's colour with no border, the selection colours when on.
 */
export const FilterChip = forwardRef<HTMLButtonElement, FilterChipProps>(function FilterChip(
  { selected, children, count, icon: Icon, className, type = "button", ...rest },
  ref,
) {
  const format = useFormatter();
  return (
    <button
      ref={ref}
      type={type}
      aria-pressed={selected}
      className={cn(
        "group inline-flex shrink-0 select-none items-center justify-center focus-visible:outline-none focus-visible:shadow-none max-sm:min-h-11 max-sm:min-w-11",
        className,
      )}
      {...rest}
    >
      <span
        className={cn(
          "inline-flex h-9 items-center gap-1 whitespace-nowrap rounded-full px-3.5 text-body-s font-semibold transition-colors duration-base ease-base",
          groupFocusRing,
          selected
            ? "bg-selected-bg text-selected-fg group-disabled:bg-text-1/16 group-disabled:text-text-2"
            : "bg-text-1/7 text-text-1 group-hover:group-enabled:bg-text-1/12 group-disabled:bg-text-1/4 group-disabled:text-text-3",
        )}
      >
        {Icon && <Icon aria-hidden className="me-1 size-4 shrink-0" />}
        {children}
        {count != null && <span className={cn("tabular-nums", !selected && "text-text-2")}>· {format.number(count)}</span>}
      </span>
    </button>
  );
});

/**
 * A link of the pill family: where a row of pills also leads to a page — a catalog
 * section's "All films ›" beside its genres pill. FilterChip's look at rest and a chevron that says it goes somewhere;
 * a link, never `aria-pressed`. 44 tall on a phone, as FilterChip.
 */
export function LinkChip({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  return (
    <IntlLink
      href={href}
      className={cn("group inline-flex shrink-0 select-none items-center justify-center focus-visible:outline-none focus-visible:shadow-none max-sm:min-h-11", className)}
    >
      <span
        className={cn(
          "inline-flex h-9 items-center gap-1 whitespace-nowrap rounded-full bg-text-1/7 ps-3.5 pe-2.5 text-body-s font-semibold text-text-1 transition-colors duration-base ease-base group-hover:bg-text-1/12",
          groupFocusRing,
        )}
      >
        {children}
        <ChevronRight aria-hidden className="size-4 shrink-0 text-text-2" />
      </span>
    </IntlLink>
  );
}

export interface InputChipProps {
  /** What the chip stands for; also names its remove button ("Remove «Horror»"). */
  label: string;
  onRemove: () => void;
  /** Before the label, a picture of what it stands for (24 px): a studio's mark. */
  lead?: ReactNode;
  disabled?: boolean;
  className?: string;
}

/** A condition or a choice that can be taken away with its ×: AI search terms, studios. */
export function InputChip({ label, onRemove, lead, disabled, className }: InputChipProps) {
  const t = useTranslations("ui");
  return (
    <span
      className={cn(
        "inline-flex h-9 max-w-full shrink-0 items-center gap-1 rounded-full bg-text-1/7 ps-3.5 pe-1 text-body-s font-semibold text-text-1",
        lead && "ps-1.5 gap-1.5",
        disabled && "bg-text-1/4 text-text-3",
        className,
      )}
    >
      {lead}
      <span className="truncate">{label}</span>
      <button
        type="button"
        aria-label={t("removeItem", { item: label })}
        disabled={disabled}
        onClick={onRemove}
        // 28 px box in the 36 px pill, 44 on a phone (its extra height overlaps the pill's edge, not the layout).
        className="group inline-grid size-7 shrink-0 place-items-center rounded-full focus-visible:outline-none focus-visible:shadow-none max-sm:-my-1 max-sm:size-11"
      >
        <span
          aria-hidden
          className={cn(
            "grid size-5 place-items-center rounded-full bg-text-1/12 text-text-2 transition-colors duration-fast ease-fast group-hover:group-enabled:bg-text-1/20 group-hover:group-enabled:text-text-1",
            groupFocusRing,
          )}
        >
          <X className="size-3" />
        </span>
      </button>
    </span>
  );
}
