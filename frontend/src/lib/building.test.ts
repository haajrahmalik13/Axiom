import { describe, expect, it } from "vitest";
import { outdoorTiles, STOREY, blocks, corridorTiles, extent, hallRect, roomWalls, serviceBlocks, washrooms, type Rect } from "./building";
import { byId, halls, places, stairs } from "./school";

describe("the school as 3D blocks", () => {
  const all = blocks();

  it("has a block for every room, and none for entrances", () => {
    const rooms = all.filter((b) => b.kind === "room");
    expect(rooms.length).toBe(places.filter((p) => p.zone !== "entry").length);
    expect(rooms.some((b) => b.place?.zone === "entry")).toBe(false);
  });

  it("stacks floor 2 on top of floor 1", () => {
    const upstairs = all.filter((b) => b.floor === 2);
    expect(upstairs.length).toBeGreaterThan(20);
    expect(upstairs.every((b) => b.z === STOREY)).toBe(true);
    expect(all.filter((b) => b.floor === 1).every((b) => b.z === 0)).toBe(true);
  });

  it("makes the gyms two storeys tall, with nothing above them", () => {
    const gym = all.find((b) => b.place?.id === "Gym A")!;
    expect(gym.h).toBe(STOREY * 2);
    const overGym = all.filter((b) => b.floor === 2 && b.kind === "room" &&
      b.x < gym.x + gym.w && b.x + b.w > gym.x && b.y < gym.y + gym.d && b.y + b.d > gym.y);
    expect(overGym).toEqual([]);
  });

  it("turns a hallway line into a rectangle as wide as the hall", () => {
    expect(hallRect([0, 10], [100, 10], 20)).toEqual([-10, 0, 120, 20]);
    expect(hallRect([50, 80], [50, 0], 20)).toEqual([40, -10, 20, 100]);
  });

  it("finds the middle of the plan", () => {
    const { cx, cy, size } = extent(all);
    expect(cx).toBeGreaterThan(400);
    expect(cx).toBeLessThan(600);
    expect(cy).toBeGreaterThan(300);
    expect(size).toBeGreaterThan(800);
  });
});

it("draws continuous walls without inferring door positions from route stops", () => {
  for (const place of places.filter(p => p.zone !== "entry")) {
    const [, , w, d] = place.box;
    const walls = roomWalls(place);
    expect(walls.map(p => [p.w, p.d])).toEqual([[w, 2], [w, 2], [2, d], [2, d]]);
  }
});

describe("cutaway floor geometry", () => {
  const overlaps = ([x, y, w, d]: Rect, [a, b, c, e]: Rect) =>
    x < a + c && x + w > a && y < b + e && y + d > b;

  for (const floor of [1, 2] as const) {
    const rooms = places.filter(p => p.floor === floor && p.zone !== "entry").map(p => p.box);
    const openings = stairs.map(s => s.box);
    const tiles = [...corridorTiles(floor), ...outdoorTiles(floor)];
    it("places washroom symbols inside service spaces on floor " + floor, () => {
      expect(washrooms).toHaveLength(2);
      for (const [x, y] of washrooms) {
        expect(serviceBlocks(floor).some(([a,b,w,d]) => x > a && x < a+w && y > b && y < b+d)).toBe(true);
      }
    });
    it("keeps all rooms, stairs and floor tiles separate on floor " + floor, () => {
      const rects = [...rooms, ...openings, ...serviceBlocks(floor), ...tiles];
      for (const [i, rect] of rects.entries()) {
        expect(rects.slice(i + 1).filter(other => overlaps(rect, other)), rect.join(",")).toEqual([]);
      }
    });

    it("leaves each hall centreline walkable on floor " + floor, () => {
      for (const { from, to, name } of halls.filter(h => h.floor === floor)) {
        const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
        for (let i = .5; i < length; i++) {
          const x = from[0] + i * (to[0] - from[0]) / length;
          const y = from[1] + i * (to[1] - from[1]) / length;
          if (!tiles.some(([a,b,w,d]) => x >= a && x <= a + w && y >= b && y <= b + d))
            throw new Error(name + " has a gap at " + [x,y]);
        }
      }
    });
  }
  it("separates the outdoor row from the floor slab", () => {
    expect(outdoorTiles(2)).toEqual([]);
    expect(blocks().filter(b => b.kind === "hall")).toHaveLength(halls.filter(h => !h.outdoor).length);
    for (const p of places.filter(p => p.id.startsWith("Portable "))) {
      expect(p.box[1] + p.box[3]).toBeLessThan(Math.min(...corridorTiles(1).map(r => r[1])));
      expect(outdoorTiles(1).some(([x,y,w,d]) => p.stop[0] >= x && p.stop[0] <= x+w &&
        p.stop[1] >= y && p.stop[1] <= y+d)).toBe(true);
    }
  });
  it("puts the two straight flights alongside the gym office and library", () => {
    const gym = byId.get("Gym office")!.box, lib = byId.get("Library")!.box;
    const [x, y, w, d] = stairs.find(s => s.lower === "the gym office")!.box;
    expect(d).toBeGreaterThan(w);
    expect(x).toBeGreaterThanOrEqual(gym[0] + gym[2]);
    expect(y + d).toBeLessThanOrEqual(gym[1] + gym[3]);
    const [a, b, c, e] = stairs.find(s => s.lower === "the library")!.box;
    expect(c).toBeGreaterThan(e);
    expect(b).toBeGreaterThanOrEqual(lib[1] + lib[3]);
    expect(a + c).toBeLessThanOrEqual(lib[0] + lib[2]);
  });
});
