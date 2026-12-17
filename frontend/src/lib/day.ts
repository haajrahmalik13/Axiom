/**
 * The data behind Today's timeline.
 *
 * A day's slots are every deadline and event that lands on it, done ones
 * included (they stay on the timeline, checked off). How busy a day feels is
 * the effort of what's still open, using the same points as before:
 * assignments and tests 2, other deadlines 1, events 0.5.
 */
import type { Item } from "../types";
import { addDays } from "./time";
import { isNoise, startMinutes } from "./present";
import { datesOf } from "./reasons";
import { effortOf } from "./effort";

export interface Slot {
  item: Item;
  kind: "deadline" | "event";
  minutes: number | null;
  done: boolean;
}

export type Load = "free" | "light" | "busy" | "heavy";

function onTimeline(item: Item): boolean {
  return !isNoise(item) && item.status !== "dismissed" && !item.merged_into;
}

/** Everything on one date: things with no time first, then by time. */
export function daySlots(items: Item[], date: string): Slot[] {
  const slots: Slot[] = [];
  for (const item of items) {
    if (!onTimeline(item)) continue;
    for (const landing of datesOf(item)) {
      if (landing.date !== date) continue;
      slots.push({
        item,
        kind: landing.kind,
        minutes: landing.kind === "event" ? startMinutes(item) : null,
        done: item.status === "done",
      });
    }
  }
  return slots.sort((a, b) => (a.minutes ?? -1) - (b.minutes ?? -1) || a.kind.localeCompare(b.kind));
}

export function loadOf(slots: Slot[]): { load: Load; effort: number } {
  const effort = slots.filter((s) => !s.done).reduce((sum, s) => sum + effortOf(s.item, s.kind), 0);
  const load: Load = effort === 0 ? "free" : effort < 2 ? "light" : effort < 4 ? "busy" : "heavy";
  return { load, effort };
}

export interface WeekDay {
  date: string;
  slots: Slot[];
  load: Load;
}

export function week(items: Item[], today: string, days = 7): WeekDay[] {
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(today, i);
    const slots = daySlots(items, date);
    return { date, slots, load: loadOf(slots).load };
  });
}

/**
 * Soft colours, one per class, club or sender, so the same class always
 * looks the same. Chosen to stay readable on the dark background.
 */
export const PALETTE = ["#8FB8FF", "#FFB48A", "#B9F18C", "#7FE3E0", "#FF8FA3", "#D7A6FF", "#FFD87A", "#9EE6B8"];

export function groupOf(item: Item): string {
  return (item.course ?? item.club ?? item.sender ?? item.school ?? item.source ?? "").toLowerCase().replace(/<.*>/, "").trim();
}

export function colorFor(item: Item): string {
  const key = groupOf(item);
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return PALETTE[hash % PALETTE.length];
}
