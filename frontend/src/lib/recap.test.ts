import { describe, expect, it } from "vitest";
import type { FocusWeek, Item } from "../types";
import { sweepPoints, buildRecap, doneStreak, nextWeek, weekStart } from "./recap";

// Thursday Dec 17, 2026; the week runs Mon Dec 14 to Sun Dec 20.
const today = "2026-12-17";
const start = "2026-12-14";
const item = (extra: Partial<Item>): Item =>
  ({ id: "x", title: "t", content: "", source: "classroom", date_posted: "2026-12-10", priority: "medium", ...extra } as Item);
const focus = (minutes: number[]): FocusWeek => ({
  days: minutes.map((m, n) => ({ day: `2026-12-${14 + n}`, minutes: m, sessions: m ? 1 : 0 })),
  total_minutes: minutes.reduce((a, b) => a + b, 0), streak: 0, best_streak: 0,
});

describe("weekly recap", () => {
  it("starts weeks on Monday", () => {
    expect(weekStart("2026-12-17")).toBe("2026-12-14");
    expect(weekStart("2026-12-14")).toBe("2026-12-14");
    expect(weekStart("2026-12-20")).toBe("2026-12-14"); // Sunday
  });

  it("counts what was finished this week by the day it was ticked off", () => {
    const r = buildRecap([
      item({ id: "a", status: "done", done_on: "2026-12-15" }),
      item({ id: "b", status: "done", done_on: "2026-12-12" }),  // last week
      item({ id: "c", status: "done" }),                         // before PETHS Bulletin noted days
      item({ id: "d", status: "open" }),
    ], null, start, today);
    expect(r.finished.map((i) => i.id)).toEqual(["a"]);
    expect(r.days.map((d) => d.done)).toEqual([0, 1, 0, 0, 0, 0, 0]);
    expect(r.days[3].isToday).toBe(true);
    expect(r.days[4].isFuture).toBe(true);
  });

  it("sorts this week's deadlines into met, missed and ahead", () => {
    const r = buildRecap([
      item({ id: "met", deadline: "2026-12-15", status: "done", done_on: "2026-12-15" }),
      item({ id: "missed", deadline: "2026-12-16" }),
      item({ id: "ahead", deadline: "2026-12-18" }),
      item({ id: "dismissed", deadline: "2026-12-16", status: "dismissed" }),
      item({ id: "junk", deadline: "2026-12-16", relevance: "noise" }),
      item({ id: "later", deadline: "2026-12-22" }),
    ], null, start, today);
    expect([r.met, r.missed, r.ahead].map((l) => l.map((i) => i.id))).toEqual([["met"], ["missed"], ["ahead"]]);
    expect(r.wins.some((w) => w.text.includes("met"))).toBe(false); // one was missed
  });

  it("claims only true wins", () => {
    const r = buildRecap([
      item({ id: "a", deadline: "2026-12-15", status: "done", done_on: "2026-12-15" }),
      item({ id: "b", status: "done", done_on: "2026-12-16" }),
      item({ id: "c", status: "done", done_on: "2026-12-16" }),
      item({ id: "spam", source: "gmail", date_posted: "2026-12-15", relevance: "noise" }),
    ], focus([25, 0, 75, 10, 0, 0, 0]), start, today);
    expect(r.wins.map((w) => w.text)).toEqual([
      "Your deadline this week: met",
      "3 things finished",
      "Best focus day: Wednesday, 1h 15m",
      "Focused on 3 different days",
      "1 junk message kept out of your way",
    ]);
    expect(r.focusMinutes).toBe(110);
    expect(r.filtered).toBe(1);
  });

  it("celebrates marks that came back this week", () => {
    const r = buildRecap([
      item({ id: "m", course: "Chemistry", submission_state: "RETURNED", assigned_grade: 18, max_points: 20, mark_seen_on: "2026-12-16" }),
      item({ id: "old", course: "English", submission_state: "RETURNED", assigned_grade: 9, max_points: 10, mark_seen_on: "2026-12-02" }),
    ], null, start, today);
    expect(r.wins.map((w) => w.text)).toEqual(["New mark: 18 / 20 · 90% in Chemistry"]);
  });

  it("has no wins in an empty week", () => {
    expect(buildRecap([], null, start, today).wins).toEqual([]);
  });

  it("finds the spaces that posted the most", () => {
    const r = buildRecap([
      item({ id: "1", source: "announcements", club: "Swim Team", date_posted: "2026-12-15" }),
      item({ id: "2", source: "announcements", club: "Swim Team", date_posted: "2026-12-16" }),
      item({ id: "3", source: "announcements", club: "Crochet Club", date_posted: "2026-12-16" }),
      item({ id: "4", source: "announcements", club: "Crochet Club", date_posted: "2026-12-01" }),
    ], null, start, today);
    expect(r.spaces.map((s) => [s.name, s.count])).toEqual([["Swim Team", 2], ["Crochet Club", 1]]);
    expect(r.posts).toBe(3);
  });

  it("counts a streak of days with something finished", () => {
    const done = (d: string) => item({ id: d, status: "done", done_on: d });
    expect(doneStreak([done("2026-12-15"), done("2026-12-16"), done("2026-12-17")], today)).toBe(3);
    expect(doneStreak([done("2026-12-15"), done("2026-12-16")], today)).toBe(2); // today isn't over
    expect(doneStreak([done("2026-12-14")], today)).toBe(0);
  });

  it("previews next week's open dates and its busiest day", () => {
    const next = nextWeek([
      item({ id: "a", deadline: "2026-12-22" }),
      item({ id: "b", event_date: "2026-12-22" }),
      item({ id: "c", deadline: "2026-12-24", status: "done" }),
      item({ id: "d", event_date: "2026-12-28" }),
    ], "2026-12-21");
    expect([next.deadlines, next.events]).toEqual([1, 1]);
    expect(next.busiest).toEqual({ date: "2026-12-22", count: 2 });
  });
});

it("counts a sweep once on a day with a task and enough focus time", () => {
  const recap = buildRecap([item({ status: "done", done_on: start })], focus([25, 25]), start, today);
  expect(sweepPoints(recap.days)).toBe(20);
});
