/**
 * What Pip, the push-pin buddy, says on Today.
 *
 * Pip only says what the data shows: counts, titles and dates PETHS Bulletin read.
 * It never invents a task, and it never guilt-trips (no streaks, no "you
 * missed..."). Research on apps students keep using points the same way:
 * warm, short and low-pressure.
 */
import type { Item } from "../types";
import { presentTitle } from "./present";
import { dayName } from "./time";

export type Mood = "happy" | "calm" | "curious" | "surprised";

export interface BuddyInput {
  today: string;
  openToday: number;
  doneToday: number;
  updates: number;
  /** The next open deadline in the coming week, if any. */
  nextDeadline: { item: Item; date: string } | null;
}

export function buddyLine({ today, openToday, doneToday, updates, nextDeadline }: BuddyInput): { text: string; mood: Mood } {
  const when = nextDeadline ? dayName(nextDeadline.date, today) : "";
  const relative = when === "Today" || when === "Tomorrow" ? when.toLowerCase() : when;
  const next = nextDeadline ? `${presentTitle(nextDeadline.item).title} is due ${relative}` : null;

  if (updates > 0) {
    return { mood: "curious", text: updates === 1
      ? "Two of your messages disagree about something. Check the update so your calendar stays right."
      : `${updates} things changed between your messages. Check the updates so your calendar stays right.` };
  }
  if (openToday === 0 && doneToday > 0) {
    return { mood: "happy", text: next ? `Everything for today is done. Nice work! Next: ${next}.` : "Everything for today is done. Nice work!" };
  }
  if (openToday === 0) {
    return { mood: "happy", text: next ? `Nothing due today. Next up: ${next}.` : "Your schedule is clear today. Enjoy it!" };
  }
  const things = openToday === 1 ? "One thing today" : `${openToday} things today`;
  if (doneToday > 0) return { mood: "calm", text: `${doneToday} done, ${openToday} to go. You've got this.` };
  return { mood: "calm", text: next ? `${things}. Heads up: ${next}.` : `${things}. Tap each one when it's done.` };
}
