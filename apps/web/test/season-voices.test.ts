import type { TitleVoice, TitleVoices } from "@lumovio/contracts";
import { describe, expect, it } from "vitest";
import { DUBBING } from "../src/lib/media/dubbing";
import { seasonShare, seasonVoices } from "../src/lib/media/season-voices";

const v = (studio: string | null, extra: Partial<TitleVoice> = {}): TitleVoice => ({ language: "ru", studio, voice: studio ? "mvo" : "dub", resolution: 1080, releases: 2, live: 1, ...extra });
const data = (episodes: Record<number, TitleVoice[]>, season = 1): TitleVoices => ({
  title: [],
  episodes: Object.entries(episodes).map(([e, voices]) => ({ season, episode: Number(e), voices })),
});
const ten = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

describe("a season's voice-overs", () => {
  it("lists the profile's studios first, then the others by episodes", () => {
    const d = data(Object.fromEntries(ten.map((n) => [n, [v("TVShows"), v("LostFilm"), ...(n <= 8 ? [v("HDrezka Studio")] : []), ...(n === 1 ? [v("Jaskier")] : [])]])));
    const r = seasonVoices(d, 1, ten, ["HDRezka", "LostFilm"], ["ru"]);
    expect(r.voices.map((x) => [x.studio, x.yours, x.episodes.length])).toEqual([
      ["HDrezka Studio", true, 8],
      ["LostFilm", true, 10],
      ["TVShows", false, 10],
      ["Jaskier", false, 1],
    ]);
    // LostFilm is in every episode: the season's, none differs.
    expect([...r.differ]).toEqual([]);
  });

  it("marks the episodes without the season's studio", () => {
    const d = data({ 1: [v("LostFilm")], 2: [v("LostFilm")], 3: [v("LostFilm")], 4: [v("HDrezka Studio")], 5: [v("TVShows")] });
    const r = seasonVoices(d, 1, [1, 2, 3, 4, 5, 6], ["LostFilm", "HDrezka Studio"], ["ru"]);
    expect([...r.differ]).toEqual([
      [4, "HDrezka Studio"],
      [5, null],
      [6, null],
    ]);
  });

  it("takes the profile's order on a tie", () => {
    const d = data({ 1: [v("LostFilm")], 2: [v("HDrezka Studio")] });
    expect([...seasonVoices(d, 1, [1, 2], ["HDrezka Studio", "LostFilm"], ["ru"]).differ]).toEqual([[1, "LostFilm"]]);
  });

  it("counts only live releases in the languages, aired episodes of the season, and a studio-less dub as Dubbing", () => {
    const d: TitleVoices = {
      title: [],
      episodes: [
        { season: 1, episode: 1, voices: [v("LostFilm", { live: 0 }), v("Le Doyen", { language: "uk" }), v(null), v(null, { voice: "avo" })] },
        { season: 1, episode: 9, voices: [v("TVShows")] },
        { season: 2, episode: 1, voices: [v("NewStudio")] },
      ],
    };
    const r = seasonVoices(d, 1, [1, 2], ["LostFilm"], ["ru"]);
    expect(r.voices).toEqual([{ studio: DUBBING, yours: false, episodes: [1] }]);
    expect([...r.differ]).toEqual([]);
    expect(seasonVoices(d, 1, [1, 2], [DUBBING], ["ru"]).voices[0]?.yours).toBe(true);
  });

  it("is empty without data or aired episodes", () => {
    expect(seasonVoices(undefined, 1, ten, ["LostFilm"], ["ru"]).voices).toEqual([]);
    expect(seasonVoices(data({ 1: [v("LostFilm")] }), 1, [], ["LostFilm"], ["ru"]).voices).toEqual([]);
  });
});

describe("the part of a season a studio has", () => {
  it("says nothing for all, a run, or a count", () => {
    expect(seasonShare(ten, ten)).toBeNull();
    expect(seasonShare([1, 2, 3, 4, 5, 6, 7, 8], ten)).toEqual({ from: 1, to: 8 });
    expect(seasonShare([3, 4, 5], ten)).toEqual({ from: 3, to: 5 });
    expect(seasonShare([1, 2, 4, 5, 6, 7, 8, 9], ten)).toEqual({ count: 8, total: 10 });
    expect(seasonShare([5], ten)).toEqual({ count: 1, total: 10 });
  });
});
