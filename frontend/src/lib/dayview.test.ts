import { describe, expect, it } from "vitest";
import type { Item } from "../types";
import type { Slot } from "./day";
import { dayEntries, duration, freeGaps, ideasFor } from "./dayview";

const DAY = "2026-12-17";

function item(id: string, extra: Partial<Item> = {}): Item {
  return { id, title: id, content: "", source: "classroom", date_posted: "2026-12-10", priority: "medium", ...extra };
}

function slot(id: string, start: string | null, end?: string, kind: Slot["kind"] = "event"): Slot {
  const [h, m] = (start ?? "").split(":").map(Number);
  return { item: item(id, { event_time: start ?? undefined, end_time: end }), kind,
    minutes: start ? h * 60 + (m || 0) : null, done: false };
}

describe("freeGaps", () => {
  it("finds stretches of an hour or more between 8 AM and 10 PM", () => {
    expect(freeGaps([slot("a", "09:00", "10:00"), slot("b", "10:30", "11:00"), slot("c", "15:00")], null)).toEqual([
      { start: 480, end: 540 },   // 8-9
      { start: 660, end: 900 },   // 11-3
      { start: 960, end: 1320 },  // 4-10 (no end time counts as an hour)
    ]);
  });

  it("calls an empty day free from 8 to 10", () => {
    expect(freeGaps([], null)).toEqual([{ start: 480, end: 1320 }]);
  });

  it("only counts time from now on today", () => {
    expect(freeGaps([slot("club", "15:00", "16:00")], 13 * 60 + 5)[0]).toEqual({ start: 795, end: 900 });
    expect(freeGaps([], 21 * 60 + 30)).toEqual([]);
  });

  it("ignores things with no time", () => {
    expect(freeGaps([slot("due", null, undefined, "deadline")], null)).toHaveLength(1);
  });
});

describe("ideasFor", () => {
  it("suggests upcoming open deadlines, soonest first, bigger work first", () => {
    const ideas = ideasFor([
      item("later", { deadline: "2026-12-24" }),
      item("soon-small", { deadline: "2026-12-19", title: "Return form" }),
      item("soon-big", { deadline: "2026-12-19", title: "Unit test" }),
    ], DAY);
    expect(ideas.map((i) => i.item.id)).toEqual(["soon-big", "soon-small", "later"]);
  });

  it("leaves out today, the past, far away, done, dismissed and junk", () => {
    expect(ideasFor([
      item("today", { deadline: DAY }),
      item("past", { deadline: "2026-12-10" }),
      item("far", { deadline: "2027-02-01" }),
      item("done", { deadline: "2026-12-19", status: "done" }),
      item("gone", { deadline: "2026-12-19", status: "dismissed" }),
      item("junk", { deadline: "2026-12-19", priority: "ignore" }),
      item("promo", { deadline: "2026-12-19", source: "gmail", category: "general" }),
    ], DAY)).toEqual([]);
  });
});

describe("dayEntries", () => {
  it("puts untimed things first, then events and free time by start, one idea per free stretch", () => {
    const ideas = ideasFor([item("essay", { deadline: "2026-12-21" })], DAY);
    const rows = dayEntries([slot("club", "15:00", "16:00"), slot("due", null, undefined, "deadline")], ideas, null);
    expect(rows.map((r) => (r.kind === "slot" ? r.slot.item.id : r.kind))).toEqual(["due", "free", "club", "free"]);
    expect(rows[1].kind === "free" && rows[1].idea?.item.id).toBe("essay");
    expect(rows[3].kind === "free" && rows[3].idea).toBeNull();
  });

  it("marks now before the next thing", () => {
    const rows = dayEntries([slot("a", "09:00", "10:00"), slot("b", "15:00", "16:00")], [], 12 * 60);
    expect(rows.map((r) => (r.kind === "slot" ? r.slot.item.id : r.kind))).toEqual(["a", "now", "free", "b", "free"]);
  });
});

describe("duration", () => {
  it("reads naturally", () => {
    expect([duration(45), duration(120), duration(210)]).toEqual(["45 min", "2h", "3h 30m"]);
  });
});
