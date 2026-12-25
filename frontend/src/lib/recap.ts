import { XP, sweptDay } from "./xp";
/**
 * The weekly recap: what happened Monday to Sunday, and what's next.
 *
 * Every number comes from real items and real focus sessions. "Finished"
 * counts items marked done that week (PETHS Bulletin notes the day you tick
 * something off). Deadlines that fell in the week are met (done), missed
 * (open and past) or still ahead. Wins are only claimed when they're true.
 */
import type { FocusWeek, Item } from "../types";
import type { IconName } from "../components/Icon";
import { addDays, fromISO } from "./time";
import { cleanCourse, deadlineOf, isNoise } from "./present";
import { daySlots } from "./day";
import { spaceOf } from "./spaces";
import { duration } from "./dayview";
import { markLabel, workStatus } from "./marks";

export interface RecapDay {
  date: string;
  minutes: number;
  done: number;
  isToday: boolean;
  isFuture: boolean;
}

export interface Win { icon: IconName; text: string }

export interface Recap {
  start: string;
  end: string;
  isCurrent: boolean;
  days: RecapDay[];
  finished: Item[];
  met: Item[];
  missed: Item[];
  ahead: Item[];
  focusMinutes: number;
  focusDays: number;
  posts: number;
  filtered: number;
  spaces: { id: string; name: string; count: number }[];
  doneStreak: number;
  /** Marks PETHS Bulletin first saw come back this week. */
  newMarks: Item[];
  wins: Win[];
}

/** The Monday on or before a date. */
export function weekStart(iso: string): string {
  const weekday = (fromISO(iso).getDay() + 6) % 7; // Monday 0 ... Sunday 6
  return addDays(iso, -weekday);
}

function inWeek(date: string | null | undefined, start: string, end: string): boolean {
  return !!date && date >= start && date <= end;
}

export function sweepPoints(days: RecapDay[]): number {
  return days.filter(d => sweptDay({ tasks: d.done, minutes: d.minutes, sessions: Number(d.minutes > 0) })).length * XP.sweep;
}

export function buildRecap(items: Item[], focus: FocusWeek | null, start: string, today: string): Recap {
  const end = addDays(start, 6);
  const real = items.filter((i) => !i.merged_into);
  const finished = real.filter((i) => i.status === "done" && inWeek(i.done_on, start, end));

  const due = real.filter((i) => !isNoise(i) && i.status !== "dismissed" && inWeek(deadlineOf(i), start, end));
  const met = due.filter((i) => i.status === "done");
  const missed = due.filter((i) => i.status !== "done" && deadlineOf(i)! < today);
  const ahead = due.filter((i) => i.status !== "done" && deadlineOf(i)! >= today);

  const minutesOn = new Map((focus?.days ?? []).map((d) => [d.day, d.minutes]));
  const days: RecapDay[] = Array.from({ length: 7 }, (_, n) => {
    const date = addDays(start, n);
    return {
      date,
      minutes: minutesOn.get(date) ?? 0,
      done: finished.filter((i) => i.done_on === date).length,
      isToday: date === today,
      isFuture: date > today,
    };
  });

  const posted = real.filter((i) => i.source !== "me" && inWeek(i.date_posted, start, end));
  const counts = new Map<string, { id: string; name: string; count: number }>();
  for (const item of posted) {
    const space = spaceOf(item);
    if (!space) continue;
    const entry = counts.get(space.id) ?? { id: space.id, name: space.name, count: 0 };
    entry.count++;
    counts.set(space.id, entry);
  }

  const recap: Recap = {
    start, end,
    isCurrent: start <= today && today <= end,
    days, finished, met, missed, ahead,
    focusMinutes: focus?.total_minutes ?? 0,
    focusDays: days.filter((d) => d.minutes > 0).length,
    posts: posted.filter((i) => !isNoise(i)).length,
    filtered: posted.filter(isNoise).length,
    spaces: [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, 3),
    doneStreak: doneStreak(real, today),
    newMarks: real.filter((i) => inWeek(i.mark_seen_on, start, end) && typeof i.assigned_grade === "number"),
    wins: [],
  };
  recap.wins = winsOf(recap);
  return recap;
}

/** Days in a row, ending today or yesterday, on which you finished something. */
export function doneStreak(items: Item[], today: string): number {
  const days = new Set(items.filter((i) => i.status === "done" && i.done_on).map((i) => i.done_on!));
  let day = days.has(today) ? today : addDays(today, -1);
  let count = 0;
  while (days.has(day)) {
    count++;
    day = addDays(day, -1);
  }
  return count;
}

function winsOf(r: Recap): Win[] {
  const wins: Win[] = [];
  for (const item of r.newMarks.slice(0, 2)) {
    const status = workStatus(item, r.end);
    if (status?.kind !== "marked") continue;
    wins.push({ icon: "award", text: `New mark: ${markLabel(status)}${item.course ? ` in ${cleanCourse(item.course)}` : ""}` });
  }
  if (r.met.length && !r.missed.length) {
    wins.push({ icon: "check", text: r.met.length === 1 ? "Your deadline this week: met" : `All ${r.met.length} deadlines this week met` });
  }
  if (r.finished.length >= 3) wins.push({ icon: "award", text: `${r.finished.length} things finished` });
  const best = [...r.days].sort((a, b) => b.minutes - a.minutes)[0];
  if (best && best.minutes >= 30) {
    const name = fromISO(best.date).toLocaleDateString("en-US", { weekday: "long" });
    wins.push({ icon: "timer", text: `Best focus day: ${name}, ${duration(best.minutes)}` });
  }
  if (r.focusDays >= 3) wins.push({ icon: "flag", text: `Focused on ${r.focusDays} different days` });
  if (r.filtered > 0) {
    wins.push({ icon: "shield", text: `${r.filtered} junk ${r.filtered === 1 ? "message" : "messages"} kept out of your way` });
  }
  return wins;
}

/** The week after: open deadlines and events, and the busiest day. */
export function nextWeek(items: Item[], start: string) {
  const days = Array.from({ length: 7 }, (_, n) => {
    const date = addDays(start, n);
    return { date, slots: daySlots(items, date).filter((s) => !s.done) };
  });
  const slots = days.flatMap((d) => d.slots);
  const busiest = [...days].sort((a, b) => b.slots.length - a.slots.length)[0];
  return {
    deadlines: slots.filter((s) => s.kind === "deadline").length,
    events: slots.filter((s) => s.kind === "event").length,
    busiest: busiest && busiest.slots.length >= 2 ? { date: busiest.date, count: busiest.slots.length } : null,
    first: days.flatMap((d) => d.slots.map((s) => ({ ...s, date: d.date }))).slice(0, 4),
  };
}
