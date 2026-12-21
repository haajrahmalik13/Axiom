import { describe, expect, it } from "vitest";
import { byId, stairs } from "./school";
import { stairCaption, showMapLabel, entrances, floorHeadings, positionLabel, roofStairs, roofWings } from "./mapLabels";

describe("School map labels", () => {
  it("keeps routes legible in the reduced-label and zoomed-out views", () => {
    for (const labels of [true, false]) {
      expect(showMapLabel("stair", 8, labels, true, false)).toBe(labels);
      expect(showMapLabel("stair", 11, labels, true, false)).toBe(true);
      expect(showMapLabel("entry", 6, labels, true, false)).toBe(true);
      expect(showMapLabel("fixed", 9, labels, true, false)).toBe(true);
      expect(showMapLabel("room", 3, labels, true, false)).toBe(false);
      expect(showMapLabel("wing", 5, labels, false, true)).toBe(false);
      expect(showMapLabel("wing", 5, labels, true, true)).toBe(labels);
      expect(showMapLabel("room", 3, labels, false, false)).toBe(labels);
    }
    expect(floorHeadings(1).some(w => w.name === "Portables")).toBe(true);
    expect(floorHeadings(2).some(w => w.name === "Portables")).toBe(false);
  });

  it("has a separate roof marker for each pair of landings", () => {
    expect(stairs).toHaveLength(8);
    const points = stairs.map(({ upper }) => roofStairs[upper]);
    expect(points.every(Boolean)).toBe(true);
    expect(new Set(points.map((point) => point.join(","))).size).toBe(stairs.length);
  });
  it("uses the three mapped entrances and the corresponding floor for each wing", () => {
    expect(Object.keys(entrances).sort()).toEqual(["Main entrance", "Music entrance", "West entrance"]);
    for (const name of Object.keys(entrances)) expect(byId.get(name)?.floor).toBe(1);
    for (const wing of roofWings) {
      expect(floorHeadings(wing.floor).find((w) => w.name === wing.name)?.target).toEqual(wing.target);
    }
    expect(floorHeadings(2).map((w) => w.name)).toEqual(expect.arrayContaining(["Math", "Science", "French"]));
  });
  it("keeps markers on the canvas edge and shifts an entrance label away from a pin", () => {
    expect(positionLabel("stair", [4, 100], [24, 24], [300, 250], [])).toEqual([2, 88, 26, 112]);
    const label = positionLabel("entry", [140, 150], [96, 22], [300, 250], [[125, 120, 155, 142]]);
    expect(label?.[1]).toBeGreaterThan(142);
    expect(positionLabel("room", [50, 50], [28, 20], [300, 250], [[27, 24, 83, 76]])).toBeUndefined();
  });
});

it("only instructs the student to take stairs on the departure floor", () => {
  expect(stairCaption(1, 1)).toBe("Up to 2");
  expect(stairCaption(2, 1)).toBe("From 1");
  expect(stairCaption(2, 2)).toBe("Down to 1");
  expect(stairCaption(1, 2)).toBe("From 2");
});
