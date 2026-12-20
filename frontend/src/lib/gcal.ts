/**
 * The calendar page's data: Axiom's own dated items and the student's Google
 * Calendar events, merged into one list per day.
 */
import type { Item } from "../types";
import { addDays, formatTime, fromISO, toISO } from "./time";
import { datesOf } from "./reasons";
import { isNoise, shortTitle, startMinutes, timeRange } from "./present";

export interface GoogleEvent {
  id: string;
  calendar: string;
  calendar_id: string;
  color: string | null;
  title: string;
  location: string | null;
  all_day: boolean;
  start: string;   // all-day: "YYYY-MM-DD"; timed: ISO with offset
  end: string | null;
  link: string | null;
}

export interface GoogleCalendarInfo { id: string; name: string | null; color: string | null }

export type CalendarStatus = "ok" | "needs_permission" | "api_disabled" | "not_connected";

export interface GoogleCalendarResult { status: CalendarStatus; calendars: GoogleCalendarInfo[]; events: GoogleEvent[] }

/** The source id used for Axiom's own items in the calendar filter. */
export const AXIOM = "axiom";

export interface Entry {
  key: string;
  kind: "deadline" | "event" | "google";
  title: string;
  when: string | null;     // "Due", "3 – 4 PM", null for all-day
  sort: number;            // minutes after midnight; all-day and due first
  color: string | null;
  source: string;          // AXIOM or a Google calendar id
  item?: Item;
  event?: GoogleEvent;
  done?: boolean;
}

const minutesOf = (d: Date) => d.getHours() * 60 + d.getMinutes();

/** The local days an event covers. Google's all-day end date is exclusive. */
export function eventDays(event: GoogleEvent): string[] {
  if (event.all_day) {
    const first = event.start.slice(0, 10);
    const last = event.end ? addDays(event.end.slice(0, 10), -1) : first;
    return spanDays(first, last < first ? first : last);
  }
  const start = new Date(event.start);
  const end = event.end ? new Date(event.end) : start;
  // An event ending at exactly midnight doesn't spill into the next day.
  const lastMoment = end > start ? new Date(end.getTime() - 1) : start;
  return spanDays(toISO(start), toISO(lastMoment));
}

function spanDays(first: string, last: string): string[] {
  const days: string[] = [];
  for (let d = first; d <= last && days.length < 62; d = addDays(d, 1)) days.push(d);
  return days;
}

/** "3 – 4 PM" on its first day, "Ends 11 AM" on its last, "All day" between. */
export function eventTime(event: GoogleEvent, day: string): string | null {
  if (event.all_day) return null;
  const start = new Date(event.start);
  const end = event.end ? new Date(event.end) : null;
  const startsToday = toISO(start) === day;
  const endsToday = end ? toISO(new Date(end.getTime() - 1)) === day : startsToday;
  if (startsToday && endsToday) {
    if (!end || end <= start) return formatTime(minutesOf(start));
    const [a, b] = [minutesOf(start), minutesOf(end)];
    const sameHalf = (a < 720) === (b < 720) && b !== 0;
    const startText = formatTime(a);
    return `${sameHalf ? startText.replace(/ [AP]M$/, "") : startText} – ${formatTime(b)}`;
  }
  if (startsToday) return `From ${formatTime(minutesOf(start))}`;
  if (endsToday && end) return `Until ${formatTime(minutesOf(end))}`;
  return null;
}

/** Everything on each day: deadlines, events, your own tasks and Google events. */
export function entriesByDay(items: Item[], events: GoogleEvent[], hidden: Set<string>): Map<string, Entry[]> {
  const map = new Map<string, Entry[]>();
  const put = (day: string, entry: Entry) => map.set(day, [...(map.get(day) ?? []), entry]);

  if (!hidden.has(AXIOM)) {
    for (const item of items) {
      if (item.merged_into || isNoise(item) || item.status === "dismissed") continue;
      for (const { date, kind } of datesOf(item)) {
        const start = kind === "event" ? startMinutes(item) : null;
        put(date, {
          key: `${kind}-${item.id}`, kind, title: shortTitle(item), source: AXIOM, color: null, item,
          when: kind === "deadline" ? "Due" : timeRange(item), sort: kind === "deadline" ? -1 : start ?? -0.5,
          done: item.status === "done",
        });
      }
    }
  }
  for (const event of events) {
    if (hidden.has(event.calendar_id)) continue;
    for (const day of eventDays(event)) {
      const startsToday = !event.all_day && toISO(new Date(event.start)) === day;
      put(day, {
        key: `g-${event.id}-${day}`, kind: "google", title: event.title, source: event.calendar_id,
        color: event.color, event, when: eventTime(event, day),
        sort: startsToday ? minutesOf(new Date(event.start)) : -0.5,
      });
    }
  }
  for (const list of map.values()) list.sort((a, b) => a.sort - b.sort || a.title.localeCompare(b.title));
  return map;
}

/** The Monday on or before the first of the month, then six full weeks. */
export function monthGrid(month: string): string[] {
  const first = fromISO(`${month}-01`);
  const offset = (first.getDay() + 6) % 7;
  const start = addDays(`${month}-01`, -offset);
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

/** The next few things after a day, for the agenda when a day is empty. */
export function nextUp(byDay: Map<string, Entry[]>, after: string, limit = 5): { day: string; entry: Entry }[] {
  return [...byDay.entries()]
    .filter(([day]) => day > after)
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([day, entries]) => entries.filter((e) => !e.done).map((entry) => ({ day, entry })))
    // A multi-day event once, on its first day.
    .filter(({ entry }, i, all) => !entry.event || all.findIndex((x) => x.entry.event?.id === entry.event?.id) === i)
    .slice(0, limit);
}

export function calendarWeek(day: string) {
  const monday = addDays(day, -((fromISO(day).getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** Unfinished due dates, independent of which month is on screen. */
export function deadlines(byDay: Map<string, Entry[]>, today: string) {
  const groups = [...byDay].sort(([a], [b]) => a.localeCompare(b))
    .map(([date, entries]) => ({ date, entries: entries.filter(e => e.kind === "deadline" && !e.done) }))
    .filter(g => g.entries.length);
  return {
    past: groups.filter(g => g.date < today).reverse(),
    upcoming: groups.filter(g => g.date >= today),
  };
}

const HIDDEN_KEY = "axiom:calendar-hidden";

export function loadHidden(): Set<string> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? "[]");
    return new Set(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

export function saveHidden(hidden: Set<string>) {
  try { localStorage.setItem(HIDDEN_KEY, JSON.stringify([...hidden])); } catch { /* private mode */ }
}
