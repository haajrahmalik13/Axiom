import type { Item } from "../types";
import { addDays, daysBetween, fromISO, shortDate } from "./time";
import { deadlineOf, eventOf, isClosed, isNoise, nextDate, startMinutes, timeRange } from "./present";

export type Tone = "amber" | "iris" | "jade" | "rose" | "muted";
export interface Reason { text: string; tone: Tone }

const RANK: Record<string, number> = { high: 0, medium: 1, low: 2, expired: 3, ignore: 4 };

/** Items that still need attention: not junk, not done or dismissed. */
export function isActive(item: Item): boolean {
  return !isNoise(item) && !isClosed(item);
}

function weekday(iso: string): string {
  return fromISO(iso).toLocaleDateString("en-US", { weekday: "short" });
}

/**
 * Plain-language reasons for where an item sits, built from the same facts the
 * backend's priority rules use (backend/priority.py), so the explanation always
 * matches the decision.
 */
export function reasonsFor(item: Item, today: string, includeActions = true): Reason[] {
  const reasons: Reason[] = [];
  const deadline = deadlineOf(item);
  const event = eventOf(item);
  const time = timeRange(item);

  if (deadline) {
    const days = daysBetween(today, deadline);
    if (days < 0) reasons.push({ text: `Deadline passed on ${shortDate(deadline)}`, tone: "muted" });
    else if (days === 0) reasons.push({ text: "Due today", tone: "rose" });
    else if (days === 1) reasons.push({ text: "Due tomorrow", tone: "rose" });
    else reasons.push({ text: `Due in ${days} days · ${weekday(deadline)} ${shortDate(deadline)}`, tone: days <= 7 ? "amber" : "muted" });
  }
  if (event && event !== deadline) {
    const days = daysBetween(today, event);
    const at = time ? ` at ${time}` : "";
    if (days < 0) reasons.push({ text: `Took place ${shortDate(event)}`, tone: "muted" });
    else if (days === 0) reasons.push({ text: `Happening today${at}`, tone: "iris" });
    else if (days === 1) reasons.push({ text: `Tomorrow${at}`, tone: "iris" });
    else reasons.push({ text: `In ${days} days · ${weekday(event)} ${shortDate(event)}${at}`, tone: "iris" });
  }
  if (includeActions) for (const action of item.actions ?? []) reasons.push({ text: action, tone: "jade" });
  if (item.category === "academic") reasons.push({ text: "Schoolwork", tone: "muted" });
  if (item.category === "opportunity") reasons.push({ text: "Opportunity", tone: "muted" });
  if (item.category === "club") reasons.push({ text: "Club activity", tone: "muted" });
  return reasons;
}

/** One sentence naming the priority rule that applied (see backend/priority.py). */
export function priorityRule(item: Item): string | null {
  switch (item.priority) {
    case "high": return "High: due within 2 days, a big task within 3, or something to do by tomorrow.";
    case "medium": return "Medium: something due or happening within the week.";
    case "low": return "Low: nothing here needs you soon.";
    case "expired": return "Past: every date in it has gone by.";
    case "ignore": return "Filtered: looks like automated or promotional mail.";
    default: return null;
  }
}

/**
 * The single item most worth doing next: highest priority first; then things
 * with a deadline (work to do) before events (places to be); then soonest.
 */
/**
 * Email from outside school that isn't about schoolwork, a club or an
 * opportunity (a survey, a product launch). It can stay in the Inbox, but it
 * should never be the one thing Today tells a student to do next.
 */
/**
 * General mail sent through a mailing list: newsletters and contests like
 * "Win a MacBook Pro". Its dates aren't the student's plans. Mail filed as
 * an opportunity, a club or schoolwork is kept.
 */
export function isMassMail(item: Item): boolean {
  return item.source === "gmail" && !!item.bulk && (item.category ?? "general") === "general" && !item.course;
}

export function isPromotion(item: Item): boolean {
  return item.source === "gmail" && (item.category ?? "general") === "general" && !item.course;
}

export function nextUp(items: Item[], today: string): Item | null {
  // Something to *do*: a deadline, or schoolwork. A spirit-day slide is
  // worth seeing in the agenda, but it isn't the next task.
  const isTask = (item: Item) => Boolean(deadlineOf(item)) || item.category === "academic" || item.source === "classroom";
  const candidates = items.filter((item) =>
    isActive(item) && nextDate(item, today) && item.priority !== "expired" && !isPromotion(item) && isTask(item));
  const hasDeadline = (item: Item) => (deadlineOf(item) && deadlineOf(item)! >= today ? 0 : 1);
  candidates.sort((a, b) =>
    (RANK[a.priority ?? ""] ?? 5) - (RANK[b.priority ?? ""] ?? 5)
    || hasDeadline(a) - hasDeadline(b)
    || nextDate(a, today)!.date.localeCompare(nextDate(b, today)!.date)
    || (startMinutes(a) ?? 9999) - (startMinutes(b) ?? 9999));
  return candidates[0] ?? null;
}

export interface DayLoad {
  date: string;
  deadlines: Item[];
  events: Item[];
}

/**
 * Each date an item puts on the student's schedule: its deadline and its
 * event, if they differ. An offer ("shift available Tuesday, let me know")
 * puts none there: it's an option, listed with opportunities.
 */
export function datesOf(item: Item): { date: string; kind: "deadline" | "event" }[] {
  if (item.offer || isMassMail(item)) return [];
  const out: { date: string; kind: "deadline" | "event" }[] = [];
  const deadline = deadlineOf(item);
  const event = eventOf(item);
  if (deadline) out.push({ date: deadline, kind: "deadline" });
  if (event && event !== deadline) out.push({ date: event, kind: "event" });
  return out;
}

/** What lands on each of the next `days` days, starting today. */
export function workload(items: Item[], today: string, days: number): DayLoad[] {
  const result: DayLoad[] = Array.from({ length: days }, (_, i) => ({
    date: addDays(today, i), deadlines: [], events: [],
  }));
  const index = new Map(result.map((day, i) => [day.date, i]));
  for (const item of items) {
    if (!isActive(item)) continue;
    for (const { date, kind } of datesOf(item)) {
      const i = index.get(date);
      if (i === undefined) continue;
      (kind === "deadline" ? result[i].deadlines : result[i].events).push(item);
    }
  }
  for (const day of result) {
    day.events.sort((a, b) => (startMinutes(a) ?? 9999) - (startMinutes(b) ?? 9999));
  }
  return result;
}
