import { describe, expect, it } from "vitest";
import type { Item } from "../types";
import { hoursFor, hoursText, timeCheck } from "./timecheck";

const item = (over: Partial<Item>): Item => ({
  id: Math.random().toString(36), title: "", content: "", source: "classroom", date_posted: "2026-12-01",
  priority: "medium", ...over,
});

describe("enough time", () => {
  it("estimates hours from the kind of work", () => {
    expect(hoursFor(item({ title: "Unit 3 test", category: "test" }))).toBe(2);
    expect(hoursFor(item({ title: "Vocab quiz", category: "test" }))).toBe(0.5);
    expect(hoursFor(item({ title: "Culminating project", category: "assignment" }))).toBe(3);
    expect(hoursFor(item({ title: "Worksheet", category: "assignment" }))).toBe(1);
    expect(hoursFor(item({ title: "Spirit week", category: "announcement" }))).toBe(0);
  });

  it("says clear when nothing is due this week", () => {
    const later = item({ title: "Test", category: "test", due_date: "2027-01-20" });
    expect(timeCheck([later], "2026-12-21").verdict).toBe("clear");
  });

  it("is fine with one small assignment days away", () => {
    const r = timeCheck([item({ title: "Worksheet", category: "assignment", deadline: "2026-12-25" })], "2026-12-21");
    expect(r.verdict).toBe("ok");
    expect(r.crunch).toBeNull();
  });

  it("finds the crunch when a test and a project land tomorrow, and says what to start", () => {
    const test = item({ title: "Unit 3 test", category: "test", due_date: "2026-12-22" });
    const project = item({ title: "History project", category: "assignment", deadline: "2026-12-22" });
    const done = item({ title: "Old test", category: "test", due_date: "2026-12-22", status: "done" });
    const r = timeCheck([test, done, project], "2026-12-21");
    expect(r.verdict).toBe("over");
    expect(r.crunch?.due).toBe("2026-12-22");
    expect(r.needed).toBe(5);
    expect(r.startWith).toBe(project);
  });

  it("counts days off as more free time", () => {
    const essay = item({ title: "Essay", category: "assignment", deadline: "2026-12-23" });
    const normal = timeCheck([essay], "2026-12-21");
    const off = timeCheck([essay], "2026-12-21", new Set(["2026-12-22"]));
    expect(off.free).toBeGreaterThan(normal.free);
    expect(hoursText(1.5)).toBe("1.5 h");
    expect(hoursText(3)).toBe("3 h");
  });

  it("counts one test once, however many study days it has", () => {
    const day = (date: string) => item({ source: "me", title: "Study: Unit 7 test", deadline: date });
    const days = [day("2026-12-26"), day("2026-12-28"), day("2026-12-30")];
    const r = timeCheck(days, "2026-12-25");
    expect(r.work).toHaveLength(1);
    expect(r.work[0]).toMatchObject({ hours: 1.5, days: 3, item: { id: days[0].id } });
    // With the test itself this week, its study days are part of its hours.
    const test = item({ title: "Math: Unit 7 test", category: "test", due_date: "2026-12-31" });
    const both = timeCheck([...days, test], "2026-12-25");
    expect(both.work.map((w) => w.item.id)).toEqual([test.id]);
    expect(both.needed).toBe(2);
  });
});
