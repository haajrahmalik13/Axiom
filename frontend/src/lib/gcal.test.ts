import { describe, expect, it } from "vitest";
import type { Item } from "../types";
import { AXIOM, calendarWeek, deadlines, entriesByDay, eventDays, eventTime, monthGrid, nextUp, type GoogleEvent } from "./gcal";

const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).toISOString();

function ev(over: Partial<GoogleEvent>): GoogleEvent {
  return { id: "e", calendar: "Me", calendar_id: "me", color: "#9fe1e7", title: "Dentist", location: null,
    all_day: false, start: at(21, 15), end: at(21, 16), link: null, ...over };
}

const item = (over: Partial<Item>): Item => ({
  id: "i1", title: "Lab report", content: "", source: "classroom", date_posted: "2026-12-10", priority: "medium",
  status: "open", deadline: "2026-12-21", ...over,
} as Item);

describe("Google Calendar events", () => {
  it("knows which days an event covers", () => {
    expect(eventDays(ev({}))).toEqual(["2026-12-21"]);
    expect(eventDays(ev({ all_day: true, start: "2026-12-24", end: "2026-12-26" }))).toEqual(["2026-12-24", "2026-12-25"]);
    expect(eventDays(ev({ start: at(31, 22), end: at(31, 23, 59) }))).toEqual(["2026-12-31"]);
    expect(eventDays(ev({ start: at(20, 22), end: at(21, 0) }))).toEqual(["2026-12-20"]); // ends at midnight
    expect(eventDays(ev({ start: at(20, 22), end: at(21, 2) }))).toEqual(["2026-12-20", "2026-12-21"]);
  });

  it("labels the time on each day", () => {
    expect(eventTime(ev({}), "2026-12-21")).toBe("3 – 4 PM");
    expect(eventTime(ev({ start: at(21, 11, 30), end: at(21, 13) }), "2026-12-21")).toBe("11:30 AM – 1 PM");
    expect(eventTime(ev({ all_day: true, start: "2026-12-21", end: "2026-12-22" }), "2026-12-21")).toBeNull();
    const overnight = ev({ start: at(20, 22), end: at(21, 2) });
    expect([eventTime(overnight, "2026-12-20"), eventTime(overnight, "2026-12-21")]).toEqual(["From 10 PM", "Until 2 AM"]);
  });
});

describe("the calendar's days", () => {
  it("merges school items and Google events, deadlines first, then by time", () => {
    const byDay = entriesByDay([item({})], [ev({}), ev({ id: "e2", title: "Practice", start: at(21, 7), end: at(21, 8) })], new Set());
    expect(byDay.get("2026-12-21")?.map((e) => [e.kind, e.when])).toEqual([
      ["deadline", "Due"], ["google", "7 – 8 AM"], ["google", "3 – 4 PM"],
    ]);
  });

  it("hides the calendars you switched off", () => {
    const byDay = entriesByDay([item({})], [ev({})], new Set([AXIOM]));
    expect(byDay.get("2026-12-21")?.map((e) => e.kind)).toEqual(["google"]);
    expect(entriesByDay([item({})], [ev({})], new Set(["me", AXIOM])).size).toBe(0);
  });

  it("leaves out dismissed items", () => {
    expect(entriesByDay([item({ status: "dismissed" })], [], new Set()).size).toBe(0);
  });

  it("finds what's next after a day, skipping done things", () => {
    const byDay = entriesByDay(
      [item({}), item({ id: "i2", deadline: "2026-12-23", status: "done" })],
      [ev({ id: "e3", start: at(28, 9), end: at(28, 10) })], new Set());
    expect(nextUp(byDay, "2026-12-20").map((n) => n.day)).toEqual(["2026-12-21", "2026-12-28"]);
    const longBreak = entriesByDay([], [ev({ id: "wb", all_day: true, start: "2026-12-24", end: "2027-01-04" })], new Set());
    expect(nextUp(longBreak, "2026-12-20").map((n) => n.day)).toEqual(["2026-12-24"]); // once, not every day
  });

  it("draws six full weeks starting on a Monday", () => {
    const grid = monthGrid("2026-12");
    expect([grid.length, grid[0], grid[41]]).toEqual([42, "2026-11-30", "2027-01-10"]);
  });
});

it("opens the right Monday across month and year boundaries", () => {
  expect(calendarWeek("2027-01-03")).toEqual([
    "2026-12-28","2026-12-29","2026-12-30","2026-12-31","2027-01-01","2027-01-02","2027-01-03",
  ]);
});

it("separates unfinished deadlines from events, duplicates and finished work", () => {
  const map = entriesByDay([
    item({id:"yesterday", deadline:"2026-12-20"}), item({id:"today"}), item({id:"later", deadline:"2027-02-01"}),
    item({id:"duplicate", merged_into:"today"}), item({id:"done",status:"done"}),
    item({id:"dismissed", status:"dismissed"}), item({id:"event",deadline:null,event_date:"2026-12-21"}),
  ], [ev({})], new Set());
  const groups = deadlines(map,"2026-12-21");
  expect(groups.past.map(g => g.date)).toEqual(["2026-12-20"]);
  expect(groups.upcoming.flatMap(g => g.entries.map(e => e.item?.id))).toEqual(["today","later"]);
});
