import type { Proposal, ReconcileAction, ReconcileField } from "../types";
import { fromISO } from "./time";

export const FIELD_LABEL: Record<ReconcileField, string> = {
  deadline: "Deadline",
  event_date: "Date",
  event_time: "Time",
  location: "Place",
};

const DATE_FIELDS: ReconcileField[] = ["deadline", "event_date"];

/** "Fri, Dec 18" for dates; times and places as written. */
export function formatValue(field: ReconcileField, value: string | null | undefined): string {
  if (!value) return "None";
  if (DATE_FIELDS.includes(field)) {
    return fromISO(value).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  }
  return value;
}

/** The headline: "Deadline changed", "Deadlines don't match" or "Sent twice". */
export function headline(p: Proposal): string {
  if (p.kind === "duplicate") return "Sent twice";
  const first = p.changes[0] ? FIELD_LABEL[p.changes[0].field] : "Details";
  return p.recommended ? `${first} changed` : `${first}s don't match`;
}

/** What a decision will do, in words, before the student commits to it. */
export function outcome(p: Proposal, action: ReconcileAction): string {
  if (action === "separate") return "Both stay as they are, and PETHS Bulletin won't pair them again.";
  const fold = `“${p.newer.title}” is folded into “${p.older.title}”.`;
  if (action === "apply") {
    const moves = p.changes.map((c) => `${FIELD_LABEL[c.field].toLowerCase()} becomes ${formatValue(c.field, c.newer)}`);
    return `The ${moves.join(" and the ")}. ${fold}`;
  }
  return p.kind === "conflict" ? `Nothing changes on the calendar. ${fold}` : fold;
}

/** The toast after a decision was saved. */
export function savedMessage(p: Proposal, action: ReconcileAction): string {
  if (action === "separate") return "Kept as separate items";
  if (action === "apply" && p.changes.length === 1) {
    const [c] = p.changes;
    return `${FIELD_LABEL[c.field]} updated to ${formatValue(c.field, c.newer)}`;
  }
  return action === "apply" ? "Updated and merged" : "Merged into one item";
}

/**
 * The example from PETHS Bulletin's spec, shown only when there's nothing real to
 * reconcile, and always labelled as an example. Its buttons save nothing.
 */
export const EXAMPLE: Proposal = {
  id: "example",
  kind: "conflict",
  score: 0.53,
  confidence: "medium",
  signals: { title: 0.68, text: 0.63, origin: false },
  older: {
    item_id: "example-classroom",
    title: "Physics lab report",
    source: "classroom",
    source_label: "Google Classroom",
    origin: "SPH3U Physics",
    posted: "2026-12-08",
    values: { deadline: "2026-12-18", event_date: null, event_time: null, location: null },
    evidence: "The physics lab report is due Friday, December 18.",
  },
  newer: {
    item_id: "example-email",
    title: "Physics lab report deadline",
    source: "gmail",
    source_label: "Teacher email",
    origin: "Your physics teacher",
    posted: "2026-12-14",
    values: { deadline: "2026-12-21", event_date: null, event_time: null, location: null },
    evidence: "The physics lab report deadline has been extended to Monday, December 21.",
  },
  changes: [{ field: "deadline", older: "2026-12-18", newer: "2026-12-21" }],
  recommended: "newer",
  reasons: ["Titles share: lab, physics, report", "Posted 6 days apart", "Newer message says “extended”"],
  rule: "The newer message says the information changed, so PETHS Bulletin suggests its version. Nothing changes until you confirm.",
};
