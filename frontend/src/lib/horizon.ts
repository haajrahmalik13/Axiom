import type { Item } from "../types";
import type { IconName } from "../components/Icon";
import { addDays, isISODate } from "./time";
import { deadlineOf, eventOf, isClosed, isNoise, senderName } from "./present";

export type Kind =
  | "scholarship" | "research" | "stem" | "arts" | "sports" | "competition" | "leadership"
  | "jobs" | "volunteer" | "university" | "program";

/**
 * For every kind of student, not only STEM. Checked in order: the first kind
 * whose words appear decides the card's icon and label, so the more specific
 * kinds come first ("art contest" is Arts, not Competitions).
 */
export const KINDS: { kind: Kind; label: string; icon: IconName; words: RegExp }[] = [
  { kind: "scholarship", label: "Scholarships & awards", icon: "award", words: /\b(scholarships?|bursar(?:y|ies)|grants?|awards?)\b/gi },
  { kind: "research", label: "Research", icon: "flask", words: /\b(research|fellowships?|lab placement|mentorship)\b/gi },
  { kind: "stem", label: "STEM & coding", icon: "code", words: /\b(hackathons?|hack day|game jam|robotics|coding|science fair)\b/gi },
  { kind: "arts", label: "Arts & music", icon: "palette", words: /\b(auditions?|musical|drama|theat(?:re|er)|choir|band|orchestra|art (?:show|contest|exhibit(?:ion)?)|talent show|film|photography|poetry|writing contest|dance)\b/gi },
  { kind: "sports", label: "Sports & tryouts", icon: "ball", words: /\b(try-?outs?|athletics|intramurals?|varsity|sports?)\b/gi },
  { kind: "competition", label: "Competitions", icon: "trophy", words: /\b(competitions?|contests?|olympiad|tournament|debate|model un)\b/gi },
  { kind: "leadership", label: "Leadership", icon: "flag", words: /\b(student council|executive positions?|exec(?:utive)? applications?|leadership|ambassadors?|prefects?)\b/gi },
  { kind: "jobs", label: "Jobs & co-op", icon: "briefcase", words: /\b(internships?|co-?op|job shadow|part-?time|summer jobs?|hiring|jobs?|shifts?|lifeguards?|sub needed)\b/gi },
  { kind: "volunteer", label: "Volunteering", icon: "heart", words: /\b(volunteer(?:s|ing)?|community service)\b/gi },
  { kind: "university", label: "University & careers", icon: "building", words: /\b(open house|info(?:rmation)? sessions?|career fair|campus tours?|universit(?:y|ies)|college|post-?secondary)\b/gi },
  { kind: "program", label: "Program", icon: "compass", words: /\b(summer program|program|workshop|conference|camps?)\b/gi },
];

export interface Opportunity {
  key: string;
  name: string;
  kind: Kind;
  label: string;
  icon: IconName;
  /** Words found in the messages that made PETHS Bulletin treat this as an opportunity. */
  evidence: string[];
  messages: Item[]; // newest first
  deadline: string | null;
  state: "open" | "closed" | "undated";
}

function isCandidate(item: Item): boolean {
  if (isNoise(item) || item.status === "dismissed") return false;
  return item.category === "opportunity" || item.relevance === "opportunity";
}

/** "Ishan Jain - YRI Fellowship <x@y>" -> "YRI Fellowship". */
function organization(item: Item): string {
  if (item.source === "gmail" && item.sender) {
    const name = senderName(item.sender);
    const parts = name.split(/\s+[-–|]\s+/);
    return parts.length > 1 ? parts[parts.length - 1] : name;
  }
  if (item.source === "announcements") return item.club ?? item.title;
  return item.title;
}

/** Group opportunity messages by the organization behind them, and work out each one's state. */
export function buildHorizon(items: Item[], today: string): Opportunity[] {
  const groups = new Map<string, Item[]>();
  for (const item of items.filter(isCandidate)) {
    const key = organization(item).toLowerCase();
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }

  const result: Opportunity[] = [];
  for (const [key, messages] of groups) {
    messages.sort((a, b) => b.date_posted.localeCompare(a.date_posted));
    const text = messages.map((m) => `${m.title} ${m.content}`).join(" ");

    const match = KINDS.find((k) => k.words.test(text)) ?? KINDS[KINDS.length - 1];
    KINDS.forEach((k) => (k.words.lastIndex = 0));
    const evidence = [...new Set((text.match(match.words) ?? []).map((w) => w.toLowerCase()))].slice(0, 3);
    match.words.lastIndex = 0;

    const dates = messages.flatMap((m) => [deadlineOf(m), eventOf(m)]).filter((d): d is string => !!d).sort();
    const upcoming = dates.find((d) => d >= today) ?? null;
    const deadline = upcoming ?? dates[dates.length - 1] ?? null;
    const state = upcoming ? "open" : deadline ? "closed" : "undated";
    const allClosed = messages.every(isClosed);

    result.push({
      key,
      name: organization(messages[0]),
      kind: match.kind,
      label: match.label,
      icon: match.icon,
      evidence,
      messages,
      deadline,
      state: allClosed ? "closed" : state,
    });
  }

  const order = { open: 0, undated: 1, closed: 2 };
  return result.sort((a, b) =>
    order[a.state] - order[b.state] || (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999"));
}

/** Keep personal offers out of school results, even when their text mentions school. */
export function schoolSource(item: Item) {
  if (item.source === "announcements" || item.source === "classroom") return true;
  if (item.source !== "gmail") return false;
  const sender = item.sender?.trim() ?? "";
  return /@(?:[\w.-]+\.)?(?:yrdsb\.ca|tsac\.ca|peths\.ca)>?$/i.test(sender)
    || !!item.club && /\b(?:peths|trudeau|tsac)\b/i.test(sender);
}

export function schoolInvites(items: Item[], today: string) {
  return items.flatMap(item => {
    if (!schoolSource(item) || item.merged_into || isClosed(item) || isNoise(item)
      || ["assignment", "test"].includes(item.category ?? "")) return [];
    const text = [item.title, item.summary, item.content].join(" ");
    const invitation = /\b(?:try[- ]?outs?|auditions?|sign[- ]?up|apply|applications? (?:are |now )?open|register|registration|recruiting|new members|everyone (?:is )?welcome|info(?:rmation)? (?:session|meeting)|volunteers? (?:wanted|needed)|join (?:our|the) (?:club|team))\b/i;
    if (!invitation.test(text) && !isCandidate(item)) return [];
    if (/\b(?:cancelled|canceled|(?:registration|applications?|sign[- ]?ups?) (?:are |is )?(?:now )?closed|fully booked)\b/i.test(text)) return [];
    const deadline = isISODate(item.registration_deadline) ? item.registration_deadline : deadlineOf(item);
    const date = deadline ?? eventOf(item);
    if (date ? date < today : item.date_posted.slice(0,10) < addDays(today, -14)) return [];
    return [{ item, date, deadline }];
  }).sort((a,b) => (a.date ?? "9999").localeCompare(b.date ?? "9999") || b.item.date_posted.localeCompare(a.item.date_posted));
}
