import { describe, expect, it } from "vitest";
import { DOOR, STOREY, blocks, extent, hallRect, roomWalls } from "./building";
import { byId, places } from "./school";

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

describe("room walls", () => {
  it("leave a door on the side facing the hallway stop", () => {
    const room = byId.get("110A")!; // stop is to its left, in the east hall
    const [x, y, , d] = room.box;
    const left = roomWalls(room).filter((p) => p.x === x && p.w === 2);
    expect(left.length).toBe(2);
    const gap = left[1].y - (left[0].y + left[0].d);
    expect(gap).toBe(DOOR);
    expect(left[0].y).toBe(y);
    expect(left[1].y + left[1].d).toBe(y + d);
  });

  it("close the other three sides", () => {
    const pieces = roomWalls(byId.get("110A")!);
    expect(pieces.length).toBe(5);
  });

  it("give every room exactly one doorway", () => {
    for (const place of places.filter((p) => p.zone !== "entry")) {
      const n = roomWalls(place).length;
      expect([4, 5]).toContain(n); // 4 only if the doorway side is too short for a gap
    }
  });
});
