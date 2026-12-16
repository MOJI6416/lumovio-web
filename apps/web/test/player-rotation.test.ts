import { describe, expect, it } from "vitest";
import { landscapeAngle, rotatedFraction } from "../src/components/player/rotation";

describe("inline landscape playback", () => {
  it("turns towards either side, even when the phone tilts past vertical", () => {
    expect(landscapeAngle(5, 85)).toBe(-90);
    expect(landscapeAngle(175, -85)).toBe(-90);
    expect(landscapeAngle(5, -85)).toBe(90);
    expect(landscapeAngle(175, 85)).toBe(90);
    expect(landscapeAngle(80, 85)).toBe(0);
    expect(landscapeAngle(0, 15)).toBe(0);
    expect(landscapeAngle(null, null)).toBe(0);
  });

  it("maps taps to video time in both directions and clamps drags outside the timeline", () => {
    const rect = { top: 50, height: 600 };
    expect(rotatedFraction(90, 200, rect)).toBe(0.25);
    expect(rotatedFraction(-90, 200, rect)).toBe(0.75);
    expect(rotatedFraction(90, 20, rect)).toBe(0);
    expect(rotatedFraction(90, 800, rect)).toBe(1);
  });
});
