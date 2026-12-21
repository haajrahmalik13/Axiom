import { describe, expect, it } from "vitest";
import type { Item } from "../types";
import type { Slot } from "./day";
import { entriesByDay, type GoogleEvent } from "./gcal";
import { calendarBlocks, nextToday, unfinishedWork, dayEntries, duration, freeGaps, ideasFor, schoolHours } from "./dayview";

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

it("suggests weekday gaps after regular bells and leaves weekends and published breaks free", () => {
  expect(freeGaps([], null, schoolHours("2026-12-17", []))).toEqual([{start:890,end:1320}]);
  expect(schoolHours("2026-12-19", [])).toBeUndefined();
  expect(schoolHours("2026-12-23", [{ id:"b", title:"Winter Break", source:"board",
    start:"2026-12-21",end:"2027-01-01",time:null,location:null }])).toBeUndefined();
});

describe("Today with Google Calendar", () => {
  const meeting: GoogleEvent = {
    title: "Tutoring", calendar: "Personal", id: "one", calendar_id: "p", link: null,
    all_day: false, start: DAY + "T16:15:00", end: DAY + "T18:30:00", color: null, location: null,
  };

  it("orders meetings with school events and leaves them out of free time", () => {
    const list = entriesByDay([], [meeting], new Set()).get(DAY)!;
    const rows = dayEntries([slot("swim", "15:30")], [], null, schoolHours(DAY, []), list, calendarBlocks(DAY, list));
    expect(rows.map(r => r.kind)).toEqual(["slot", "calendar", "free"]);
    expect(rows[2]).toMatchObject({gap: {start: 1110, end: 1320}});
  });

  it("clips overnight events at midnight and keeps all-day reminders untimed", () => {
    const list = entriesByDay([], [
      {...meeting, end: "2026-12-18T09:15:00"},
      {...meeting, id: "two", all_day: true, start: DAY, end: "2026-12-19"},
    ], new Set());
    expect(calendarBlocks(DAY, list.get(DAY)!)).toEqual([{start:975, end:1440}]);
    expect(calendarBlocks("2026-12-18", list.get("2026-12-18")!)).toEqual([{start:0, end:555}]);
  });
});

it("only brings back unchecked schoolwork and personal tasks, newest first", () => {
  const late = {deadline:"2026-12-15"};
  const list = [
    item("assignment", late), item("personal", {source:"me", deadline:"2026-12-16"}),
    item("club", {...late, source:"announcements", category:"club"}),
    item("done", {...late, status:"done"}), item("dismissed", {...late, status:"dismissed"}),
    item("today", {deadline:DAY}), item("offer", {...late, offer:true}),
    item("ignored", {...late, priority:"ignore"}), item("merged", {...late, merged_into:"assignment"}),
  ];
  expect(unfinishedWork(list, DAY).map(entry => entry.item.id)).toEqual(["personal", "assignment"]);
});

describe("Today headline", () => {
  const assembly = slot("Assembly", "11:00");
  const meeting = { title: "Tutoring", sort: 690 };
  it("opens the earliest school post, including a meeting starting now", () => {
    expect(nextToday([slot("Club", "13:00"), assembly], [meeting, { ...meeting, sort: 660 }], 660)?.item).toBe(assembly.item);
  });
  it("links to Calendar when the next event is personal", () => {
    expect(nextToday([assembly], [meeting], 661)).toEqual({ title: meeting.title, minutes: 690 });
  });
  it("leaves room for the deadline fallback on a quiet day", () => {
    expect(nextToday([slot("No time", null), slot("Work", "18:00", undefined, "deadline"),
      { ...assembly, done: true }], [{ ...meeting, sort: -1 }], 600)).toBeUndefined();
  });
});
