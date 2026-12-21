/**
 * Points, levels, streaks and badges, all worked out from real work: tasks
 * ticked off and focus sessions finished this school year. Nothing is bought,
 * random or lost. Weekends and days off never break a streak.
 */
import type { IconName } from "../components/Icon";
import type { FocusSessionLog, Item } from "../types";
import { addDays } from "./time";
import { isSchoolDay } from "./schoolInfo";

export const SEASON_START = "2026-09-01";
export const XP = { task: 25, focusMinute: 2, focusDay: 10 } as const;

const TITLES = ["Rookie", "Regular", "Hustler", "Grinder", "Scholar", "Ace", "Elite", "Legend", "Trudeau Legend"];

/** XP needed to go from `level` to the next one. */
export const levelSize = (level: number) => 100 + 60 * (level - 1);

export function levelFor(xp: number): { level: number; into: number; size: number; title: string } {
  let level = 1;
  let left = Math.max(0, Math.floor(xp));
  while (left >= levelSize(level)) {
    left -= levelSize(level);
    level++;
  }
  return { level, into: left, size: levelSize(level), title: TITLES[Math.min(level, TITLES.length) - 1] };
}

export interface Badge { id: string; name: string; icon: IconName; earned: boolean; goal: string }

export interface Progress {
  xp: number;
  level: number;
  into: number;
  size: number;
  title: string;
  todayXp: number;
  streak: number;
  /** Today already counts toward the streak. */
  streakSafe: boolean;
  tasks: number;
  focusMinutes: number;
  badges: Badge[];
}

const doneThisSeason = (items: Item[]) =>
  items.filter((i) => i.status === "done" && !i.merged_into && i.done_on && i.done_on >= SEASON_START);

export function progress(items: Item[], sessions: FocusSessionLog[], today: string): Progress {
  const done = doneThisSeason(items);
  const focus = sessions.filter((s) => s.day >= SEASON_START && s.minutes > 0);
  const focusMinutes = focus.reduce((sum, s) => sum + s.minutes, 0);
  const focusDays = new Set(focus.map((s) => s.day));
  const xp = done.length * XP.task + focusMinutes * XP.focusMinute + focusDays.size * XP.focusDay;

  const todayFocus = focus.filter((s) => s.day === today);
  const todayXp = done.filter((i) => i.done_on === today).length * XP.task
    + todayFocus.reduce((sum, s) => sum + s.minutes, 0) * XP.focusMinute
    + (todayFocus.length ? XP.focusDay : 0);

  const active = new Set([...done.map((i) => i.done_on!), ...focusDays]);
  const { count: streak, safe: streakSafe } = streakOf(active, today);

  const perDay = new Map<string, number>();
  for (const s of focus) perDay.set(s.day, (perDay.get(s.day) ?? 0) + s.minutes);
  const longest = Math.max(0, ...focus.map((s) => s.minutes));
  const bestDay = Math.max(0, ...perDay.values());
  const badges: Badge[] = [
    { id: "first", name: "First win", icon: "check", earned: done.length >= 1, goal: "Finish a task" },
    { id: "ice", name: "Ice breaker", icon: "timer", earned: focus.length >= 1, goal: "Finish a focus session" },
    { id: "roll", name: "On a roll", icon: "sparkle", earned: streak >= 3, goal: "3-day streak" },
    { id: "ten", name: "Ten down", icon: "award", earned: done.length >= 10, goal: "Finish 10 tasks" },
    { id: "deep", name: "Deep dive", icon: "flask", earned: longest >= 50, goal: "50 minutes in one go" },
    { id: "hour", name: "Power hour", icon: "clock", earned: bestDay >= 60, goal: "1 hour of focus in a day" },
    { id: "unstoppable", name: "Unstoppable", icon: "trophy", earned: streak >= 10, goal: "10-day streak" },
    { id: "fifty", name: "Half century", icon: "trophy", earned: done.length >= 50, goal: "Finish 50 tasks" },
  ];
  return { xp, ...levelFor(xp), todayXp, streak, streakSafe, tasks: done.length, focusMinutes, badges };
}

/**
 * Days in a row with real work. Today only counts once you've done something;
 * until then yesterday's streak is still alive. Days without school are
 * skipped, so a weekend off never breaks it.
 */
export function streakOf(active: Set<string>, today: string): { count: number; safe: boolean } {
  const safe = active.has(today);
  let day = safe ? today : addDays(today, -1);
  let count = 0;
  for (let i = 0; i < 400; i++) {
    if (active.has(day)) count++;
    else if (isSchoolDay(day)) break;
    day = addDays(day, -1);
  }
  return { count, safe };
}

/** What a finished task or session is worth, for the celebration. */
export const taskXp = () => XP.task;
export const focusXp = (minutes: number, firstToday: boolean) => minutes * XP.focusMinute + (firstToday ? XP.focusDay : 0);
