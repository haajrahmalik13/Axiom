import { it, expect } from "vitest";
import { daylight } from "./daylight";
it("changes the campus palette at the local hour boundaries", () => {
  expect([0,359,360,659,660,1019,1020,1439].map(daylight)).toEqual([
    "evening","evening","morning","morning","day","day","evening","evening"
  ]);
});
