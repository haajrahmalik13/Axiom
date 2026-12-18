/** Where focus time went: finished sessions, grouped by what they were for. */
import type { FocusSessionLog, Item } from "../types";
import { presentTitle } from "./present";

export interface TaskTime { key: string; title: string; minutes: number; sessions: number; itemId: string | null }

/** Minutes per task, most first. Sessions with no task, or a task since removed, count as "No task chosen". */
export function byTask(sessions: FocusSessionLog[], items: Item[]): TaskTime[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  const totals = new Map<string, TaskTime>();
  for (const s of sessions) {
    const item = s.item_id ? byId.get(s.item_id) : undefined;
    const key = item ? item.id : "none";
    const entry = totals.get(key) ?? {
      key, itemId: item?.id ?? null, title: item ? presentTitle(item).title : "No task chosen", minutes: 0, sessions: 0,
    };
    entry.minutes += s.minutes;
    entry.sessions += 1;
    totals.set(key, entry);
  }
  return [...totals.values()].sort((a, b) => b.minutes - a.minutes || a.title.localeCompare(b.title));
}
