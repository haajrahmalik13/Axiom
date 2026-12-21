import { describe, expect, it } from "vitest";
import { campusFrame } from "./campusPainting";

describe("the school map button", () => {
  it.each([
    [326, 410],
    [360, 390],
    [600, 530],
    [742, 340],
    [1120, 370],
    [1610, 530],
  ])("stays attached to the entrance at %i × %i", (width, height) => {
    const { door, base, top, left, scale } = campusFrame(width, height);
    expect(door).toBeGreaterThan(80);
    expect(door).toBeLessThan(width - 80);
    expect(base).toBeLessThan(height - 32);
    expect(base).toBeGreaterThan(height * 0.65);
    // Coordinates in the picture after reversing the responsive crop.
    expect(door / scale + left).toBeCloseTo(1155);
    expect(base / scale + top).toBeCloseTo(427);
  });
});
