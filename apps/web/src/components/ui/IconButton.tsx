"use client";

import type { LucideIcon } from "lucide-react";
import { type ButtonHTMLAttributes, type ComponentType, forwardRef } from "react";
import { cn } from "./cn";
import { groupFocusRing } from "./styles";
import { Tooltip } from "./Tooltip";

/** `primary` — the one main control of a remote (play/pause of a viewing on the TV). */
export type IconButtonVariant = "ghost" | "secondary" | "stage" | "primary";
/** `xl` 64 — that main control, beside `lg` 48 circles. */
export type IconButtonSize = "sm" | "md" | "lg" | "xl";

// Glass as Button's secondary (a veil of the text's colour, blurring the art under it on a stage only); a disabled
// circle is pale (veil 6 %, --text-3) rather than see-through.
const GLASS = "in-[.stage]:backdrop-blur-xl in-[.stage]:backdrop-saturate-180 in-data-[tv=1]:backdrop-blur-none";
const VARIANTS: Record<IconButtonVariant, string> = {
  ghost: "text-text-1 group-hover:group-enabled:bg-text-1/8 group-active:group-enabled:bg-text-1/14 group-disabled:text-text-3",
  primary:
    "bg-text-1 text-bg group-hover:group-enabled:shadow-lift group-disabled:bg-text-1/6 group-disabled:text-text-3",
  secondary: `bg-(--glass) text-text-1 group-hover:group-enabled:bg-(--glass-hover) group-active:group-enabled:bg-(--glass-press) group-disabled:bg-text-1/6 group-disabled:text-text-3 ${GLASS}`,
  // Over artwork and video: the stage's values in either theme, a dark veil and blur (none on TV) — a light veil left
  // a white icon under 3:1 over a light frame.
  stage:
    "stage bg-stage/45 text-text-1 backdrop-blur-md group-hover:group-enabled:bg-stage/65 group-focus-visible:shadow-(--focus-halo) group-disabled:text-text-3 in-data-[tv=1]:backdrop-blur-none",
};

// Pressed (a toggle that is on): filled with the text's colour, the icon in the page's — white on dark, black on
// light, and white over the art.
const PRESSED: Record<IconButtonVariant, string> = {
  ghost: "bg-text-1 text-bg group-hover:group-enabled:bg-text-1/85",
  primary: "bg-text-1 text-bg group-hover:group-enabled:bg-text-1/85",
  secondary: "bg-text-1 text-bg group-hover:group-enabled:bg-text-1/85",
  // `.stage` sets the text colour itself (globals.css), so the dark icon needs `!` (as Button's on-art primary).
  stage: "stage bg-text-1 text-bg! group-hover:group-enabled:bg-text-1/85 group-focus-visible:shadow-(--focus-halo)",
};

// The button is the hit area: at least 44 px on a phone around the visible circle (36 / 44 / 52). On a TV every size
// but xl is 48 (66 px at the TV's scale; a remote's target is 64) — callers don't pass it.
const TV = "in-data-[tv=1]:size-12";
const BOX: Record<IconButtonSize, string> = { sm: `size-9 max-sm:size-11 ${TV}`, md: `size-11 ${TV}`, lg: `size-13 ${TV}`, xl: "size-16" };
const CIRCLE: Record<IconButtonSize, string> = { sm: `size-9 ${TV}`, md: `size-11 ${TV}`, lg: `size-13 ${TV}`, xl: "size-16" };
const ICON: Record<IconButtonSize, string> = { sm: "size-4 in-data-[tv=1]:size-6", md: "size-5 in-data-[tv=1]:size-6", lg: "size-6", xl: "size-7" };

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "aria-label"> {
  /** A Lucide icon, or a mark drawn the same way (ui/BrandMotion's ActionMark after a confirmed toggle). */
  icon: LucideIcon | ComponentType<{ className?: string }>;
  /** The accessible name and the hint; required — an icon alone names nothing. */
  label: string;
  variant?: IconButtonVariant;
  size?: IconButtonSize;
  /**
   * A toggle ("Watched", "Like"): its state as `aria-pressed`, drawn filled while on. The label names the action
   * and stays the same in both states; leave it out for a button that only acts.
   */
  pressed?: boolean;
}

/**
 * A round icon-only button — only for the universal icons: close, back, search, more,
 * scroll arrows, player controls, clear a field. Everything else gets a labelled Button.
 */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon: Icon, label, variant = "ghost", size = "md", pressed, className, type = "button", ...rest },
  ref,
) {
  return (
    // The hint is ui/Tooltip: after 400 ms of hover or on keyboard focus only (not after a click, not when a
    // dialog opens with this button focused); the name stays in aria-label.
    <Tooltip label={label}>
      <button
        ref={ref}
        type={type}
        aria-label={label}
        aria-pressed={pressed}
        className={cn(
          "group relative inline-grid shrink-0 select-none place-items-center rounded-full focus-visible:outline-none focus-visible:shadow-none",
          BOX[size],
          className,
        )}
        {...rest}
      >
        <span
          aria-hidden
          className={cn(
            "grid place-items-center rounded-full transition-[background-color,color,box-shadow,scale] duration-fast ease-fast group-active:group-enabled:scale-96",
            groupFocusRing,
            CIRCLE[size],
            pressed ? PRESSED[variant] : VARIANTS[variant],
          )}
        >
          <Icon className={ICON[size]} />
        </span>
      </button>
    </Tooltip>
  );
});
