import type { LogoTone } from "@lumovio/contracts";
import { tmdbImage } from "@/lib/images";
import { cn } from "./cn";

/*
 * A studio's, a network's or an award's mark in place of its name (a country's flag is ui/Flag.tsx). Plain markup — no
 * script — so it sits in server pages and client islands alike.
 */

/*
 * A colour logo in one colour: all but its near-white parts as the mark (made for a light ground) or its light parts
 * (made for a dark one), white or black. A pixel keeps alpha by its lightness on a steep ramp — for a light ground
 * darker than 0.6 is all mark and lighter than 0.85 none, so its colours (a blue, a teal, an orange) stay whole and only
 * white paper and white letters go; for the light parts lighter than 0.8 all and darker than 0.4 none, so a red plate
 * goes and its letters stay. A clear pixel stays clear. The theme picks the filter (globals.css, --mark-on-light /
 * --mark-on-dark).
 */
const DARK_PARTS = "-0.8504 -2.8608 -0.2888 3.4 0";
const LIGHT_PARTS = "0.5315 1.788 0.1805 2.5 -3.5";
const ink = (c: 0 | 1, alpha: string) => `0 0 0 0 ${c} 0 0 0 0 ${c} 0 0 0 0 ${c} ${alpha}`;

/** The filters the marks use, once in the page (the root layout). */
export function MarkFilters() {
  return (
    <svg aria-hidden width="0" height="0" className="absolute size-0 overflow-hidden">
      <defs>
        {(
          [
            ["mark-dark-parts-white", ink(1, DARK_PARTS)],
            ["mark-dark-parts-black", ink(0, DARK_PARTS)],
            ["mark-light-parts-white", ink(1, LIGHT_PARTS)],
            ["mark-light-parts-black", ink(0, LIGHT_PARTS)],
          ] as const
        ).map(([id, values]) => (
          <filter key={id} id={id} colorInterpolationFilters="sRGB">
            <feColorMatrix type="matrix" values={values} />
          </filter>
        ))}
      </defs>
    </svg>
  );
}

/**
 * The mark's height (its width follows the logo, up to a cap: a long one gets lower, not wider) and the copy it loads:
 * `sm` 20 px — rows of a list; `md` 28 — the title's details; `lg` 40 (32 on a phone) — a page's header; `xl` 56 — over
 * a 16:9 tile.
 */
export type MarkSize = "sm" | "md" | "lg" | "xl";

const SIZES: Record<MarkSize, { box: string; file: string }> = {
  sm: { box: "h-5 max-w-24", file: "w185" },
  md: { box: "h-7 max-w-36", file: "w300" },
  lg: { box: "h-8 max-w-48 md:h-10 md:max-w-56", file: "w500" },
  xl: { box: "h-14 max-w-[60%]", file: "w500" },
};

export interface MarkProps {
  /** The logo as API answers carry it; without it, or without a known tone, the name is shown in words. */
  logoPath: string | null | undefined;
  logoTone: LogoTone | null | undefined;
  /** Lumovio's own copy of the picture (an award's), in place of a source's logo. */
  src?: string;
  /** Its name: the picture's text, and the words shown without one. */
  name: string;
  size: MarkSize;
  className?: string;
  /** The words' look where there is no mark (the place's own text style). */
  nameClassName?: string;
  /** The name is said beside it (a page's heading): the picture says nothing. */
  decorative?: boolean;
  /** In the first screen: loaded at once. */
  eager?: boolean;
}

/**
 * The logo in the text's one colour (white on dark and on a stage, black on light), by how it is drawn: a one-colour
 * logo's shape; a colour one's dark parts or light parts. Without a logo or a known tone: the name.
 */
export function Mark({ logoPath, logoTone, src: own, name, size, className, nameClassName, decorative, eager }: MarkProps) {
  const s = SIZES[size];
  const src = logoTone ? (own ?? tmdbImage(logoPath, s.file)) : null;
  if (!src) return decorative ? null : <span className={nameClassName}>{name}</span>;
  return (
    <img
      src={src}
      alt={decorative ? "" : name}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      className={cn("mark w-auto shrink-0 object-contain", `mark-${logoTone}`, s.box, className)}
    />
  );
}
