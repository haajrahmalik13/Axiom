import type { Item } from "../types";
import { eventOf } from "./present";
import { isActive } from "./reasons";
import { parseTime } from "./time";

export interface Overlap {
  first: Item;
  second: Item;
  start: number;
  end: number;
}

// Imported clock values can also hold prose such as "3 PM or 4 PM".
// Overlap warnings need an unambiguous clock value for both endpoints.
function fixedMinutes(raw?: string | null) {
  if (!raw || !/^\s*\d{1,2}(?::\d{2})?\s*(?:am|pm)?\s*$/i.test(raw)) return null;
  return parseTime(raw);
}

// Only compare explicit, same-day time ranges. A deadline on an event date
// doesn't remove that event's occupied time from the student's schedule.
export function eventOverlaps(items: Item[], date: string): Overlap[] {
  const events = items.flatMap(item => {
    if (!isActive(item) || eventOf(item) !== date) return [];
    const start = fixedMinutes(item.event_time);
    const end = fixedMinutes(item.end_time);
    return start !== null && end !== null && start < end ? [{ item, start, end }] : [];
  }).sort((a, b) => a.start - b.start || a.end - b.end || a.item.id.localeCompare(b.item.id));

  const overlaps: Overlap[] = [];
  for (let i = 0; i < events.length; i++) {
    const first = events[i];
    for (let j = i + 1; j < events.length && events[j].start < first.end; j++) {
      const second = events[j];
      overlaps.push({ first: first.item, second: second.item, start: second.start, end: Math.min(first.end, second.end) });
    }
  }
  return overlaps;
}
