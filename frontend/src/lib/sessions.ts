/**
 * Study days belong to one test. The Plan tab saves a to-do per study day
 * ("Study: Unit 7 test"), and the planner saves timed blocks (study_for).
 * Lists of what to work on should show that test once, not once per day.
 */
import type { Item } from "../types";

const PLANNED = /^Study: (.+)$/;

/** The test a planned study day is for, or null if the item isn't one. */
export function studyFor(item: Item): string | null {
  if (item.source !== "me") return null;
  return item.title.match(PLANNED)?.[1].trim().toLowerCase() ?? null;
}

export const isSession = (item: Item) => !!item.study_for || studyFor(item) !== null;

/** Is `item` the test (or assignment) that this study day prepares for? */
export function isParent(item: Item, session: Item): boolean {
  if (item.id === session.id || isSession(item)) return false;
  if (session.study_for) return item.id === session.study_for;
  const name = studyFor(session);
  return !!name && item.title.toLowerCase().includes(name);
}

/** Keep the first of each test: its next study day, or the test itself. */
export function oncePerTest<T>(list: T[], itemOf: (entry: T) => Item): T[] {
  const kept: T[] = [];
  for (const entry of list) {
    const item = itemOf(entry), name = studyFor(item);
    const repeat = kept.some((k) => {
      const other = itemOf(k);
      return other.id === item.id || isParent(item, other) || isParent(other, item) ||
        (name !== null && studyFor(other) === name) ||
        (!!item.study_for && other.study_for === item.study_for);
    });
    if (!repeat) kept.push(entry);
  }
  return kept;
}
