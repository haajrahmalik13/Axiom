import { describe, expect, it } from "vitest";
import { inside, look, pipNote, refit, step } from "./pip";
import { fresh, start } from "./focus";
import type { Item } from "../types";

const BOX = { w: 1000, h: 700, size: 68 };

describe("Pip's throw", () => {
  it("glides, slows down and stops", () => {
    let body = { x: 100, y: 100, vx: 900, vy: 0 };
    let steps = 0, resting = false;
    while (!resting && steps < 2000) ({ body, resting } = step(body, BOX, 1 / 60)), steps++;
    expect(resting).toBe(true);
    expect(body.x).toBeGreaterThan(100);
  });

  it("bounces off a wall and stays inside the window", () => {
    const r = step({ x: 925, y: 300, vx: 2000, vy: 0 }, BOX, 1 / 30);
    expect(r.hit).toBe("x");
    expect(r.body.x).toBe(1000 - 68);
    expect(r.body.vx).toBeLessThan(0);
  });

  it("keeps a saved spot inside a smaller window", () => {
    expect(inside({ x: 1800, y: -20 }, BOX)).toEqual({ x: 932, y: 0 });
  });

  it("stays in its corner when the window changes size", () => {
    expect(refit({ x: 904, y: 610 }, BOX, { w: 1440, h: 900, size: 68 })).toEqual({ x: 1344, y: 810 });
    expect(refit({ x: 20, y: 30 }, BOX, { w: 1440, h: 900, size: 68 })).toEqual({ x: 20, y: 30 });
  });

  it("looks toward the pointer, only a little", () => {
    const l = look({ x: 0, y: 0 }, { x: 1000, y: 0 });
    expect(l.x).toBeCloseTo(2.6);
    expect(l.y).toBeCloseTo(0);
  });
});

describe("what Pip says", () => {
  const T0 = +new Date(2026, 11, 20, 15, 0);
  const item = (id: string, title: string, deadline: string): Item =>
    ({ id, title, content: "", source: "manual", date_posted: "2026-12-01", priority: null, deadline, category: "assignment" }) as Item;

  it("talks about the timer while it runs", () => {
    const note = pipNote([], "2026-12-20", start(fresh("classic"), T0), T0);
    expect(note.text).toMatch(/^25:00 left/);
  });

  it("names what's due today, then what's next", () => {
    expect(pipNote([item("a", "Essay", "2026-12-20")], "2026-12-20", fresh(), T0)).toMatchObject({ itemId: "a" });
    const next = pipNote([item("b", "Lab report", "2026-12-21")], "2026-12-20", fresh(), T0);
    expect(next).toMatchObject({ label: "Up next · Tomorrow", text: "Lab report" });
  });

  it("says when the week is clear", () => {
    expect(pipNote([], "2026-12-20", fresh(), T0).text).toBe("Nothing due. Enjoy it!");
  });

  it("tells you to rest when it's late, and stays honest about what's due", () => {
    const at = (day: number, hour: number) => +new Date(2026, 11, day, hour, 30);
    const say = (items: Item[], now: number, today = "2026-12-14") => pipNote(items, today, fresh(), now);
    const later = item("a", "Essay", "2026-12-18");
    expect(say([later], at(14, 20)).aside).toBeUndefined();
    expect(say([later], at(14, 22))).toMatchObject({ text: "Essay", aside: expect.stringMatching(/don’t worry about this tonight/) });
    expect(say([item("b", "Essay", "2026-12-14")], at(14, 22)).aside).toMatch(/Finish up if it’s quick/);
    expect(say([item("c", "Essay", "2026-12-15")], at(14, 22)).aside).toMatch(/Sleep will help/);
    expect(say([], at(14, 22)).aside).toMatch(/good rest/);
    // Nights before a day off start later, and the small hours always count.
    expect(say([], at(25, 22), "2026-12-25").aside).toBeUndefined();
    expect(say([], at(25, 23), "2026-12-25").aside).toMatch(/good rest/);
    expect(say([later], at(15, 1), "2026-12-15").aside).toMatch(/slept/);
    // Never while the timer runs.
    expect(pipNote([later], "2026-12-14", start(fresh("classic"), at(14, 23)), at(14, 23)).aside).toBeUndefined();
  });
});
