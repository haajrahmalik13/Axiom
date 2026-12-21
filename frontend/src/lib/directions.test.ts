import { describe, expect, it } from "vitest";
import { byId, findPlace, halls, places, searchPlaces, stairs } from "./school";
import { routes } from "./directions";

const main = byId.get("Main entrance")!;
describe("school map", () => {
  it("finds a unique room, landmark or department without guessing ambiguous locations", () => {
    expect(findPlace("Rm. 110a")?.id).toBe("110A");
    expect(findPlace("room 213")?.floor).toBe(2);
    expect(findPlace("Weight room")?.id).toBe("172");
    expect(findPlace("Gym")).toBeUndefined();
    expect(searchPlaces("Gym").length).toBeGreaterThan(2);
    expect(findPlace("Room 999")).toBeUndefined();
    expect(findPlace("P2")?.id).toBe("Portable 2");
    expect(findPlace("portable 3")?.floor).toBe(1);
    expect(routes(main, byId.get("Portable 1")!)[0].steps.some(s => /portables|north doors/.test(s.text))).toBe(true);
  });

  it("explains outdoor transitions and keeps indoor trips inside", () => {
    for (const id of ["Portable 1", "Portable 2", "Portable 3"]) {
      const portable = byId.get(id)!;
      expect(routes(main, portable)[0].steps.some(s => s.text.includes("outside"))).toBe(true);
      expect(routes(portable, main)[0].steps.some(s => s.text.includes("Enter through"))).toBe(true);
    }
    expect(findPlace("plaza")?.id).toBe("West entrance");
    expect(routes(byId.get("148")!, byId.get("121")!).every(r => r.path.every(p => p.y > 26))).toBe(true);
  });
  it("connects all mapped destinations by corridors and at most one flight", () => {
    expect(byId.size).toBe(places.length);
    for (const place of places) {
      if (place === main) continue;
      const options = routes(main, place);
      expect(options.length, place.id).toBeGreaterThan(0);
      for (const route of options) {
        const path = route.path;
        expect(new Set(path).size).toBe(path.length);
        expect(path.at(-1)).toEqual({ floor: place.floor, x: place.stop[0], y: place.stop[1] });
        expect(route.steps.filter(s => s.from.floor !== s.to.floor)).toHaveLength(place.floor - 1);
        for (let i = 1; i < path.length; i++) {
          const a = path[i - 1], b = path[i];
          if (a.floor !== b.floor) {
            expect(stairs.some(s => s.at[0] === a.x && s.at[1] === a.y && a.x === b.x && a.y === b.y)).toBe(true);
          } else {
            expect(halls.some(h => h.floor === a.floor && [a, b].every(p =>
              h.from[0] <= p.x && p.x <= h.to[0] && h.from[1] <= p.y && p.y <= h.to[1]))).toBe(true);
          }
        }
      }
    }
  });
  it("keeps the upper route off the gym roof and offers two staircases to art", () => {
    const art = byId.get("213")!;
    const [best, other] = routes(main, art);
    // From the front doors, turn at Crossroads toward the library stairwell.
    expect(best.via).toBe("stairs by the library");
    expect(other.via).toMatch(/^stairs by /);
    expect(other.via).not.toBe(best.via);
    expect(best.steps[0].text).toContain("office");
    expect(best.steps.at(-1)?.text).toContain("Room 213");
    expect(routes(art, main)[0].steps.some(s => s.text.includes("down to floor 1"))).toBe(true);
    for (const route of routes(byId.get("255")!, art)) {
      for (const p of route.path) {
        expect(p.floor).toBe(2);
        expect(p.y <= 310 || p.x >= 600).toBe(true);
      }
    }
  });

  it("compares distinct paths and uses the same shortest distance in reverse", () => {
    for (const target of ["204", "213", "160", "Guidance"]) {
      const room = byId.get(target)!;
      const [best, other] = routes(main, room);
      expect(other.length).toBeGreaterThanOrEqual(best.length);
      expect(best.path).not.toEqual(other.path);
      expect(routes(room, main)[0].length).toBe(best.length);
    }
    expect(routes(main, main)).toEqual([]);
    expect(routes(byId.get("160")!, byId.get("159")!)).toHaveLength(1);
  });
});
