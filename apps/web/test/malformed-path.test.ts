import { describe, expect, it } from "vitest";
import { malformedPath } from "../src/lib/malformed-path";

const locales = ["en", "ru", "uk"] as const;

describe("a path whose escapes aren't UTF-8", () => {
  it("leaves a path that decodes to the routing", () => {
    expect(malformedPath("/uk/title/movie/38251-%D1%81%D0%B5%D1%80%D0%B5%D0%B4%D0%B7%D0%B5%D0%BC%D0%BD%D0%B5", locales)).toBeNull();
    expect(malformedPath("/ru/u/%25", locales)).toBeNull();
    expect(malformedPath("/", locales)).toBeNull();
  });

  it("moves a title's, person's or player's address to the same one without its name", () => {
    expect(malformedPath("/uk/title/movie/38251-%F1%E5%F0%E5%E4", locales)).toEqual({ to: "/uk/title/movie/38251" });
    expect(malformedPath("/title/pzg10g2j-%F1%E5%F0", locales)).toEqual({ to: "/title/pzg10g2j" });
    expect(malformedPath("/ru/tvui/person/123-%FF/", locales)).toEqual({ to: "/ru/tvui/person/123" });
  });

  it("calls anything else malformed", () => {
    expect(malformedPath("/uk/%FF", locales)).toBe("bad");
    expect(malformedPath("/%FF", locales)).toBe("bad");
    expect(malformedPath("/uk/search/%E0%A4%A", locales)).toBe("bad");
    expect(malformedPath("/uk/title/%FF", locales)).toBe("bad");
  });
});
