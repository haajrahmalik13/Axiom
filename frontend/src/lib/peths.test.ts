import { describe, expect, it } from "vitest";
import { byId, places, stairs } from "./school";
import { routes } from "./directions";
import { displayPath, floorPath, outline, planScale, stepPath, walkingLine } from "./peths";

const main = byId.get("Main entrance")!;
const art = byId.get("213")!;
describe("PETHS model", () => {
  it("preserves the regional outline to within the local projection tolerance", () => {
    const area = outline.reduce((sum, [x, y], i) => {
      const [u, v] = outline[(i + 1) % outline.length];
      return sum + (u * y - v * x) / 2;
    }, 0);
    expect(Math.abs(area - 10662.9975) / 10662.9975).toBeLessThan(0.001);
    expect(outline).toHaveLength(46);
    expect(Math.max(...outline.map(([x]) => x))).toBe(142.02);
    expect(planScale).toBeCloseTo(6.72, 2);
  });

  it("draws each route only to the landing and resumes on the correct floor, in either direction", () => {
    for (const [start, end] of [
      [main, art],
      [art, main],
    ]) {
      for (const route of routes(start, end)) {
        const a = floorPath(route, start.floor);
        const b = floorPath(route, end.floor);
        expect(a[0]).toEqual(start.stop);
        expect(a.at(-1)).toEqual(b[0]);
        expect(stairs.map((stair) => stair.at)).toContainEqual(b[0]);
        expect(b.at(-1)).toEqual(end.stop);
        for (const step of route.steps) {
          const crosses = step.from.floor !== step.to.floor;
          expect(stepPath(step, step.from.floor)).toHaveLength(crosses ? 0 : 2);
          expect(stepPath(step, step.from.floor === 2 ? 1 : 2)).toHaveLength(0);
        }
      }
    }
  });

  it("keeps straight runs on hallway centrelines and preserves all turns", () => {
    for (const target of places) {
      for (const route of routes(main, target)) {
        let total = 0;
        for (const level of [1, 2] as const) {
          const line = floorPath(route, level);
          for (let i = 1; i < line.length; i++) {
            const dx = Math.abs(line[i][0] - line[i - 1][0]);
            const dy = Math.abs(line[i][1] - line[i - 1][1]);
            expect(dx * dy).toBe(0);
            total += dx + dy;
          }
        }
        expect(total).toBe(route.length);
      }
    }
    expect(floorPath(routes(art, byId.get("255")!)[0], 1)).toEqual([]);
    expect(floorPath(routes(main, byId.get("Office")!)[0], 2)).toEqual([]);
  });
});

it("rounds a tight turn within half the short leg and preserves both ends", () => {
  expect(walkingLine([])).toBe("");
  expect(walkingLine([[0, 0]])).toBe("");
  expect(walkingLine([[0, 0], [40, 0], [40, 8]])).toBe("M0,0 L36,0 Q40,0 40,4 L40,8");
  expect(walkingLine([[10, 20], [10, 40]])).toBe("M10,20 L10,40");
});

it("connects the route to the library stair recess in both directions", () => {
  const forward = routes(main, art)[0], reverse = routes(art, main)[0];
  const [, y, , depth] = stairs.find(s => s.upper === "207")!.box;
  expect(displayPath(forward, 1).at(-1)?.[1]).toBe(y + depth);
  expect(displayPath(forward, 2)[0]).toEqual(displayPath(forward, 1).at(-1));
  for (const floor of [1, 2] as const)
    expect(displayPath(reverse, floor)).toEqual(displayPath(forward, floor).reverse());
  expect(displayPath(undefined, 1)).toEqual([]);
});
