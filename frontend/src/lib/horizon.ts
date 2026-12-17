import type { Item } from "../types";
import type { IconName } from "../components/Icon";
import { deadlineOf, eventOf, isClosed, isNoise, senderName } from "./present";

export type Kind = "research" | "hackathon" | "competition" | "scholarship" | "internship" | "volunteer" | "program";

/** Checked in order: the first kind whose words appear decides the card's icon and label. */
export const KINDS: { kind: Kind; label: string; icon: IconName; words: RegExp }[] = [
  { kind: "hackathon", label: "Hackathon", icon: "code", words: /\b(hackathons?|hack day|game jam)\b/gi },
  { kind: "research", label: "Research", icon: "flask", words: /\b(research|fellowships?|lab placement|mentorship)\b/gi },
  { kind: "scholarship", label: "Scholarship", icon: "classroom", words: /\b(scholarships?|bursar(?:y|ies)|awards?)\b/gi },
  { kind: "competition", label: "Competition", icon: "trophy", words: /\b(competitions?|contests?|olympiad|tournament)\b/gi },
  { kind: "internship", label: "Internship", icon: "briefcase", words: /\b(internships?|co-?op|job shadow)\b/gi },
  { kind: "volunteer", label: "Volunteering", icon: "heart", words: /\b(volunteer(?:ing)?|community service)\b/gi },
  { kind: "program", label: "Program", icon: "compass", words: /\b(summer program|program|workshop|conference|camp|executive positions?)\b/gi },
];

export interface Opportunity {
  key: string;
  name: string;
  kind: Kind;
  label: string;
  icon: IconName;
  /** Words found in the messages that made Axiom treat this as an opportunity. */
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
