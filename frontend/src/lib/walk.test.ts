import { describe, expect, it } from "vitest";
import { routes } from "./directions";
import { byId } from "./school";
import {
  StepCounter, aboutMetres, angleDiff, doorOf, firstDirection, nextTurn, planWalk, spotAt, stepAt, turnBetween, yawOf,
} from "./walk";

const route = routes(byId.get("Main entrance")!, byId.get("213")!)[0];
const walk = planWalk(route);

describe("planning a walk", () => {
  it("has one leg per floor, in order", () => {
    expect(walk.legs.map((l) => l.floor)).toEqual([1, 2]);
    expect(walk.legs[1].start).toBeCloseTo(walk.legs[0].length);
    expect(walk.length).toBeGreaterThan(50);
  });

  it("finds the start, the end and points between", () => {
    const start = spotAt(walk, 0);
    expect([start.x, start.y]).toEqual([route.path[0].x, route.path[0].y]);
    const end = spotAt(walk, walk.length);
    const last = route.path[route.path.length - 1];
    expect([end.x, end.y, end.floor]).toEqual([last.x, last.y, last.floor]);
    expect(Math.hypot(spotAt(walk, 5).dx, spotAt(walk, 5).dy)).toBeCloseTo(1);
  });

  it("stays downstairs at the stairs until told to go up", () => {
    const top = walk.legs[0].length;
    expect(spotAt(walk, top).floor).toBe(1);
    expect(spotAt(walk, top, 1).floor).toBe(2);
  });

  it("says what comes next: the stairs, then arriving", () => {
    // From the front doors the Crossroads leads straight to the stairs by the library.
    expect(nextTurn(walk, 0, 0).turn).toBe("up");
    expect(nextTurn(walk, walk.legs[0].length - 0.1, 0).turn).toBe("up");
    expect(nextTurn(walk, walk.length - 0.1, 1).turn).toBe("arrive");
    expect(stepAt(walk, 0, 0)).toBe(route.steps[0]);
  });
});

describe("walking helpers", () => {
  it("tells left from right on a plan where y points down", () => {
    expect(turnBetween(0, -1, 1, 0)).toBe("right");   // heading up the plan, turning to +x
    expect(turnBetween(0, -1, -1, 0)).toBe("left");
    expect(turnBetween(1, 0, 1, 0)).toBeNull();
    expect(turnBetween(1, 0, -1, 0)).toBe("around");
  });

  it("converts directions to camera yaw and compares angles", () => {
    expect(yawOf(0, -1)).toBeCloseTo(0);                // up the plan is -Z: straight ahead
    expect(yawOf(-1, 0)).toBeCloseTo(Math.PI / 2);      // -x is a left turn
    expect(angleDiff(3, -3)).toBeCloseTo(6 - 2 * Math.PI);
  });

  it("puts the pin on the room's edge by the hallway", () => {
    const door = doorOf(byId.get("213")!);
    expect(door.x).toBe(833);
  });

  it("rounds distances", () => {
    expect(aboutMetres(2)).toBe("a few metres");
    expect(aboutMetres(12.4)).toBe("12 m");
    expect(aboutMetres(43)).toBe("45 m");
  });

  it("counts steps at a walking pace and ignores small shakes", () => {
    const counter = new StepCounter();
    let steps = 0;
    for (let t = 0; t < 6000; t += 16) {
      const bump = t < 1000 ? 0 : 2.2 * Math.sin((2 * Math.PI * 1.8 * t) / 1000);   // 1.8 steps a second
      if (counter.push(t, 0, 9.81 + bump, 0)) steps++;
    }
    expect(steps).toBeGreaterThanOrEqual(8);
    expect(steps).toBeLessThanOrEqual(10);
    const still = new StepCounter();
    let shakes = 0;
    for (let t = 0; t < 4000; t += 16) if (still.push(t, 0.1 * Math.sin(t), 9.81 + 0.3 * Math.sin(t / 50), 0)) shakes++;
    expect(shakes).toBe(0);
  });
});

describe("first direction from a door", () => {
  it("uses the confirmed door to orient students in either direction", () => {
    const door = byId.get("205")!;
    const cue = (to: string) => firstDirection(door, routes(door, byId.get(to)!)[0].steps[0]);
    expect(cue("213")).toContain("Room 205 on your right");
    expect(cue("204")).toContain("Room 205 on your left");
  });
});
