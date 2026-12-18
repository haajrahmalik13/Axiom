import type { Item } from "../types";
import { daysBetween, dayName, formatTime, isISODate, parseTime, shortDate } from "./time";

export const SOURCE_LABEL: Record<string, string> = {
  classroom: "Classroom",
  announcements: "Announcements",
  gmail: "Email",
  me: "Yours",
};

export function isNoise(item: Item): boolean {
  return item.priority === "ignore" || item.relevance === "noise";
}

export function isClosed(item: Item): boolean {
  return item.status === "done" || item.status === "dismissed";
}

export function isOpportunity(item: Item): boolean {
  return item.relevance === "opportunity" || item.category === "opportunity";
}

export function deadlineOf(item: Item): string | null {
  for (const value of [item.deadline, item.registration_deadline, item.due_date]) {
    if (isISODate(value)) return value;
  }
  return null;
}

export function eventOf(item: Item): string | null {
  return isISODate(item.event_date) ? item.event_date : null;
}

/** The nearest date that's today or later, and whether it's a deadline. */
export function nextDate(item: Item, today: string): { date: string; kind: "deadline" | "event" } | null {
  const options: { date: string; kind: "deadline" | "event" }[] = [];
  const deadline = deadlineOf(item);
  const event = eventOf(item);
  if (deadline && deadline >= today) options.push({ date: deadline, kind: "deadline" });
  if (event && event >= today) options.push({ date: event, kind: "event" });
  options.sort((a, b) => a.date.localeCompare(b.date));
  return options[0] ?? null;
}

export function startMinutes(item: Item): number | null {
  return parseTime(item.event_time);
}

/** End of an event in minutes after midnight, if a real end after the start is known. */
export function endMinutes(item: Item): number | null {
  const start = startMinutes(item);
  const end = parseTime(item.end_time);
  return start !== null && end !== null && end > start ? end : null;
}

/** "3 PM", "3 – 4 PM", or null. */
export function timeRange(item: Item): string | null {
  const start = startMinutes(item);
  if (start === null) return null;
  const end = parseTime(item.end_time);
  if (end === null || end <= start) return formatTime(start);
  const [startText, endText] = [formatTime(start), formatTime(end)];
  const sameHalf = (start < 720) === (end < 720);
  return sameHalf ? `${startText.replace(/ [AP]M$/, "")} – ${endText}` : `${startText} – ${endText}`;
}

/** "P1 - Grade 10 Computer Technology TEJ2O1-1 (26/27-S1)" -> "Grade 10 Computer Technology". */
export function cleanCourse(name: string): string {
  let clean = name
    .replace(/^P\d+\s*-\s*/i, "")
    .replace(/^(Mr|Ms|Mrs|Mx|Dr)\.?\s+[\w-]+'s\s+/i, "")
    .replace(/\b[A-Z]{3}\d[A-Z0-9]{1,2}(-\d+)?\b/g, "");
  while (/\s*\([^)]*\)\s*$/.test(clean)) clean = clean.replace(/\s*\([^)]*\)\s*$/, "");
  return clean.replace(/\s{2,}/g, " ").trim() || name;
}

export function senderName(sender?: string | null): string {
  if (!sender) return "Email";
  const name = sender.split("<")[0].trim().replace(/^"|"$/g, "");
  return name || sender.replace(/[<>]/g, "");
}

/** The title to show, and the context line above it (class, sender, school). */
export function presentTitle(item: Item): { title: string; context: string } {
  if (item.source === "classroom" && item.course) {
    const prefix = `${item.course}: `;
    const title = item.title.startsWith(prefix) ? item.title.slice(prefix.length) : item.title;
    return { title, context: cleanCourse(item.course) };
  }
  if (item.source === "me") {
    return { title: item.title, context: item.event_date ? "Your plans" : "Your to-do" };
  }
  if (item.source === "announcements") {
    return { title: item.title, context: item.club ?? "Morning announcements" };
  }
  if (item.source === "gmail") {
    return { title: item.title, context: senderName(item.sender) };
  }
  return { title: item.title, context: SOURCE_LABEL[item.source] ?? item.source };
}

/**
 * A title for small spaces like calendar chips: an email subject that opens
 * with a name as a greeting ("Asghari, about the place") loses it. It counts
 * as a name only if the message itself uses it too ("Hi Asghari"), so
 * "Reminder, forms due" keeps its first word.
 */
export function shortTitle(item: Item): string {
  const { title } = presentTitle(item);
  const match = item.source === "gmail" ? title.match(/^([A-Z][a-z'’-]+),\s+(?=\S)/) : null;
  if (!match || !new RegExp(`\\b${match[1]}\\b`).test(item.content ?? "")) return title;
  const rest = title.slice(match[0].length);
  return rest.charAt(0).toUpperCase() + rest.slice(1);
}

/** A one- or two-line preview: the AI summary, or the start of the text. */
export function snippet(item: Item, max = 150): string {
  if (item.summary) return item.summary;
  let text = item.content ?? "";
  const { title } = presentTitle(item);
  if (text.startsWith(title)) text = text.slice(title.length);
  text = text
    .replace(/<?https?:\/\/\S+>?/g, "")
    // Pieces of links split across lines, e.g. "pQLSfNx1q3193gSl72FN/viewform".
    .replace(/\S*\/(viewform|edit|view|usp=\S*)\S*/gi, "")
    .replace(/\S*[A-Za-z0-9_-]{12,}\S*/g, (token) => (/[a-z][A-Z]|\d[A-Za-z]|[A-Za-z]\d/.test(token) && /\d/.test(token) ? "" : token))
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return cut.slice(0, cut.lastIndexOf(" ")).replace(/[,.;:!-]+$/, "") + "…";
}

export type Tone = "urgent" | "soon" | "calm" | "past";

/** A short label for when something is due or happening. */
export function whenLabel(item: Item, today: string): { label: string; tone: Tone } | null {
  const deadline = deadlineOf(item);
  const event = eventOf(item);

  if (deadline && (!event || deadline >= today || event < today)) {
    const days = daysBetween(today, deadline);
    if (days < 0) return { label: `Closed ${shortDate(deadline)}`, tone: "past" };
    if (days === 0) return { label: "Due today", tone: "urgent" };
    if (days === 1) return { label: "Due tomorrow", tone: "urgent" };
    if (days < 7) return { label: `Due ${dayName(deadline, today)}`, tone: "soon" };
    return { label: `Due ${shortDate(deadline)}`, tone: "calm" };
  }
  if (event) {
    const days = daysBetween(today, event);
    if (days < 0) return { label: `Was ${shortDate(event)}`, tone: "past" };
    return { label: dayName(event, today), tone: days <= 1 ? "soon" : "calm" };
  }
  return null;
}

/** Group a filtered item's reason into a plain-language bucket. */
export function noiseBucket(item: Item): string {
  const reason = (item.noise_reasons?.[0] ?? "").toLowerCase();
  const title = item.title.toLowerCase();
  const text = `${reason} ${title}`;
  if (/draft|sent mail/.test(text)) return "Your drafts";
  if (/security|verif|code|password|two-step|sign-?in|activat|account data/.test(text)) return "Security & accounts";
  if (/order|delivery|shipment|receipt|invoice|ride/.test(text)) return "Orders & receipts";
  if (/hiring|jobs?|hired/.test(text)) return "Job ads";
  if (/impressions|connect|commented|viewed|unread|social/.test(text)) return "Social notifications";
  if (/newsletter|brief|digest|insider|mailing/.test(text)) return "Newsletters";
  if (/promotion|off\b|promo|sale|pricing|early bird|deal|waiting/.test(text)) return "Promotions";
  return "Automated mail";
}

/** The item's text without a first line that only repeats its title. */
export function bodyText(item: Item, title: string): string {
  const text = item.content.trim();
  const [first, ...rest] = text.split("\n");
  const squash = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (rest.length && squash(first) && squash(first) === squash(title)) return rest.join("\n").trim();
  return text;
}
