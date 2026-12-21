import { it, expect } from "vitest";
import { daylight, nextSky } from "./daylight";
it("changes the campus palette at the local hour boundaries", () => {
  expect([0,359,360,659,660,1019,1020,1439].map(daylight)).toEqual([
    "evening","evening","morning","morning","day","day","evening","evening"
  ]);
});

it("previews both other skies, then follows the clock again", () => {
  for (const current of ["day", "morning", "evening"] as const) {
    const first = nextSky(current);
    const second = nextSky(current, first);
    expect(new Set([current, first, second])).toEqual(new Set(["day", "morning", "evening"]));
    expect(nextSky(current, second)).toBeUndefined();
  }
});
