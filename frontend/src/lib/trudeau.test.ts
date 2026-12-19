import { describe, expect, it } from "vitest";
import { SCHOOL_CAL, asCalendarEvent, clubGroup, daysOff, eventKind, explainer, filterClubs, joinRuns, meetingDays, nextExams, type Club, type SchoolEvent } from "./trudeau";
import { eventDays } from "./gcal";

const club = (name: string, extra: Partial<Club> = {}): Club => ({
  id: name, name, description: "", meets: null, room: null, open: true, advisors: [],
  email: null, instagram: null, classroom_code: null, ...extra,
});
const ev = (title: string, start: string, end = start, time: string | null = null): SchoolEvent =>
  ({ id: title + start, title, start, end, time, location: null, source: "school" });

describe("clubs", () => {
  it("groups clubs by name first, then by what they say about themselves", () => {
    expect(clubGroup(club("DECA")).group).toBe("Competitions");
    expect(clubGroup(club("Trudeau FBLC")).group).toBe("Competitions");
    expect(clubGroup(club("Art Council")).group).toBe("Councils");
    expect(clubGroup(club("Didomi", { description: "Our school's Christian fellowship" })).group).toBe("Culture & faith");
    expect(clubGroup(club("Youth S.P.A.C.E", { description: "A mental health and wellness group with arts nights" })).group).toBe("Helping others");
    expect(clubGroup(club("Mystery Club")).group).toBe("Hobbies");
  });

  it("explains competition clubs a new student wouldn't know", () => {
    expect(explainer(club("HOSA"))?.text).toMatch(/health/i);
    expect(explainer(club("Trudeau Model United Nations"))?.title).toBe("Model UN");
    expect(explainer(club("Crochet Club"))).toBeNull();
  });

  it("reads meeting days and filters by search, day, group and open", () => {
    const chess = club("Peths Chess Club", { meets: "Monday, Wednesday, biweekly" });
    const deca = club("DECA", { meets: "Every Thursday", open: false });
    expect(meetingDays(chess)).toEqual(["Monday", "Wednesday"]);
    const all = [chess, deca];
    expect(filterClubs(all, { query: "business", group: "", day: "", openOnly: false })).toEqual([deca]);
    expect(filterClubs(all, { query: "", group: "", day: "Wednesday", openOnly: false })).toEqual([chess]);
    expect(filterClubs(all, { query: "", group: "Competitions", day: "", openOnly: true })).toEqual([]);
  });
});

describe("school events", () => {
  const events = [
    ev("Exams", "2027-01-25"), ev("Exams", "2027-01-26"), ev("Exams", "2027-01-27"),
    ev("Math EQAO", "2027-01-15"), ev("PA Day - No School", "2027-02-02"),
    ev("Winter Break", "2026-12-21", "2027-01-01"), ev("Senior Boys Basketball", "2027-01-05", "2027-01-05", "15:30"),
    ev("TSAC Love Week", "2027-02-08", "2027-02-12"), ev("Course Selection Evening", "2027-01-21"),
  ];

  it("sorts events into kinds", () => {
    expect(events.map(eventKind)).toEqual(["exam", "exam", "exam", "exam", "noschool", "noschool", "sports", "tsac", "future"]);
  });

  it("joins one-per-day entries into a single run", () => {
    const exams = joinRuns(events).filter(e => e.title === "Exams");
    expect(exams).toHaveLength(1);
    expect([exams[0].start, exams[0].end]).toEqual(["2027-01-25", "2027-01-27"]);
  });

  it("finds the next exam period and days off from a date", () => {
    expect(nextExams(events, "2026-12-19")?.start).toBe("2027-01-25");
    expect(nextExams(events, "2027-01-28")).toBeNull();
    expect(daysOff(events, "2026-12-22").map(e => e.title)).toEqual(["Winter Break", "PA Day - No School"]);
  });
});

describe("asCalendarEvent", () => {
  it("draws a multi-day day off as an all-day span, green", () => {
    const e = asCalendarEvent({ id: "1", title: "Winter Break - No School", start: "2026-12-21", end: "2027-01-01", time: null, location: null, source: "board" });
    expect(e).toMatchObject({ all_day: true, start: "2026-12-21", end: "2027-01-02", calendar: "YRDSB calendar", calendar_id: SCHOOL_CAL, color: "#8BE3B5" });
    expect(eventDays(e)).toHaveLength(12);
  });
  it("keeps a timed school event on its own day", () => {
    const e = asCalendarEvent({ id: "2", title: "Winter Concert", start: "2027-01-14", end: "2027-01-14", time: "18:30", location: "Cafetorium", source: "school" });
    expect(e).toMatchObject({ all_day: false, start: "2027-01-14T18:30:00", end: null, calendar: "Trudeau calendar" });
    expect(eventDays(e)).toEqual(["2027-01-14"]);
  });
});
