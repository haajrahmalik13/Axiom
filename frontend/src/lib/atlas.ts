/**
 * The data behind AXIOM Atlas (docs/PROJECT_SPEC.md §7).
 *
 * Every visual variable in the 3D scene comes from here, so the rules are
 * written down in one place and can be shown to the student:
 *   - one platform per day; rows are weeks, columns are Monday to Sunday
 *   - platform height = estimated effort for that day
 *   - amber marker = a deadline, iris marker = an event
 *   - jade platform = a free day (nothing lands on it)
 *   - rose edge = a heavy day (effort at or above HEAVY_DAY)
 */
import type { Item } from "../types";
import { addDays, fromISO } from "./time";
import { isNoise } from "./present";
import { datesOf } from "./reasons";

/** Effort points. Rough on purpose: they compare days, they don't predict hours. */
export const EFFORT = {
  bigTask: 2,   // assignments, tests, exams, projects, essays, lab reports
  deadline: 1,  // any other deadline
  event: 0.5,   // something to attend
} as const;

export const HEAVY_DAY = 4;

const BIG_TASK = /\b(test|exam|quiz|midterm|final|assignment|project|essay|lab report|presentation)\b/i;

export interface Marker {
  item: Item;
  kind: "deadline" | "event";
  effort: number;
  done: boolean;
}

export interface AtlasDay {
  date: string;
  row: number;     // week, 0 = this week
  col: number;     // 0 = Monday
  markers: Marker[];
  effort: number;  // open markers only; done work no longer weighs on the day
  isPast: boolean;
  isToday: boolean;
  isFree: boolean;
  isHeavy: boolean;
}

export function effortOf(item: Item, kind: "deadline" | "event"): number {
  if (kind === "event") return EFFORT.event;
  const big = item.category === "academic" || BIG_TASK.test(item.title);
  return big ? EFFORT.bigTask : EFFORT.deadline;
}

/** The Monday on or before the given date. */
export function mondayOf(iso: string): string {
  return addDays(iso, -((fromISO(iso).getDay() + 6) % 7));
}

export function buildAtlas(items: Item[], today: string, weeks: number): AtlasDay[] {
  const start = mondayOf(today);
  const days: AtlasDay[] = Array.from({ length: weeks * 7 }, (_, i) => {
    const date = addDays(start, i);
    return {
      date, row: Math.floor(i / 7), col: i % 7, markers: [], effort: 0,
      isPast: date < today, isToday: date === today, isFree: false, isHeavy: false,
    };
  });
  const byDate = new Map(days.map((d) => [d.date, d]));

  for (const item of items) {
    if (isNoise(item) || item.status === "dismissed") continue;
    for (const { date, kind } of datesOf(item)) {
      const day = byDate.get(date);
      if (!day) continue;
      day.markers.push({ item, kind, effort: effortOf(item, kind), done: item.status === "done" });
    }
  }

  for (const day of days) {
    day.markers.sort((a, b) => Number(a.kind === "event") - Number(b.kind === "event"));
    day.effort = day.markers.filter((m) => !m.done).reduce((sum, m) => sum + m.effort, 0);
    day.isFree = day.markers.length === 0 && !day.isPast;
    day.isHeavy = day.effort >= HEAVY_DAY;
  }
  return days;
}

/** Platform height in scene units: a thin base plus a step per effort point, capped. */
export function platformHeight(effort: number): number {
  return 0.14 + Math.min(effort, 8) * 0.45;
}
