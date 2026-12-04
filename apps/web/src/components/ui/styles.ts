import { cn } from "./cn";

/*
 * Shared class strings of the primitives. A plain module (no "use client"), so server components can use them too.
 *
 * Focus. Most controls use the global `:focus-visible` ring from globals.css. These cover:
 * - a control whose hit area is larger than what you see (44 px on phones): the control hides its own ring and
 *   the visible part, a `group`/`peer` child, draws it;
 * - fields (inputs, select and combobox triggers): a 2 px --focus ring hugging the field instead of the offset one.
 * On a stage (over art) the ring also has the dark --focus-halo: globals.css for the global ring, here for the
 * child-drawn one — so a control that hides its own ring hides the halo too (`focus-visible:shadow-none`), or the hit
 * area stood as a dark box round the ring.
 */
export const groupFocusRing =
  "group-focus-visible:outline-(length:--focus-width) group-focus-visible:outline-focus group-focus-visible:outline-offset-2 in-[.stage]:group-focus-visible:shadow-(--focus-halo)";

export const peerFocusRing =
  "peer-focus-visible:outline-(length:--focus-width) peer-focus-visible:outline-focus peer-focus-visible:outline-offset-2 in-[.stage]:peer-focus-visible:shadow-(--focus-halo)";

export const fieldFocus = "focus-visible:outline-none focus:ring-2 focus:ring-focus";

/** The same for a field that is a button (Select, Combobox): only from the keyboard, a click opens its list. */
export const fieldFocusVisible = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus";

/** Fields: 44 px, 48 for forms on a phone (`lg`); on a TV always 48 (66 at its scale). */
export type FieldSize = "md" | "lg";
export const FIELD_HEIGHT: Record<FieldSize, string> = { md: "h-11 in-data-[tv=1]:h-12", lg: "h-12" };

/**
 * The box of every field: a veil of the text's colour with no border (a 2 px --danger ring with aria-invalid; pale when
 * disabled), 15 px text — 16 on a touch screen: iOS Safari zooms the page into a field of smaller text a finger taps
 * (seen on an iPhone) and leaves it zoomed. Only `text-body` grows; a field with its own size (a PIN's `text-h3`) keeps
 * it.
 */
export const fieldBox =
  "w-full rounded-sm bg-text-1/7 text-body pointer-coarse:[--type-body:1rem] text-text-1 placeholder:text-text-3 transition-[background-color,box-shadow] duration-fast ease-fast aria-invalid:ring-2 aria-invalid:ring-danger disabled:cursor-not-allowed disabled:bg-text-1/4 disabled:text-text-3";

/** Classes of a one-line text field. */
export const inputClass = cn(fieldBox, fieldFocus, "h-11 px-3");
