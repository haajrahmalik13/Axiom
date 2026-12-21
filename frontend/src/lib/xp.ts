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
export const XP = { task: 25, focusMinute: 2, focusDay: 10, sweep: 20 } as const;

/** Today's three small goals. Clearing all three is a "daily sweep" worth a bonus. */
export interface Quest { id: "task" | "melt" | "fifty"; label: string; done: boolean; have: number; need: number }

/** Quests for one day, from that day's finished tasks and focus minutes. */
export function questsFor(tasks: number, focusMinutes: number, sessions: number): Quest[] {
  const earned = tasks * XP.task + focusMinutes * XP.focusMinute + (sessions ? XP.focusDay : 0);
  return [
    { id: "task", label: "Tick off a task", have: Math.min(tasks, 1), need: 1, done: tasks >= 1 },
    { id: "melt", label: "Melt an ice cube", have: Math.min(sessions, 1), need: 1, done: sessions >= 1 },
    { id: "fifty", label: "Earn 50 XP", have: Math.min(earned, 50), need: 50, done: earned >= 50 },
  ];
}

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
  quests: Quest[];
  /** Days this year with all three quests cleared. */
  sweeps: number;
  /** Today's tally, so a celebration can tell when a sweep was just cleared. */
  day: DayTally;
}

export interface DayTally { tasks: number; minutes: number; sessions: number }

/** All three of a day's quests are done. */
export const sweptDay = (t: DayTally) => questsFor(t.tasks, t.minutes, t.sessions).every((q) => q.done);

const doneThisSeason = (items: Item[]) =>
  items.filter((i) => i.status === "done" && !i.merged_into && i.done_on && i.done_on >= SEASON_START);

export function progress(items: Item[], sessions: FocusSessionLog[], today: string): Progress {
  const done = doneThisSeason(items);
  const focus = sessions.filter((s) => s.day >= SEASON_START && s.minutes > 0);
  const focusMinutes = focus.reduce((sum, s) => sum + s.minutes, 0);
  const focusDays = new Set(focus.map((s) => s.day));
  // Per-day tallies, for the daily quests and their sweep bonus.
  const days = new Map<string, DayTally>();
  const tally = (day: string) => days.get(day) ?? days.set(day, { tasks: 0, minutes: 0, sessions: 0 }).get(day)!;
  for (const i of done) tally(i.done_on!).tasks++;
  for (const s of focus) { const t = tally(s.day); t.minutes += s.minutes; t.sessions++; }
  const sweeps = [...days.values()].filter(sweptDay).length;

  const xp = done.length * XP.task + focusMinutes * XP.focusMinute + focusDays.size * XP.focusDay + sweeps * XP.sweep;

  const t = days.get(today) ?? { tasks: 0, minutes: 0, sessions: 0 };
  const quests = questsFor(t.tasks, t.minutes, t.sessions);
  const todayXp = t.tasks * XP.task + t.minutes * XP.focusMinute + (t.sessions ? XP.focusDay : 0)
    + (sweptDay(t) ? XP.sweep : 0);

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
  return { xp, ...levelFor(xp), todayXp, streak, streakSafe, tasks: done.length, focusMinutes, badges, quests, sweeps, day: t };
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
