import { describe, expect, it } from "vitest";
import { aligned, configuredAnchors, locate } from "./position";
import { byId } from "./school";

const main = { latitude: 44, longitude: -79, accuracy: 4 };
const west = { latitude: 44.0005, longitude: -79.001, accuracy: 5 };

describe("device location on the draft plan", () => {
  it("maps anchors and their midpoint in a rotated reference frame", () => {
    for (const [id, fix] of [["Main entrance", main], ["West entrance", west]] as const) {
      const pin = locate([main, west], fix)!;
      const [x,y] = byId.get(id)!.stop;
      expect(pin.x).toBeCloseTo(x);
      expect(pin.y).toBeCloseTo(y);
      expect(pin.radius).toBeGreaterThan(0);
    }
    const pin = locate([main,west], {latitude:44.00025,longitude:-79.0005,accuracy:6})!;
    expect(pin.x).toBeCloseTo(408.5);
    expect(pin.y).toBeCloseTo(617);
  });
  it("does not invent a position for weak, out-of-bounds or invalid fixes", () => {
    expect(aligned(main,main)).toBe(false);
    expect(locate([main,west],{...main,accuracy:60})).toBeUndefined();
    expect(locate([main,west],{...main,longitude:-75})).toBeUndefined();
    expect(configuredAnchors("44,-79,,-79")).toBeUndefined();
    expect(configuredAnchors("44,-79,44.0005,-79.001")).toHaveLength(2);
  });
});
