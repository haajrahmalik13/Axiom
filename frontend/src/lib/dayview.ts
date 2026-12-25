/**
 * Turns a day's slots into the rows of Today's timeline.
 *
 * Between timed events, stretches of an hour or more become "free" rows, so
 * a quiet day reads as "free until 3 PM" instead of an empty page. Each free
 * row can carry an idea: an upcoming deadline worth starting early. Ideas
 * only ever come from the student's real items, nearest due date first.
 */
import type { Item } from "../types";
import type { Slot } from "./day";
import { endMinutes, isNoise, isSchoolworkOrTask } from "./present";
import { datesOf, isPromotion } from "./reasons";
import type { Entry as CalendarEntry } from "./gcal";
import { addDays, toISO } from "./time";
import { effortOf } from "./effort";
import { oncePerTest } from "./sessions";
import { eventKind, type SchoolEvent } from "./trudeau";

export const DAY_START = 8 * 60;   // free time is counted from 8 AM ...
export const DAY_END = 22 * 60;    // ... to 10 PM
export const DEFAULT_LENGTH = 60;  // an event with no end time counts as an hour
export const MIN_FREE = 60;        // shorter gaps aren't worth calling free time
export const IDEA_WINDOW = 14;     // ideas come from deadlines in the next two weeks

export interface Gap { start: number; end: number }

// Regular PETHS bells, https://trudeau-hs.yrdsb.ca/. Leave the school day
// alone unless the public calendar explicitly marks a day off.
export function schoolHours(date: string, dates: SchoolEvent[]): Gap | undefined {
  const day = new Date(date + "T12:00:00").getDay();
  if (day === 0 || day === 6 || dates.some(e => e.start <= date && date <= e.end && eventKind(e) === "noschool")) return;
  return { start: 8 * 60 + 10, end: 14 * 60 + 50 };
}
export interface Idea { item: Item; due: string }

export type Entry =
  | { kind: "slot"; slot: Slot }
  | { kind: "free"; gap: Gap; idea: Idea | null }
  | { kind: "calendar"; entry: CalendarEntry }
  | { kind: "now" };

/** Clip timed Google events to this local date, including overnight plans. */
export function calendarBlocks(day: string, entries: CalendarEntry[]): Gap[] {
  return entries.flatMap(({ event }) => {
    if (!event || event.all_day) return [];
    const from = new Date(event.start);
    const to = event.end ? new Date(event.end) : new Date(+from + DEFAULT_LENGTH * 60_000);
    return [{
      start: toISO(from) < day ? 0 : from.getHours() * 60 + from.getMinutes(),
      end: toISO(to) > day ? 1440 : to.getHours() * 60 + to.getMinutes(),
    }];
  });
}

/** Only bring back unfinished work. A past club sign-up isn't late homework. */
export function unfinishedWork(items: Item[], today: string) {
  return items.flatMap(item => {
    if (isNoise(item) || item.merged_into || (item.status ?? "open") !== "open") return [];
    if (!isSchoolworkOrTask(item)) return [];
    return datesOf(item).filter(d => d.kind === "deadline" && d.date < today)
      .map(d => ({ item, date: d.date }));
  }).sort((a, b) => b.date.localeCompare(a.date));
}

/** now: minutes after midnight if the day is today (free time starts then), else null. */
export function freeGaps(slots: Slot[], now: number | null, school?: Gap, blocks: Gap[] = []): Gap[] {
  const busy = slots
    .filter((s) => s.minutes !== null)
    .map((s) => ({ start: s.minutes!, end: endMinutes(s.item) ?? s.minutes! + DEFAULT_LENGTH }))
    .concat(school ? [school] : [], blocks)
    .sort((a, b) => a.start - b.start);
  const gaps: Gap[] = [];
  let cursor = now === null ? DAY_START : Math.max(DAY_START, Math.ceil(now / 15) * 15);
  for (const block of busy) {
    const start = Math.min(block.start, DAY_END);
    if (start - cursor >= MIN_FREE) gaps.push({ start: cursor, end: start });
    cursor = Math.max(cursor, block.end);
  }
  if (DAY_END - cursor >= MIN_FREE) gaps.push({ start: cursor, end: DAY_END });
  return gaps;
}

/** Open deadlines after `date`, soonest first, bigger work first on the same day. */
export function ideasFor(items: Item[], date: string): Idea[] {
  const last = addDays(date, IDEA_WINDOW);
  const ideas: (Idea & { effort: number })[] = [];
  for (const item of items) {
    // Never suggest ads: promotions and junk are left out, like everywhere else.
    if (isNoise(item) || isPromotion(item) || item.merged_into || (item.status ?? "open") !== "open") continue;
    for (const { date: due, kind } of datesOf(item)) {
      if (kind === "deadline" && due > date && due <= last) ideas.push({ item, due, effort: effortOf(item, kind) });
    }
  }
  ideas.sort((a, b) => a.due.localeCompare(b.due) || b.effort - a.effort);
  return oncePerTest(ideas, (i) => i.item)
    .map(({ item, due }) => ({ item, due }));
}

/**
 * The timeline's rows in order: things with no time first, then events and
 * free stretches by start time, with a "now" marker if the day is today.
 */
export function dayEntries(slots: Slot[], ideas: Idea[], now: number | null, school?: Gap, calendar: CalendarEntry[] = [], blocks: Gap[] = []): Entry[] {
  const untimed: Entry[] = slots.filter((s) => s.minutes === null).map((slot) => ({ kind: "slot", slot }));
  const meetings = calendar.map(entry => ({ at: entry.sort, entry: { kind: "calendar", entry } as Entry }));
  untimed.push(...meetings.filter(m => m.at < 0).map(m => m.entry));
  const timed: { at: number; entry: Entry }[] = [
    ...slots.filter((s) => s.minutes !== null).map((slot) => ({ at: slot.minutes!, entry: { kind: "slot", slot } as Entry })),
    ...meetings.filter(m => m.at >= 0),
    ...freeGaps(slots, now, school, blocks).map((gap, i) => ({ at: gap.start, entry: { kind: "free", gap, idea: ideas[i] ?? null } as Entry })),
  ].sort((a, b) => a.at - b.at);

  const rows = timed.map((t) => t.entry);
  if (now !== null) {
    const next = timed.findIndex((t) => t.at >= now);
    rows.splice(next === -1 ? rows.length : next, 0, { kind: "now" });
  }
  return [...untimed, ...rows];
}

/** "45 min", "2h", "3h 30m". */
export function duration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

/** Earliest timed event left today. Prefer a school post over a calendar
 * copy at the same time so the student can open its details. */
export function nextToday(slots: Slot[], meetings: Pick<CalendarEntry, "sort" | "title">[], now: number) {
  let next: { minutes: number; title: string; item?: Slot["item"] } | undefined;
  for (const { kind, minutes, done, item } of slots) {
    if (done || kind !== "event" || minutes === null || minutes < now) continue;
    if (!next || minutes < next.minutes) next = { minutes, title: item.title, item };
  }
  for (const { sort, title } of meetings) {
    if (sort >= now && (!next || sort < next.minutes)) next = { minutes: sort, title };
  }
  return next;
}
