/**
 * Marks and hand-in status, from the student's own Classroom submissions.
 *
 * Classroom says whether work is handed in, whether it's late, and the mark
 * once the teacher returns it. PETHS Bulletin only reads this; it never changes it.
 * An average is the student's points over the points available, counting
 * only marked work that has a "out of" value.
 */
import type { Item } from "../types";

export type WorkStatus =
  | { kind: "marked"; grade: number; max: number | null; percent: number | null }
  | { kind: "handed-in"; late: boolean }
  | { kind: "missing" }
  | { kind: "to-do" };

const HANDED_IN = new Set(["TURNED_IN", "RETURNED"]);

export function workStatus(item: Item, today: string): WorkStatus | null {
  if (!item.submission_state) return null;
  if (typeof item.assigned_grade === "number") {
    const max = item.max_points ?? null;
    return { kind: "marked", grade: item.assigned_grade, max, percent: max ? (item.assigned_grade / max) * 100 : null };
  }
  if (HANDED_IN.has(item.submission_state)) return { kind: "handed-in", late: !!item.late };
  const due = item.due_date;
  return item.late || (due && due < today) ? { kind: "missing" } : { kind: "to-do" };
}

export const STATUS_TONE: Record<WorkStatus["kind"], string> = {
  marked: "tone-iris", "handed-in": "tone-jade", missing: "tone-rose", "to-do": "tone-muted",
};

export function statusText(status: WorkStatus): string {
  switch (status.kind) {
    case "marked": return markLabel(status);
    case "handed-in": return status.late ? "Handed in late" : "Handed in";
    case "missing": return "Late · not handed in";
    case "to-do": return "Not handed in yet";
  }
}

/** "17.5 / 20 · 88%", "18 / 20", or "18". */
export function markLabel(status: Extract<WorkStatus, { kind: "marked" }>): string {
  const grade = round(status.grade);
  if (!status.max) return grade;
  const base = `${grade} / ${round(status.max)}`;
  return status.percent === null ? base : `${base} · ${Math.round(status.percent)}%`;
}

export interface ClassMarks {
  work: { item: Item; status: WorkStatus }[];
  marked: number;
  missing: number;
  handedIn: number;
  /** Points earned over points available, as a percent; null with nothing marked out of something. */
  average: number | null;
}

export function classMarks(items: Item[], today: string): ClassMarks {
  const work = items
    .map((item) => ({ item, status: workStatus(item, today) }))
    .filter((w): w is { item: Item; status: WorkStatus } => w.status !== null)
    .sort((a, b) => (b.item.due_date ?? b.item.date_posted).localeCompare(a.item.due_date ?? a.item.date_posted));
  let earned = 0, available = 0;
  for (const { status } of work) {
    if (status.kind === "marked" && status.max) {
      earned += status.grade;
      available += status.max;
    }
  }
  return {
    work,
    marked: work.filter((w) => w.status.kind === "marked").length,
    missing: work.filter((w) => w.status.kind === "missing").length,
    handedIn: work.filter((w) => w.status.kind === "handed-in" || w.status.kind === "marked").length,
    average: available ? (earned / available) * 100 : null,
  };
}

function round(n: number): string {
  return String(Math.round(n * 10) / 10);
}
