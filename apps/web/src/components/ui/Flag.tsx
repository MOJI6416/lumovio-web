import { cn } from "./cn";

/*
 * A country's flag before its name, kept apart from the marks: its list of countries stays out of the pages that show
 * marks only. Plain markup — no script — so it sits in server pages and client islands alike.
 */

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
