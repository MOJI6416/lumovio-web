/*
 * A path whose percent-escapes aren't UTF-8 — `%F1%E5%F0`, a Cyrillic link typed in a single-byte code page (cp1251) —
 * can't be read by Next's routing: it decodes a dynamic route's params from the address as asked, even after the
 * proxy rewrites it, and fails with a 500. Such a path is answered before routing: a title's, person's or player's
 * address keeps its meaning without the name after its id or code and moves there for good (the page then moves it on
 * to its canonical name); anything else is a malformed request.
 */

/** A title's, person's or player's address up to its id or code — the name after it dropped. */
const NAMED = /^(\/(?:title|person|watch)\/(?:(?:movie|tv)\/)?[0-9a-z]+)-[^/]*\/?$/;

const decodes = (s: string) => {
  try {
    decodeURIComponent(s);
    return true;
  } catch {
    return false;
  }
};

/**
 * What a path that doesn't decode is answered with: `{ to }` — the same address without its name (the locale and
 * `/tvui` kept) — or `"bad"` (400). Null when the path decodes.
 */
export function malformedPath(pathname: string, locales: readonly string[]): { to: string } | "bad" | null {
  if (decodes(pathname)) return null;
  const prefix = pathname.split("/")[1] ?? "";
  const locale = locales.includes(prefix) ? `/${prefix}` : "";
  let rest = pathname.slice(locale.length) || "/";
  const tvui = rest === "/tvui" || rest.startsWith("/tvui/") ? "/tvui" : "";
  rest = rest.slice(tvui.length) || "/";
  const m = NAMED.exec(rest);
  return m && decodes(m[1]!) ? { to: `${locale}${tvui}${m[1]}` } : "bad";
}
