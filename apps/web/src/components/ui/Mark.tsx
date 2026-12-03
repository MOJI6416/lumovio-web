import type { LogoTone } from "@lumovio/contracts";
import { tmdbImage } from "@/lib/images";
import { cn } from "./cn";

/*
 * A studio's or a network's mark in place of its name, and a country's flag before its name. Both are plain markup —
 * no script — so they sit in server pages and client islands alike.
 */

/*
 * A colour logo in one colour: its dark parts as the mark (made for a light ground) or its light parts (made for a dark
 * one), white or black. A pixel keeps alpha by its lightness on a steep ramp — for the dark parts darker than 0.3 is all
 * mark and lighter than 0.7 none, for the light parts lighter than 0.8 all and darker than 0.4 none — so a logo's own
 * ground (white paper, a red plate) goes and its letters stay; a clear pixel stays clear. The theme picks the filter (globals.css, --mark-on-light /
 * --mark-on-dark).
 */
const DARK_PARTS = "-0.5315 -1.788 -0.1805 1.75 0";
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
export function Mark({ logoPath, logoTone, name, size, className, nameClassName, decorative, eager }: MarkProps) {
  const s = SIZES[size];
  const src = logoTone ? tmdbImage(logoPath, s.file) : null;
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

/** Countries with a flag in `public/flags` (ISO 3166-1, lower case; flag-icons, MIT). */
const FLAGS = new Set(
  "ad ae af ag ai al am ao aq ar as at au aw ax az ba bb bd be bf bg bh bi bj bl bm bn bo bq br bs bt bv bw by bz ca cc cd cf cg ch ci ck cl cm cn co cp cr cu cv cw cx cy cz de dg dj dk dm do dz ec ee eg eh er es et eu fi fj fk fm fo fr ga gb gd ge gf gg gh gi gl gm gn gp gq gr gs gt gu gw gy hk hm hn hr ht hu ic id ie il im in io iq ir is it je jm jo jp ke kg kh ki km kn kp kr kw ky kz la lb lc li lk lr ls lt lu lv ly ma mc md me mf mg mh mk ml mm mn mo mp mq mr ms mt mu mv mw mx my mz na nc ne nf ng ni nl no np nr nu nz om pa pe pf pg ph pk pl pm pn pr ps pt pw py qa re ro rs ru rw sa sb sc sd se sg sh si sj sk sl sm sn so sr ss st sv sx sy sz tc td tf tg th tj tk tl tm tn to tr tt tv tw tz ua ug um us uy uz va vc ve vg vi vn vu wf ws xk ye yt za zm zw".split(
    " ",
  ),
);

/**
 * A country's flag: a 16 px circle with a hairline, before its name (decoration — the name is beside it). A country
 * that has none (one that no longer exists) shows nothing.
 */
export function Flag({ code, className }: { code: string; className?: string }) {
  const c = code.toLowerCase();
  if (!FLAGS.has(c)) return null;
  return <img src={`/flags/${c}.webp`} alt="" width={16} height={16} loading="lazy" decoding="async" className={cn("size-4 shrink-0 rounded-full object-cover ring-1 ring-line-2", className)} />;
}
