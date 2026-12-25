/**
 * How much work an item adds to a day. Today's "This week" bars use this:
 * light under 2 points, busy under 4, heavy at 4 or more (see lib/day.ts).
 */
import type { Item } from "../types";
import { isSession } from "./sessions";

/** Effort points. Rough on purpose: they compare days, they don't predict hours. */
export const EFFORT = {
  bigTask: 2,   // assignments, tests, exams, projects, essays, lab reports
  deadline: 1,  // any other deadline
  event: 0.5,   // something to attend
} as const;

const BIG_TASK = /\b(test|exam|quiz|midterm|final|assignment|project|essay|lab report|presentation)\b/i;

export function effortOf(item: Item, kind: "deadline" | "event"): number {
  if (kind === "event") return EFFORT.event;
  // A planned study day is one short sitting, even when the test's name is in it.
  if (isSession(item)) return EFFORT.deadline;
  const big = item.category === "academic" || BIG_TASK.test(item.title);
  return big ? EFFORT.bigTask : EFFORT.deadline;
}
