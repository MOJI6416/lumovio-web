import { type LandingTagValues, landingKey, landingTags } from "@lumovio/contracts/landing-tags";
import { background } from "./optional";

/**
 * Where a visit came from: a page opened by a link with source tags (`utm_source`, `utm_medium`, `utm_campaign`, or a
 * bare `ref`) is counted once per tab and tags, with nothing about who; the browser keeps its first such landing for
 * 30 days, and an account made after it claims it once, in its first day. Nothing is sent or kept when the browser asks
 * not to be tracked (Do Not Track, Global Privacy Control).
 */
const KEPT = "lumovio.landing";
const COUNTED = "lumovio.landing.counted";
const KEEP_MS = 30 * 86_400_000;
/** An account older than this claims nothing (the API asks for its first day; a device's clock may be off). */
const NEW_ACCOUNT_MS = 2 * 86_400_000;

type Kept = LandingTagValues & { at: number };

const optedOut = () =>
  typeof navigator === "undefined" || navigator.doNotTrack === "1" || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;

function kept(now: number): Kept | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEPT) ?? "null") as Kept | null;
    return v && typeof v.source === "string" && typeof v.at === "number" && v.at <= now && now - v.at < KEEP_MS ? v : null;
  } catch {
    return null;
  }
}

function forget() {
  try {
    localStorage.removeItem(KEPT);
  } catch {
    // Without storage nothing was kept.
  }
}

/** This page's tags, if it has any: counted once per tab, and kept as the first landing unless one is kept already. */
export function noteLanding(search: string, now = Date.now()) {
  if (optedOut()) return;
  const tags = landingTags(new URLSearchParams(search));
  if (!tags) return;
  try {
    if (sessionStorage.getItem(COUNTED) === landingKey(tags)) return;
    sessionStorage.setItem(COUNTED, landingKey(tags));
  } catch {
    // Without storage a reload counts again.
  }
  background(fetch("/api/landing", { method: "POST", body: JSON.stringify(tags), headers: { "content-type": "application/json" }, credentials: "omit", keepalive: true }));
  if (kept(now)) return;
  try {
    localStorage.setItem(KEPT, JSON.stringify({ ...tags, at: now } satisfies Kept));
  } catch {
    // Without storage the landing is counted, not kept.
  }
}

/** A signed-in account claims the kept landing if it's new; tried once, the landing is forgotten either way. */
export function claimLanding(accountCreatedAt: string, now = Date.now()) {
  const k = kept(now);
  if (!k || optedOut()) return forget();
  if (now - Date.parse(accountCreatedAt) > NEW_ACCOUNT_MS) return forget();
  const body = { source: k.source, medium: k.medium, campaign: k.campaign, ref: k.ref, ago: now - k.at };
  background(
    fetch("/api/me/landing", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" }, credentials: "include" }).then((r) => {
      // A server that didn't answer keeps it for the next page; any answer, kept or not, ends it.
      if (r.status < 500) forget();
    }),
  );
}
