import { describe, expect, it } from "vitest";
import type { Item } from "../types";
import { EFFORT, HEAVY_DAY, buildAtlas, effortOf, mondayOf, platformHeight } from "./atlas";

const TODAY = "2026-12-16"; // a Wednesday

function item(id: string, extra: Partial<Item>): Item {
  return { id, title: id, content: "", source: "gmail", date_posted: "2026-12-10", priority: "medium", ...extra };
}

describe("mondayOf", () => {
  it("finds the Monday of the same week", () => {
    expect(mondayOf("2026-12-16")).toBe("2026-12-14");
    expect(mondayOf("2026-12-14")).toBe("2026-12-14");
    expect(mondayOf("2026-12-20")).toBe("2026-12-14"); // Sunday belongs to the week before
  });
});

describe("effortOf", () => {
  it("weighs tests and assignments more than other deadlines, and events least", () => {
    expect(effortOf(item("a", { title: "Unit 4 test" }), "deadline")).toBe(EFFORT.bigTask);
    expect(effortOf(item("b", { title: "Return library book" }), "deadline")).toBe(EFFORT.deadline);
    expect(effortOf(item("c", { title: "Unit 4 test" }), "event")).toBe(EFFORT.event);
  });
});

describe("buildAtlas", () => {
  it("lays out whole weeks starting on Monday, and marks today and the past", () => {
    const days = buildAtlas([], TODAY, 2);
    expect(days).toHaveLength(14);
    expect(days[0]).toMatchObject({ date: "2026-12-14", row: 0, col: 0, isPast: true });
    expect(days[2]).toMatchObject({ date: "2026-12-16", isToday: true, isPast: false });
    expect(days[7]).toMatchObject({ row: 1, col: 0 });
  });

  it("puts each item on its deadline and event days and adds up effort", () => {
    const days = buildAtlas([
      item("lab", { title: "Lab report", deadline: "2026-12-18" }),
      item("club", { title: "Club meeting", event_date: "2026-12-18" }),
    ], TODAY, 1);
    const friday = days.find((d) => d.date === "2026-12-18")!;
    expect(friday.markers.map((m) => m.kind)).toEqual(["deadline", "event"]);
    expect(friday.effort).toBe(EFFORT.bigTask + EFFORT.event);
  });

  it("calls a day free only if nothing lands on it and it isn't over", () => {
    const days = buildAtlas([], TODAY, 1);
    expect(days.find((d) => d.date === "2026-12-15")!.isFree).toBe(false); // yesterday
    expect(days.find((d) => d.date === "2026-12-17")!.isFree).toBe(true);
  });

  it("flags a heavy day and lowers it when work is marked done", () => {
    const tests = ["a", "b"].map((id) => item(id, { title: `Exam ${id}`, deadline: "2026-12-17" }));
    const heavy = buildAtlas(tests, TODAY, 1).find((d) => d.date === "2026-12-17")!;
    expect(heavy.effort).toBe(HEAVY_DAY);
    expect(heavy.isHeavy).toBe(true);

    const oneDone = buildAtlas([{ ...tests[0], status: "done" }, tests[1]], TODAY, 1).find((d) => d.date === "2026-12-17")!;
    expect(oneDone.effort).toBe(EFFORT.bigTask);
    expect(oneDone.isHeavy).toBe(false);
    expect(oneDone.markers.filter((m) => m.done)).toHaveLength(1);
  });

  it("leaves out filtered junk and dismissed items", () => {
    const days = buildAtlas([
      item("junk", { deadline: "2026-12-17", priority: "ignore" }),
      item("gone", { deadline: "2026-12-17", status: "dismissed" }),
    ], TODAY, 1);
    expect(days.find((d) => d.date === "2026-12-17")!.markers).toHaveLength(0);
  });
});

describe("platformHeight", () => {
  it("grows with effort but stops at a cap", () => {
    expect(platformHeight(2)).toBeGreaterThan(platformHeight(1));
    expect(platformHeight(20)).toBe(platformHeight(8));
  });
});
