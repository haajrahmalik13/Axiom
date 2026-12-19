import { describe, expect, it } from "vitest";
import { afterReading, schoolCheck, schoolPin, farFromRoute } from "./campus";
import { byId } from "./school";

const entrance = { latitude: 43.88974832, longitude: -79.31275576, accuracy: 7 };
const west = { latitude: 43.88987361, longitude: -79.31373194, accuracy: 6 };
const inside = { latitude: 43.89017826, longitude: -79.31325326, accuracy: 12 };

describe("PETHS location check", () => {
  it("places both public doors on the plan without student calibration", () => {
    for (const [id, fix] of [
      ["Main entrance", entrance],
      ["West entrance", west],
    ] as const) {
      expect(schoolCheck(fix, 0)).toBe("near");
      const [x, y] = byId.get(id)!.stop;
      const pin = schoolPin(fix)!;
      expect(pin.x).toBeCloseTo(x, 1);
      expect(pin.y).toBeCloseTo(y, 1);
    }
  });
  it("separates off-site fixes, uncertain fixes near the edge and poor indoor reception", () => {
    expect(schoolCheck(inside, 200)).toBe("near");
    expect(schoolCheck({ ...inside, latitude: 43.87, accuracy: 150 }, 200)).toBe("outside");
    expect(schoolCheck({ ...inside, accuracy: 80 }, 200)).toBe("uncertain");
    const south = { ...entrance, latitude: entrance.latitude - 0.00014 };
    expect(schoolCheck(south, 100)).toBe("outside");
    expect(schoolCheck({ ...south, accuracy: 18 }, 100)).toBe("uncertain");
    expect(schoolPin({ ...inside, latitude: 43.87 })).toBeUndefined();
  });
  it("rejects stale, malformed and future readings", () => {
    for (const age of [30000, 72000, -300, NaN]) expect(schoolCheck(inside, age)).toBe("stale");
    for (const accuracy of [-1, NaN, Infinity]) expect(schoolCheck({ ...inside, accuracy }, 10)).toBe("stale");
    expect(schoolCheck({ ...inside, longitude: NaN }, 10)).toBe("stale");
  });
  it("warns about a distant proposed starting point without guessing another door", () => {
    const start = { x: 600, y: 704 };
    expect(farFromRoute(entrance, start)).toBe(false);
    expect(farFromRoute(west, start)).toBe(true);
  });
});

describe("weak GPS during a walk", () => {
  it("keeps walking on a fuzzy indoor reading once PETHS is confirmed", () => {
    const fuzzy = schoolCheck({ ...inside, accuracy: 80 }, 200);
    expect(afterReading(fuzzy, true, true)).toBe("weak");
    expect(afterReading("stale", true, true)).toBe("weak");
    expect(afterReading("near", true, true)).toBe("accept");
  });
  it("still stops off-site, before confirmation, and on the map", () => {
    expect(afterReading("outside", true, true)).toBe("end");
    expect(afterReading("uncertain", false, true)).toBe("end");
    expect(afterReading("uncertain", true, false)).toBe("end");
  });
});
