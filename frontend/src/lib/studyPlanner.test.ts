import { describe, expect, it } from "vitest";
import type { Item } from "../types";
import type { GoogleEvent } from "./gcal";
import { addDays, toISO } from "./time";
import {
  allocate, initialWindow, localDue, plannedBlock, slotKey, studyGoals, studyWindows,
  type StudyDay, type StudyGoal,
} from "./studyPlanner";

const today = "2026-12-14";
const tomorrow = addDays(today, 1);
const item = (id: string, values: Partial<Item> = {}): Item => ({
  id, title: "Biology test", source: "classroom", deadline: tomorrow, priority: "high",
  content: "", date_posted: today, ...values,
});
const event: GoogleEvent = {
  id: "event", calendar_id: "p", calendar: "Personal", color: null, link: null,
  all_day: false, title: "Tutoring", location: null, start: today + "T16:15", end: today + "T17:00",
};

describe("planning around real days", () => {
  it("keeps the source deadline and converts UTC including a possible date change", () => {
    const local = new Date(tomorrow + "T02:00:00Z");
    const task = item("test", { due_date: tomorrow, due_time: "02:00 UTC" });
    expect(localDue(task, tomorrow)).toEqual({ due: toISO(local), cutoff: local.getHours() * 60 });
    expect(localDue(task, today)).toEqual({ due: today, cutoff: null });
    expect(localDue(item("a", { due_time: "5:15 pm" }), tomorrow).cutoff).toBe(1035);
  });

  it("filters non-work, completed, merged, returned and distant items", () => {
    const hidden: Partial<Item>[] = [
      { status: "done" }, { status: "dismissed" }, { submission_state: "TURNED_IN" },
      { submission_state: "RETURNED" }, { merged_into: "other" }, { offer: true },
      { priority: "ignore" }, { deadline: addDays(today, 8) }, { registration_deadline: tomorrow },
      { source: "gmail", category: "club" }, { deadline: addDays(today, -1) },
    ];
    expect(studyGoals(hidden.map((v,i) => item(String(i), v)), today)).toEqual([]);
    expect(studyGoals([item("a", { source: "me", deadline: addDays(today, 7) })], today)).toHaveLength(1);
  });

  it("protects classes, five-minute breaks, days off and the current clock", () => {
    const options = { ...initialWindow(), start: 480, daysOff: new Set([tomorrow]) };
    const days = studyWindows([], [], [], today, 905, options);
    expect(days).toHaveLength(7);
    expect(days[0].starts[0]).toBe(910);
    expect(days[1].starts).toEqual([]);
    expect(days[2].starts[0]).toBe(895);
    expect(days[5].starts[0]).toBe(480);
  });

  it("accounts for timed conflicts, flags all-day items and skips a full slot", () => {
    const busy = item("meeting", { event_date: today, event_time: "17:30", source: "me", deadline: null });
    const allDay = { ...event, id: "day", all_day: true, start: today, end: tomorrow };
    const options = initialWindow();
    const first = () => studyWindows([busy], [event, allDay], [], today, 0, options)[0];
    expect(first().untimed).toBe(true);
    expect(first().starts[0]).toBe(1115);
    options.skip.add(slotKey(today, 1115));
    expect(first().starts[0]).toBe(1145);
  });

  it("honours the daily cap and counts saved work when replanning", () => {
    const saved = item("saved", { source: "me", study_for: "quiz", deadline: null, event_date: today,
      event_time: "19:00", end_time: "19:25" });
    const items = [item("quiz"), saved];
    const goals = studyGoals(items, today);
    const days = studyWindows(items, [], [], today, 0, initialWindow());
    expect(goals[0]).toMatchObject({ saved: 1, sessions: 1 });
    expect(allocate(goals, days, 1).missing[0].count).toBe(1);
    expect(plannedBlock(allocate(goals, days, 2).suggestions[0])).toMatchObject({
      study_for: "quiz", deadline: tomorrow, date: today, start: "16:00", end: "16:25", kind: "event",
    });
  });

  it("uses exact cutoffs, schedules date-only work before its day and spreads practice", () => {
    const days = studyWindows([], [], [], today, 0, initialWindow());
    const goals = studyGoals([item("a", {deadline: today, due_time: "16:25"}),
      item("b", {deadline: today}), item("c", {deadline: addDays(today, 4)})], today);
    const plan = allocate(goals, days, 2);
    expect(plan.missing.map(m => [m.goal.item.id, m.count])).toEqual([["b", 2], ["a", 1]]);
    expect(new Set(plan.suggestions.map(s => s.date)).size).toBe(3);
  });
});

// Independent oracle. For each request, try leaving it out and every
// permissible unused slot. Four time slots keep exhaustive search cheap.
function optimum(deadlines: number[], available: number): number {
  if (!deadlines.length) return 0;
  const [deadline, ...rest] = deadlines;
  let best = optimum(rest, available);
  for (let s = 0; s < deadline; s++) {
    if (available & (1 << s)) best = Math.max(best, 1 + optimum(rest, available ^ (1 << s)));
  }
  return best;
}

it("matches exhaustive search for all 2,000 three-request, four-slot cases", () => {
  const slots = [today, tomorrow].flatMap(date => [960, 990].map(start => ({ date, start })));
  for (let mask = 0; mask < 16; mask++) {
    const days: StudyDay[] = [today, tomorrow].map(date => ({
      date, saved: 0, untimed: false,
      starts: slots.filter((s,i) => s.date === date && (mask & (1 << i))).map(s => s.start),
    }));
    for (let code = 0; code < 125; code++) {
      const deadlines = [code % 5, Math.floor(code / 5) % 5, Math.floor(code / 25)];
      const goals: StudyGoal[] = deadlines.map((d,i) => ({
        item: item(String(i)), sessions: 1, saved: 0,
        due: d ? slots[d - 1].date : today, cutoff: d ? slots[d - 1].start + 25 : null,
      }));
      const { suggestions } = allocate(goals, days, 2);
      expect(suggestions.length).toBe(optimum(deadlines, mask));
      let unused = mask;
      for (const suggestion of suggestions) {
        const i = slots.findIndex(s => s.date === suggestion.date && s.start === suggestion.start);
        expect(i >= 0 && i < deadlines[Number(suggestion.goal.item.id)] && !!(unused & (1 << i))).toBe(true);
        unused ^= 1 << i;
      }
    }
  }
});
