import { describe, expect, it } from "vitest";
import type { Item } from "../types";
import { eventOverlaps } from "./schedule";

const date = "2026-12-16";
function event(id: string, start: string, end?: string, extra: Partial<Item> = {}): Item {
  return { id, title: id, content: "", priority: "medium", source: "gmail", date_posted: date,
    event_date: date, event_time: start, end_time: end, ...extra };
}

describe("event overlaps", () => {
  it("finds every intersecting pair and the actual shared time", () => {
    const events = [event("short", "3 PM", "4 PM"), event("long", "14:00", "17:30", { deadline: date }),
      event("late", "16:00", "18:00")];
    expect(eventOverlaps(events, date).map(o => [o.first.id, o.second.id, o.start, o.end]))
      .toEqual([["long", "short", 900, 960], ["long", "late", 960, 1050]]);
  });

  it("skips unavailable times, closed items, noise, and events on another day", () => {
    const events = [event("open", "9 AM", "11 AM"), event("no-end", "9 AM"), event("uncertain", "9 AM or 10 AM", "11 AM"), event("reversed", "10 AM", "9 AM"),
      event("done", "9 AM", "10 AM", { status: "done" }), event("ignored", "9 AM", "10 AM", { priority: "ignore" }),
      event("other", "9 AM", "10 AM", { event_date: "2026-12-17" })];
    expect(eventOverlaps(events, date)).toEqual([]);
  });
});
