import { datesOf, isActive } from "./reasons";
import { shortTitle } from "./present";
import { addDays, formatTime, fromISO, parseTime, toISO } from "./time";
import type { GoogleEvent } from "./gcal";
import type { Item } from "../types";

export interface Preferences {
  enabled: boolean;
  lead: number;
  deadlineHour: number;
  google: boolean;
  titles: boolean;
}

export const defaults: Preferences = { enabled: false, lead: 15, deadlineHour: 18, google: false, titles: false };

export interface Reminder {
  id: string;
  at: number;
  message: string;
  item?: string;
  day: string;
}

function localTime(day: string, minutes: number) {
  const date = fromISO(day);
  date.setHours(0, minutes, 0, 0);
  return date.getTime();
}

// Store absolute instants for the OS. Calendar-day arithmetic stays in local time across DST.
export function planReminders(items: Item[], events: GoogleEvent[], prefs: Preferences): Reminder[] {
  if (!prefs.enabled) return [];
  const plans: Reminder[] = [];
  function add(id: string, title: string, day: string, at: number, action: string, item?: string) {
    if (!Number.isFinite(at)) return;
    plans.push({ id, day, at, item, message: prefs.titles ? title.slice(0, 100) + " · " + action : action });
  }
  function event(id: string, title: string, day: string, start: number | null, item?: string) {
    if (start === null) return add(id, title, day, localTime(day, 8 * 60), "Event today", item);
    const time = new Date(start);
    const at = start - prefs.lead * 60_000;
    const when = toISO(new Date(at)) === day ? "at" : "tomorrow at";
    add(id, title, day, at, "Event " + when + " " + formatTime(time.getHours() * 60 + time.getMinutes()), item);
  }
  for (const item of items) {
    if (!isActive(item) || item.merged_into || item.submission_state === "TURNED_IN" || item.submission_state === "RETURNED") continue;
    for (const { date, kind } of datesOf(item)) {
      const id = kind + ":" + item.id;
      if (kind === "deadline") {
        const utc = item.due_date === date && item.due_time?.match(/^(\d{2}:\d{2}) UTC$/);
        const day = utc ? toISO(new Date(date + "T" + utc[1] + ":00Z")) : date;
        add(id, shortTitle(item), day, localTime(addDays(day, -1), prefs.deadlineHour * 60), "Due tomorrow", item.id);
      } else {
        const minutes = parseTime(item.event_time);
        event(id, shortTitle(item), date, minutes === null ? null : localTime(date, minutes), item.id);
      }
    }
  }
  if (prefs.google) for (const e of events) {
    const start = e.all_day ? null : Date.parse(e.start);
    const day = start === null ? e.start.slice(0, 10) : toISO(new Date(start));
    event("google:" + e.calendar_id + ":" + e.id, e.title, day, start);
  }
  return plans.sort((a,b) => a.at - b.at);
}

export function nextReminders(plans: Reminder[], now: number) {
  return plans.filter(plan => plan.at > now).slice(0, 48);
}

// A short catch-up window covers sleeping browser tabs without replaying old alerts.
export function dueReminders(plans: Reminder[], now: number) {
  return plans.filter(plan => plan.at <= now && plan.at > now - 90_000);
}
