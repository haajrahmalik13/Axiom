import type { Item, StudyBlock } from "../types";
import { calendarBlocks, DEFAULT_LENGTH, schoolHours, type Gap } from "./dayview";
import { entriesByDay, type GoogleEvent } from "./gcal";
import { deadlineOf, endMinutes, eventOf, isNoise, isSchoolworkOrTask, shortTitle, startMinutes } from "./present";
import { isActive, isMassMail } from "./reasons";
import { offOn } from "./schoolInfo";
import { addDays, parseTime, toISO } from "./time";
import { isSession } from "./sessions";
import { hoursFor } from "./timecheck";
import type { SchoolEvent } from "./trudeau";

export const SESSION = 25;
const BREAK = 5;
export interface StudyGoal {
  item: Item;
  due: string;
  cutoff: number | null;
  sessions: number;
  saved: number;
}
export interface WindowOptions {
  start: number;
  end: number;
  limit: number;
  daysOff: Set<string>;
  skip: Set<string>;
}
export const initialWindow = (): WindowOptions => ({
  start: 16 * 60, end: 21 * 60, limit: 2, daysOff: new Set(), skip: new Set(),
});

export function localDue(item: Item, date: string) {
  const raw = item.due_time?.trim() ?? "";
  // The Classroom API supplies the date and clock together in UTC. Don't
  // accidentally convert a new date the student has overridden by hand.
  if (item.due_date && item.due_date !== date) return { due: date, cutoff: null };
  if (/^\d{2}:\d{2} UTC$/.test(raw)) {
    const local = new Date(date + "T" + raw.slice(0, 5) + ":00Z");
    if (Number.isFinite(+local)) return { due: toISO(local), cutoff: local.getHours() * 60 + local.getMinutes() };
  }
  const cutoff = /^\d{1,2}(:\d{2})?\s*(am|pm)?$/i.test(raw) ? parseTime(raw) : null;
  return { due: date, cutoff };
}

export function studyGoals(items: Item[], today: string): StudyGoal[] {
  const until = addDays(today, 7);
  const saved = new Map<string, number>();
  for (const item of items) {
    if (item.study_for && item.event_date && item.status !== "dismissed" && !item.merged_into &&
        (item.event_date >= today || item.status === "done"))
      saved.set(item.study_for, (saved.get(item.study_for) ?? 0) + 1);
  }
  return items.flatMap(item => {
    // Study days are already planned: don't plan study for them again.
    if (isSession(item) || !isSchoolworkOrTask(item) || !isActive(item) || item.offer || isMassMail(item) || item.merged_into ||
        ["TURNED_IN", "RETURNED"].includes(item.submission_state ?? "")) return [];
    const date = deadlineOf(item);
    if (!date) return [];
    const { due, cutoff } = localDue(item, date);
    if (due < today || due > until) return [];
    const count = saved.get(item.id) ?? 0;
    // A starting point to edit, not an estimate of total time to finish.
    const sessions = Math.max(0, (hoursFor(item) >= 2 ? 2 : 1) - count);
    return [{ item, due, cutoff, sessions, saved: count }];
  }).sort((a,b) => a.due.localeCompare(b.due) || (a.cutoff ?? 0) - (b.cutoff ?? 0) ||
    a.item.id.localeCompare(b.item.id));
}

export interface StudyDay {
  date: string;
  starts: number[];
  saved: number;
  untimed: boolean;
}
export function studyWindows(items: Item[], events: GoogleEvent[], school: SchoolEvent[],
  today: string, now: number, options: WindowOptions): StudyDay[] {
  // Hidden calendars still occupy time. All-day notes don't tell us when
  // the student is busy, so flag them for review before saving.
  const meetings = entriesByDay([], events, new Set());
  const scheduled = items.filter(i => !i.merged_into && i.status !== "dismissed" && !i.offer && !isNoise(i) && !isMassMail(i));
  const days: StudyDay[] = [];
  for (let index = 0; index < 7; index++) {
    const date = addDays(today, index);
    const entries = meetings.get(date) ?? [];
    const busy: Gap[] = calendarBlocks(date, entries);
    const bells = schoolHours(date, school);
    if (bells && !offOn(date)) busy.push(bells);
    let untimed = entries.some(e => e.event?.all_day), saved = 0;
    for (const item of scheduled) {
      if (eventOf(item) !== date) continue;
      if (item.study_for) saved++;
      const start = startMinutes(item);
      if (start === null) { untimed = true; continue; }
      busy.push({ start, end: endMinutes(item) ?? start + DEFAULT_LENGTH });
    }
    const starts: number[] = [];
    const earliest = Math.max(options.start, index === 0 ? now + BREAK : 0);
    if (!options.daysOff.has(date)) {
      for (let start = Math.ceil(earliest / 5) * 5; start + SESSION <= options.end; start += 5) {
        if (busy.some(b => start < b.end + BREAK && start + SESSION + BREAK > b.start)) continue;
        if (!options.skip.has(slotKey(date, start))) starts.push(start);
        start += SESSION + BREAK - 5;
      }
    }
    days.push({ date, starts, saved, untimed });
  }
  return days;
}

export const slotKey = (date: string, start: number) => date + "/" + start;
export interface Suggestion { goal: StudyGoal; date: string; start: number }

// All sessions are the same length and available immediately. Each earlier
// deadline's eligible slots are a subset of every later one's. Assign in
// deadline order, using the least-loaded eligible day to spread practice.
export function allocate(goals: StudyGoal[], days: StudyDay[], limit: number) {
  const suggestions: Suggestion[] = [];
  const missing: { goal: StudyGoal; count: number }[] = [];
  const loads = days.map(day => ({ day, used: 0 }));
  const ordered = [...goals].sort((a,b) => a.due.localeCompare(b.due) || (a.cutoff ?? 0) - (b.cutoff ?? 0));
  for (const goal of ordered) {
    const usedDays = new Set<string>();
    for (let n = 0; n < goal.sessions; n++) {
      const choice = loads.filter(({ day, used }) => {
        const start = day.starts[used];
        if (used + day.saved >= limit || start === undefined) return false;
        return day.date < goal.due || (day.date === goal.due && goal.cutoff !== null && start + SESSION <= goal.cutoff);
      }).sort((a,b) => Number(usedDays.has(a.day.date)) - Number(usedDays.has(b.day.date)) ||
        (a.used + a.day.saved) - (b.used + b.day.saved) || a.day.date.localeCompare(b.day.date))[0];
      if (!choice) { missing.push({ goal, count: goal.sessions - n }); break; }
      const { day } = choice;
      usedDays.add(day.date);
      suggestions.push({ goal, date: day.date, start: day.starts[choice.used++] });
    }
  }
  return { suggestions: suggestions.sort((a,b) => a.date.localeCompare(b.date) || a.start - b.start), missing };
}

function hhmm(minutes: number) {
  return [Math.floor(minutes / 60), minutes % 60].map(n => String(n).padStart(2, "0")).join(":");
}
export function plannedBlock({goal, date, start}: Suggestion): StudyBlock {
  const { item } = goal;
  return {
    title: Array.from("Study · " + shortTitle(item)).slice(0, 200).join(""),
    date, kind: "event", start: hhmm(start), end: hhmm(start + SESSION),
    study_for: item.id, deadline: deadlineOf(item)!, due_time: item.due_time ?? null,
    note: [item.course, "Due " + goal.due].filter(Boolean).join(" · ").slice(0, 2000),
  };
}
