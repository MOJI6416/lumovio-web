import { cn } from "./cn";

// A button's classes apart from the Button component, so a server page that only styles a link (the 404, maintenance)
// doesn't import lucide-react's client Icon through Button's spinner — that alone gave the maintenance page 172 KB of JS.

/** One `primary` per area; `danger` only confirms a deletion in a dialog. */
export type ButtonVariant = "primary" | "secondary" | "tertiary" | "danger" | "danger-tertiary";
export type ButtonSize = "sm" | "md" | "lg";
/**
 * `stacked`: below md the icon (24) stands over a 12 px caption, without the fill and border — one of a row of
 * labelled actions sharing the width (the title's Watchlist · Rate · More); from md it is the plain button.
 */
export type ButtonLayout = "inline" | "stacked";

// Roles only, so the colours follow the theme and `.stage`: primary is white on dark and black on light; the others
// are a veil of the text's colour with no border (the frosted glass of the tab bar and menus; --glass, dark straight
// over video), blurring the art under it on a stage only — over a flat page the blur shows nothing and costs a layer
// per button; never on a TV.
// Disabled is pale, not see-through: the veil at 6 % and --text-3. A busy button is disabled too but keeps its colours
// (`aria-busy`). The confirming `danger` is one deep red with white text in both themes (4.9:1).
export const GLASS = "in-[.stage]:backdrop-blur-xl in-[.stage]:backdrop-saturate-180 in-data-[tv=1]:backdrop-blur-none";
const PALE = "disabled:not-aria-busy:bg-text-1/6 disabled:not-aria-busy:text-text-3 disabled:shadow-none";
const PALE_TEXT = "disabled:not-aria-busy:text-text-3";
const VARIANTS: Record<ButtonVariant, string> = {
  primary: `bg-text-1 text-bg hover:not-disabled:shadow-lift active:not-disabled:opacity-86 ${PALE}`,
  secondary: `bg-(--glass) text-text-1 hover:not-disabled:bg-(--glass-hover) active:not-disabled:bg-(--glass-press) ${GLASS} ${PALE}`,
  tertiary: `text-text-1 hover:not-disabled:bg-text-1/8 active:not-disabled:bg-text-1/14 ${PALE_TEXT}`,
  danger: `bg-danger-fill text-on-danger hover:not-disabled:bg-danger-fill/88 ${PALE}`,
  "danger-tertiary": `text-danger hover:not-disabled:bg-danger-soft active:not-disabled:bg-danger/20 ${PALE_TEXT}`,
};

// sm 36 (dense desktop panels only; 44 on a phone), md 44, lg 52. On a TV every size is 48 rem-px (66 at the TV's
// scale: a remote's target is 64, text at least body) — callers don't pass it.
const TV_LG = "in-data-[tv=1]:h-12 in-data-[tv=1]:min-w-12 in-data-[tv=1]:px-6 in-data-[tv=1]:text-body";
const SIZES: Record<ButtonSize, string> = {
  sm: `h-9 px-3.5 text-body-s max-sm:h-11 max-sm:min-w-11 [&_svg:not([class*=size-])]:size-4 ${TV_LG}`,
  md: `h-11 min-w-11 px-5 text-body [&_svg:not([class*=size-])]:size-5 ${TV_LG}`,
  lg: `h-13 min-w-13 px-6.5 text-body-l [&_svg:not([class*=size-])]:size-5 ${TV_LG}`,
};

export const ICON_SIZE: Record<ButtonSize, string> = { sm: "size-4 in-data-[tv=1]:size-5", md: "size-5", lg: "size-5" };

const LAYOUTS: Record<ButtonLayout, string> = {
  inline: "",
  stacked:
    "max-md:h-auto max-md:min-h-14 max-md:min-w-0 max-md:flex-1 max-md:basis-0 max-md:flex-col max-md:gap-1 max-md:whitespace-normal max-md:bg-transparent max-md:shadow-none max-md:backdrop-blur-none max-md:px-1 max-md:py-1.5 max-md:text-caption max-md:leading-tight max-md:[&_svg]:size-6",
};

const BASE =
  "relative inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold transition-[background-color,color,box-shadow,opacity,scale] duration-fast ease-fast active:not-disabled:scale-96 [&_svg]:shrink-0";

/**
 * Classes of a button, for links that look like one (`<Link className={buttonClass("secondary")}>`). `extra` is for
 * placement only (margins, width, `grow`); colour and size come from the variant and size.
 */
export function buttonClass(
  variant: ButtonVariant = "primary",
  size: ButtonSize = "md",
  extra?: string,
  layout: ButtonLayout = "inline",
) {
  return cn(BASE, VARIANTS[variant], SIZES[size], LAYOUTS[layout], extra);
}
