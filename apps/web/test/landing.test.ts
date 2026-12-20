import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { claimLanding, noteLanding } from "../src/lib/landing";

/*
 * A visit by a tagged link: counted once per tab, the first one kept for 30 days, claimed by a new account once.
 * The browser's storage, its privacy signals and fetch are fakes.
 */

const storage = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
};
let local: ReturnType<typeof storage>;
let session: ReturnType<typeof storage>;
let sent: { url: string; body: Record<string, unknown> }[];
let status: number;
const NOW = Date.parse("2026-12-20T10:00:00Z");

beforeEach(() => {
  local = storage();
  session = storage();
  sent = [];
  status = 200;
  vi.stubGlobal("localStorage", local);
  vi.stubGlobal("sessionStorage", session);
  vi.stubGlobal("navigator", { doNotTrack: null });
  vi.stubGlobal("fetch", async (url: string, init: { body: string }) => {
    sent.push({ url, body: JSON.parse(init.body) });
    return { status };
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("a visit by a tagged link", () => {
  it("is counted with its tags and kept as the first landing", () => {
    noteLanding("?utm_source=Monopoly&utm_medium=game&utm_campaign=afisha&x=1", NOW);
    expect(sent).toEqual([{ url: "/api/landing", body: { source: "monopoly", medium: "game", campaign: "afisha", ref: null } }]);
    expect(JSON.parse(local.getItem("lumovio.landing")!)).toEqual({ source: "monopoly", medium: "game", campaign: "afisha", ref: null, at: NOW });
  });

  it("takes a bare ref as the source", () => {
    noteLanding("?ref=spy", NOW);
    expect(sent[0]?.body).toEqual({ source: "spy", medium: "", campaign: "", ref: "spy" });
  });

  it("is counted once per tab, and a later landing doesn't replace the first", () => {
    noteLanding("?ref=spy", NOW);
    noteLanding("?ref=spy", NOW + 1000);
    noteLanding("?utm_source=monopoly", NOW + 2000);
    expect(sent.map((s) => s.body.source)).toEqual(["spy", "monopoly"]);
    expect(JSON.parse(local.getItem("lumovio.landing")!).source).toBe("spy");
  });

  it("a page without a source, or with Do Not Track or Global Privacy Control, sends and keeps nothing", () => {
    noteLanding("?utm_medium=game&utm_campaign=afisha", NOW);
    vi.stubGlobal("navigator", { doNotTrack: "1" });
    noteLanding("?ref=spy", NOW);
    vi.stubGlobal("navigator", { doNotTrack: null, globalPrivacyControl: true });
    noteLanding("?ref=spy", NOW);
    expect(sent).toEqual([]);
    expect(local.m.size).toBe(0);
  });
});

describe("a new account claims the first landing", () => {
  it("with how long ago it was, and forgets it once answered", async () => {
    noteLanding("?utm_source=monopoly&utm_medium=game&utm_campaign=afisha", NOW);
    claimLanding("2026-12-20T10:05:00Z", NOW + 600_000);
    await vi.waitFor(() => expect(local.getItem("lumovio.landing")).toBeNull());
    expect(sent[1]).toEqual({ url: "/api/me/landing", body: { source: "monopoly", medium: "game", campaign: "afisha", ref: null, ago: 600_000 } });
  });

  it("keeps it when the server didn't answer", async () => {
    noteLanding("?ref=spy", NOW);
    status = 503;
    claimLanding("2026-12-20T10:00:00Z", NOW + 1000);
    await vi.waitFor(() => expect(sent).toHaveLength(2));
    expect(local.getItem("lumovio.landing")).not.toBeNull();
  });

  it("an old account claims nothing, and a landing older than 30 days is gone", () => {
    noteLanding("?ref=spy", NOW);
    claimLanding("2026-11-01T00:00:00Z", NOW + 1000);
    expect(sent).toHaveLength(1);
    expect(local.getItem("lumovio.landing")).toBeNull();
    local.setItem("lumovio.landing", JSON.stringify({ source: "spy", medium: "", campaign: "", ref: "spy", at: NOW - 31 * 86_400_000 }));
    claimLanding("2026-12-20T09:59:00Z", NOW);
    expect(sent).toHaveLength(1);
  });
});
