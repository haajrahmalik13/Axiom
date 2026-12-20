/**
 * School life: what's happening at PETHS (spirit days, food sales, shows,
 * games) and leadership applications (TSAC, executives, president).
 *
 * Everything comes from posts PETHS Bulletin already has: morning announcement slides,
 * TSAC posts and school mail. It works with the rule-based analysis too, so
 * it reads the text itself rather than trusting a category.
 *
 * One slide often announces more than one day ("TODAY is WINTER GEAR
 * WEDNESDAY! ... TOMORROW is JERSEY THURSDAY"), so day phrases are read out
 * of the text and dated from when the slide was posted. Dates are never
 * guessed: a post without a findable date isn't shown as a happening.
 */
import type { Item } from "../types";
import { addDays, fromISO } from "./time";
import { isNoise, presentTitle } from "./present";

export type HappeningKind = "spirit" | "food" | "show" | "sports" | "event";

export interface Happening {
  key: string;
  itemId: string;
  date: string;
  title: string;
  kind: HappeningKind;
  /** "Dress in sports gear", from the slide. */
  detail: string | null;
  time: string | null;
  place: string | null;
  by: string | null;
}

export interface Application {
  itemId: string;
  title: string;
  role: string;
  deadline: string | null;
  by: string | null;
}

const ORDER: HappeningKind[] = ["spirit", "food", "show", "sports", "event"];
const KINDS: [HappeningKind, RegExp][] = [
  ["spirit", /\b(spirit (day|week)|dress[- ](up|down)|pyjamas?|pajamas?|jersey|colou?r day|twin day|throwback|ugly sweater|theme day|winter gear|festive (day|wear|dress)|crazy (hair|hat|sock)s?|wear (red|green|pink|orange|purple|blue|black|white|your))\b/i],
  ["food", /\b(food sale|bake sale|pizza|bbq|barbecue|samosas?|bubble tea|hot chocolate|candy ?grams?|snack sale|baked goods|popcorn)\b/i],
  ["show", /\b(assembly|concert|talent show|coffee ?house|semi[- ]?formal|formal|school dance|prom|musical|fashion show|cultural show|showcase|performance)\b/i],
  ["sports", /\b(tournament|home game|playoffs?|championships?|clash of clubs|pep rally|game (vs|against))\b/i],
];

// Who runs school-wide things at PETHS. Regular club meetings stay with their club.
const SCHOOL_GROUP = /\b(tsac|student (activity )?council|student activities)\b/i;

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
// "TODAY is WINTER GEAR WEDNESDAY", "Tomorrow: Jersey Thursday", "Friday is pyjama day".
const DAY_PHRASE = /\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday)\s*(?:is|will be|:|-|–)\s*([^!.\n:]{3,60})/gi;

const textOf = (item: Item) => [item.title, item.summary, item.content].filter(Boolean).join("\n");

export function kindOf(text: string): HappeningKind | null {
  return KINDS.find(([, re]) => re.test(text))?.[0] ?? null;
}

/** "WINTER GEAR WEDNESDAY" -> "Winter Gear Wednesday"; mixed case is kept. */
function tidy(phrase: string): string {
  const clean = phrase.replace(/\s+/g, " ").trim();
  return clean === clean.toUpperCase() ? clean.toLowerCase().replace(/\b\p{L}/gu, (c) => c.toUpperCase()) : clean;
}

function dayFrom(word: string, posted: string): string {
  const w = word.toLowerCase();
  if (w === "today") return posted;
  if (w === "tomorrow") return addDays(posted, 1);
  // The coming weekday, counting the posted day itself.
  const ahead = (WEEKDAYS.indexOf(w) - fromISO(posted).getDay() + 7) % 7;
  return addDays(posted, ahead);
}

/** Theme days named in the text, each with its own date. */
export function themeDays(item: Item): { date: string; title: string; detail: string | null }[] {
  const posted = item.date_posted.slice(0, 10);
  const found: { date: string; title: string; detail: string | null }[] = [];
  for (const [, word, rest] of textOf(item).matchAll(DAY_PHRASE)) {
    const [phrase, after] = rest.split(/\s+so\s+/i).map((part) => part.trim());
    // A theme day is named like one: "Jersey Thursday", "Pyjama Day".
    // Not "the last day to apply" or "a great day".
    if (!/\b\w*day$/i.test(phrase)) continue; // "Pyjama Day", "Jersey Thursday"
    if (/^(the|a|an|our|your|this|that)\b/i.test(phrase) || /\b(last|first|deadline|due)\b/i.test(phrase)) continue;
    found.push({
      date: dayFrom(word, posted),
      title: tidy(phrase),
      detail: after ? tidy(after).replace(/^./, (c) => c.toUpperCase()) : null,
    });
  }
  return found;
}

function isSchoolWide(item: Item): boolean {
  if (item.club && !SCHOOL_GROUP.test(item.club)) return false; // a club's own meeting
  return item.source === "announcements" || SCHOOL_GROUP.test(item.club ?? "") || SCHOOL_GROUP.test(textOf(item));
}

const usable = (item: Item) =>
  !isNoise(item) && !item.merged_into && item.status !== "dismissed" && item.source !== "me" && !item.offer;

/** School-wide happenings from today on, soonest first, at most `days` ahead. */
export function happenings(items: Item[], today: string, days = 7): Happening[] {
  const last = addDays(today, days - 1);
  const out: Happening[] = [];
  for (const item of items) {
    if (!usable(item)) continue;
    const text = textOf(item);
    const themed = themeDays(item);
    const kind = kindOf(text);
    if (themed.length) {
      for (const t of themed) {
        out.push({
          key: `${item.id}:${t.date}`, itemId: item.id, date: t.date, title: t.title, kind: kindOf(t.title) ?? "spirit",
          detail: t.detail, time: null, place: null, by: item.club ?? null,
        });
      }
      continue;
    }
    // Clubs' own meetings stay on their pages; a club's bake sale is for everyone.
    if (!isSchoolWide(item) && !(kind && kind !== "event")) continue;
    if (!item.event_date || (!kind && !isSchoolWide(item))) continue;
    out.push({
      key: `${item.id}:${item.event_date}`, itemId: item.id, date: item.event_date,
      title: presentTitle(item).title, kind: kind ?? "event", detail: item.summary ?? null,
      time: item.event_time ?? null, place: item.location ?? null, by: item.club ?? null,
    });
  }
  // The same theme day announced on two slides shows once.
  const seen = new Set<string>();
  return out
    .filter((h) => h.date >= today && h.date <= last)
    // On each day, what to wear comes first.
    .sort((a, b) => a.date.localeCompare(b.date) || ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.title.localeCompare(b.title))
    .filter((h) => {
      const id = h.date + h.title.toLowerCase();
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
}

const ROLES: [RegExp, string][] = [
  [/\bprime minister\b/i, "Prime Minister"],
  [/\bvice[- ]president\b/i, "Vice-president"],
  [/\bpresident\b/i, "President"],
  [/\bexec(utive)?s?\b/i, "Executive"],
  [/\bgrade reps?|representatives?\b/i, "Grade rep"],
  [/\bambassadors?\b/i, "Ambassador"],
  [/\btsac\b/i, "TSAC"],
  [/\bstudent (activity )?council\b/i, "Student council"],
];
const APPLYING = /\b(apply|applications?|nominations?|elections?|campaign(ing)?|run(ning)? for|interviews?|positions? (are )?open|hiring)\b/i;

/** Open leadership applications, soonest deadline first. */
export function applications(items: Item[], today: string): Application[] {
  const out: Application[] = [];
  for (const item of items) {
    if (!usable(item) || item.status === "done") continue;
    const text = textOf(item);
    const role = ROLES.find(([re]) => re.test(text))?.[1];
    if (!role || !APPLYING.test(text)) continue;
    const deadline = item.registration_deadline ?? item.deadline ?? null;
    if (deadline ? deadline < today : item.date_posted.slice(0, 10) < addDays(today, -21)) continue;
    out.push({ itemId: item.id, title: presentTitle(item).title, role, deadline, by: item.club ?? null });
  }
  return out.sort((a, b) => (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999"));
}
