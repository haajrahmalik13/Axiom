import { describe, expect, it } from "vitest";
import type { FocusSessionLog, Item } from "../types";
import { levelFor, levelSize, progress, questsFor, streakOf, sweptDay, XP } from "./xp";

const item = (id: string, done_on?: string): Item => ({
  id, title: id, content: "", source: "me", date_posted: "2026-12-01", priority: null,
  status: done_on ? "done" : "open", done_on,
} as Item);
const session = (day: string, minutes: number): FocusSessionLog => ({ day, minutes, item_id: null, finished_at: day + "T20:00:00+00:00" });

describe("levels", () => {
  it("climbs one level at a time with bigger steps each level", () => {
    expect(levelFor(0)).toMatchObject({ level: 1, into: 0, size: 100, title: "Rookie" });
    expect(levelFor(99).level).toBe(1);
    expect(levelFor(100)).toMatchObject({ level: 2, into: 0, title: "Regular" });
    expect(levelSize(2)).toBe(160);
    expect(levelFor(100 + 160 + 5)).toMatchObject({ level: 3, into: 5 });
    expect(levelFor(1e6).title).toBe("Trudeau Legend");
  });
});

describe("streaks", () => {
  it("counts school days in a row and skips weekends and breaks", () => {
    // Fri Dec 18 and Mon Dec 14 to Thu Dec 17, with the weekend of Dec 19 and 20 in between.
    const active = new Set(["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"]);
    expect(streakOf(active, "2026-12-21")).toEqual({ count: 5, safe: false });
    // Winter break days never break it either.
    expect(streakOf(active, "2026-12-28").count).toBe(5);
  });
  it("stops at a missed school day, and today counts once you've done something", () => {
    const active = new Set(["2026-12-14", "2026-12-16", "2026-12-17"]);
    expect(streakOf(active, "2026-12-17")).toEqual({ count: 2, safe: true });
    expect(streakOf(new Set(), "2026-12-17")).toEqual({ count: 0, safe: false });
  });
});

describe("progress", () => {
  it("only counts real work from this school year", () => {
    const items = [item("a", "2026-12-17"), item("b", "2026-12-17"), item("old", "2026-06-01"), item("open")];
    const sessions = [session("2026-12-17", 25), session("2026-12-16", 50), session("2026-12-16", 15)];
    const p = progress(items, sessions, "2026-12-17");
    expect(p.tasks).toBe(2);
    expect(p.focusMinutes).toBe(90);
    // Dec 17 clears all three quests (a sweep); Dec 16 has focus but no task.
    expect(p.xp).toBe(2 * XP.task + 90 * XP.focusMinute + 2 * XP.focusDay + XP.sweep);
    expect(p.todayXp).toBe(2 * XP.task + 25 * XP.focusMinute + XP.focusDay + XP.sweep);
    expect(p.sweeps).toBe(1);
    expect(p.quests.every((q) => q.done)).toBe(true);
    expect(p.streak).toBe(2);
    const earned = p.badges.filter((b) => b.earned).map((b) => b.id);
    expect(earned).toEqual(expect.arrayContaining(["first", "ice", "deep", "hour"]));
    expect(earned).not.toContain("ten");
  });
  it("can't be farmed by ticking and unticking the same task", () => {
    const once = progress([item("a", "2026-12-17")], [], "2026-12-17").xp;
    // XP comes from the current state, so done → open → done again is still one task.
    let state = [item("a", "2026-12-17")];
    for (let i = 0; i < 20; i++) {
      state = [{ ...state[0], status: "open", done_on: undefined }];
      expect(progress(state, [], "2026-12-17").xp).toBe(0);
      state = [{ ...state[0], status: "done", done_on: "2026-12-17" }];
    }
    expect(progress(state, [], "2026-12-17").xp).toBe(once);
    expect(once).toBe(XP.task);
  });
  it("starts everyone at level 1 with nothing earned", () => {
    const p = progress([], [], "2026-12-17");
    expect(p).toMatchObject({ xp: 0, level: 1, streak: 0, todayXp: 0 });
    expect(p.badges.every((b) => !b.earned)).toBe(true);
  });
});

describe("daily quests", () => {
  it("needs a task, a focus session and 50 XP for a sweep", () => {
    expect(questsFor(0, 0, 0).map((q) => q.done)).toEqual([false, false, false]);
    // One task and one short session: 25 + 10 + 2*5 = 45 XP, just short.
    const short = questsFor(1, 5, 1);
    expect(short.map((q) => q.done)).toEqual([true, true, false]);
    expect(short[2]).toMatchObject({ have: 45, need: 50 });
    expect(sweptDay({ tasks: 1, minutes: 5, sessions: 1 })).toBe(false);
    expect(sweptDay({ tasks: 1, minutes: 10, sessions: 1 })).toBe(true);
  });
  it("lists today's quests even before anything is done", () => {
    const p = progress([], [], "2026-12-17");
    expect(p.quests).toHaveLength(3);
    expect(p.sweeps).toBe(0);
  });
});
