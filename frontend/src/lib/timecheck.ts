/**
 * "Enough time?": compares the work due in the next week with the free time a
 * student usually has, deadline by deadline, so a crunch shows up days ahead.
 * Both sides are estimates and the page says so.
 */
import type { Item } from "../types";
import { addDays, fromISO } from "./time";
import { dueOf } from "./study";

/** Typical study hours a student can find, by weekday (Sun = 0). Today counts half. */
const FREE_HOURS = [2.5, 2, 2, 2, 2, 1, 3];
const DAY_OFF_HOURS = 4;

/** Rough hours to prepare: a test needs review over a few days, a big project more. */
export function hoursFor(item: Item): number {
  const text = `${item.title} ${item.category ?? ""}`.toLowerCase();
  if (/\b(project|essay|presentation|culminating|isu|cpt|report)\b/.test(text)) return 4;
  if (item.category === "test" || /\b(test|exam|quiz|midterm)\b/.test(text)) return /\bquiz\b/.test(text) ? 1 : 3;
  if (item.category === "assignment") return 1.5;
  return 0;
}

export interface TimeCheck {
  verdict: "clear" | "ok" | "tight" | "over";
  needed: number;
  free: number;
  work: { item: Item; due: string; hours: number }[];
  /** The deadline where time first runs short, if it does. */
  crunch: { due: string; needed: number; free: number } | null;
  startWith: Item | null;
}

export function timeCheck(items: Item[], today: string, daysOff: Set<string> = new Set(), days = 7): TimeCheck {
  const end = addDays(today, days - 1);
  const work = items
    .filter((i) => i.status !== "done" && i.status !== "dismissed" && !i.merged_into)
    .map((item) => ({ item, due: dueOf(item) ?? "", hours: hoursFor(item) }))
    .filter((w) => w.hours > 0 && w.due >= today && w.due <= end)
    .sort((a, b) => a.due.localeCompare(b.due) || b.hours - a.hours);

  // Free hours from today up to the day before a date (you can't prepare on the day).
  const freeBefore = (date: string) => {
    let total = 0;
    for (let d = today; d < date; d = addDays(d, 1)) {
      const hours = daysOff.has(d) ? DAY_OFF_HOURS : FREE_HOURS[fromISO(d).getDay()];
      total += d === today ? hours / 2 : hours;
    }
    return total;
  };

  let needed = 0;
  let crunch: TimeCheck["crunch"] = null;
  let worst = 0;
  for (const w of work) {
    needed += w.hours;
    // Something due today or tomorrow still gets this evening.
    const free = Math.max(freeBefore(w.due), FREE_HOURS[fromISO(today).getDay()] / 2);
    worst = Math.max(worst, needed / free);
    if (!crunch && needed > free) crunch = { due: w.due, needed, free };
  }
  const free = freeBefore(addDays(end, 1));
  const verdict = !work.length ? "clear" : crunch ? "over" : worst > 0.75 ? "tight" : "ok";
  return { verdict, needed, free, work, crunch, startWith: work[0]?.item ?? null };
}

/** "1.5 h", "3 h". */
export const hoursText = (hours: number) => `${Number.isInteger(hours) ? hours : hours.toFixed(1)} h`;
