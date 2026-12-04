/*
 * Countries TMDB and IMDb still name that no longer exist. `Intl` has no name of its own for them: it calls the Soviet
 * Union Russia and Yugoslavia Serbia, and gives Czechoslovakia's and East Germany's codes back as they are.
 */

/** Their names in the site's languages. */
export const FORMER_COUNTRIES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  SU: { en: "Soviet Union", uk: "СРСР", ru: "СССР", de: "Sowjetunion", es: "Unión Soviética", fr: "Union soviétique", "pt-BR": "União Soviética", it: "Unione Sovietica", pl: "ZSRR", tr: "Sovyetler Birliği" },
  XC: { en: "Czechoslovakia", uk: "Чехословаччина", ru: "Чехословакия", de: "Tschechoslowakei", es: "Checoslovaquia", fr: "Tchécoslovaquie", "pt-BR": "Tchecoslováquia", it: "Cecoslovacchia", pl: "Czechosłowacja", tr: "Çekoslovakya" },
  YU: { en: "Yugoslavia", uk: "Югославія", ru: "Югославия", de: "Jugoslawien", es: "Yugoslavia", fr: "Yougoslavie", "pt-BR": "Iugoslávia", it: "Jugoslavia", pl: "Jugosławia", tr: "Yugoslavya" },
  XG: { en: "East Germany", uk: "НДР", ru: "ГДР", de: "DDR", es: "Alemania Oriental", fr: "Allemagne de l'Est", "pt-BR": "Alemanha Oriental", it: "Germania Est", pl: "NRD", tr: "Doğu Almanya" },
};

const regionNames = new Map<string, Intl.DisplayNames>();

/** A country's name in a site language; null when neither `Intl` nor the former countries know the code. */
export function countryName(code: string, lang: string): string | null {
  const former = FORMER_COUNTRIES[code];
  if (former) return former[lang] ?? former.en!;
  // Two letters, not a user-assigned code (AA, QM–QZ, XA–XZ but Kosovo, ZZ: ICU names some of them, «Pseudo-Accents»).
  if (!/^[A-Z]{2}$/.test(code) || /^(AA|Q[M-Z]|X[A-JL-Z]|ZZ)$/.test(code)) return null;
  let names = regionNames.get(lang);
  if (!names) {
    names = new Intl.DisplayNames([lang], { type: "region", fallback: "none" });
    regionNames.set(lang, names);
  }
  try {
    const name = names.of(code);
    // An unknown code: no name, its code back, or the name of «unknown region» (ZZ).
    return name && name !== code && name !== names.of("ZZ") ? name : null;
  } catch {
    return null;
  }
}
