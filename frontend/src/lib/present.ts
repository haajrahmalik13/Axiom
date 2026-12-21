import { emailTitle, previewText } from "./reading";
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

export type KindTone = "test" | "due" | "event" | "club" | "mine" | "info";

/** A one-word type for a row, so a list can be scanned by what each thing is. */
export function kindOf(item: Item): { label: string; tone: KindTone } {
  const category = item.category ?? "";
  if (category === "test") return { label: "Test", tone: "test" };
  if (item.source === "me") return { label: isISODate(item.event_date) ? "Your plan" : "Your task", tone: "mine" };
  if (category === "assignment" || (item.source === "classroom" && !isISODate(item.event_date)))
    return { label: "Assignment", tone: "due" };
  if (category === "club" || item.club) return { label: "Club", tone: "club" };
  if (category === "opportunity") return { label: "Opportunity", tone: "club" };
  if (isISODate(item.event_date)) return { label: "Event", tone: "event" };
  if (isISODate(item.deadline) || isISODate(item.registration_deadline)) return { label: "Deadline", tone: "due" };
  return { label: "Info", tone: "info" };
}

export function isSchoolworkOrTask(item: Item) {
  return !item.registration_deadline && (item.source === "classroom" || item.source === "me"
    || item.category === "academic" || item.category === "assignment" || item.category === "test");
}

export function conciseCourse(name: string): string {
  return name.replace(/^Grade\s+\d{1,2}\s+(?:(?:Academic|Applied|Open|University|College|De-streamed)\s+)?/i, "").trim() || name;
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
    const context = senderName(item.sender);
    return { title: emailTitle(item, context), context };
  }
  return { title: item.title, context: SOURCE_LABEL[item.source] ?? item.source };
}

export function shortTitle(item: Item): string {
  return presentTitle(item).title;
}

export function snippet(item: Item, max = 120): string {
  const { title, context } = presentTitle(item);
  return previewText(item, title, context, max);
}

/** Both the original wording and what students see in the list are searchable. */
export function matchesMessage(item: Item, words: string[]): boolean {
  if (!words.length) return true;
  const { title, context } = presentTitle(item);
  const text = [title, context, item.title, item.content, item.summary, item.sender, item.course,
    item.club, item.teacher, item.location].filter(Boolean).join(" ").toLowerCase();
  return words.every((word) => text.includes(word));
}

export type Tone = "urgent" | "soon" | "calm" | "past";

/** A signup can close before the event. Keep the upcoming event visible afterwards. */
export function messageDates(item: Item, today: string) {
  const deadline = deadlineOf(item);
  const event = eventOf(item);
  const featured = deadline && (!event || deadline >= today || event < today) ? deadline : event;
  return { deadline, event, featured };
}

/** A short label for when something is due or happening. */
export function whenLabel(item: Item, today: string): { label: string; tone: Tone } | null {
  const { deadline, event, featured } = messageDates(item, today);
  if (deadline && featured === deadline) {
    const days = daysBetween(today, deadline);
    if (days < 0 && isSchoolworkOrTask(item)) return { label: `Due ${shortDate(deadline)}`, tone: "past" };
    if (days < 0) return { label: `Closed ${shortDate(deadline)}`, tone: "past" };
    const action = deadline === item.registration_deadline ? "Sign up by" : "Due";
    if (days === 0) return { label: `${action} today`, tone: "urgent" };
    if (days === 1) return { label: `${action} tomorrow`, tone: "urgent" };
    if (days < 7) return { label: `${action} ${dayName(deadline, today)}`, tone: "soon" };
    return { label: `${action} ${shortDate(deadline)}`, tone: "calm" };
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
