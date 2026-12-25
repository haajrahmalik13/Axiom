/**
 * Trudeau (PETHS) at a glance: TSAC's public club list and the school's public
 * calendar, sorted so a student who knows nothing about the school can see what
 * they can join and what's coming up.
 */
import type { IconName } from "../components/Icon";
import type { GoogleEvent } from "./gcal";

export interface Club {
  id: string;
  name: string;
  description: string;
  meets: string | null;
  room: string | null;
  open: boolean;
  advisors: string[];
  email: string | null;
  instagram: string | null;
  classroom_code: string | null;
}
export interface ClubList { stale?: boolean; school_year: string | null; clubs: Club[]; source: string }

export interface SchoolEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  time: string | null;
  location: string | null;
  source: "school" | "board";
}
export interface SchoolEvents { stale?: boolean; events: SchoolEvent[]; missing: string[]; source: string }

// Clubs --------------------------------------------------------------------------

export type ClubGroup = "Competitions" | "STEM & health" | "Ideas & careers" | "Arts & media"
  | "Culture & faith" | "Helping others" | "Sports & games" | "Councils" | "Hobbies";

export const CLUB_GROUPS: { group: ClubGroup; icon: IconName; words: RegExp }[] = [
  { group: "Competitions", icon: "trophy", words: /\b(deca|hosa|fblc|debate|model united nations|reach for the top|trubotics)\b/i },
  { group: "Councils", icon: "flag", words: /\b(council|yearbook)\b/i },
  { group: "Hobbies", icon: "sparkle", words: /\b(baking|cooking|cosmetics?|makeup)\b/i },
  { group: "STEM & health", icon: "code", words: /\b(computer|game development|math|biology|science|robot|nextgen|medic|coding|engineering)/i },
  { group: "Ideas & careers", icon: "briefcase", words: /\b(law|talks|public speaking|business|finance|tutoring)\b/i },
  { group: "Helping others", icon: "heart", words: /\b(relay for life|sickkids|ribbon|sunshine|buddies|jack\.org|eco\b|charity|volunteer|mental health|wellness)/i },
  { group: "Arts & media", icon: "palette", words: /\b(music|dance|arts?\b|theatr|drama|calligraph|cosplay|costum|writing|scrapbook|crochet|film|photo|book club|animation|video)/i },
  { group: "Culture & faith", icon: "person", words: /\b(students? association|alliance|newcomer|fran[cç]ais|cultur|christian|faith|fellowship)/i },
  { group: "Sports & games", icon: "ball", words: /\b(badminton|tennis|volleyball|ski|snowboard|chess|games|dungeons|puzzle|sports?|basketball|soccer)\b/i },
];

export function clubGroup(club: Club): { group: ClubGroup; icon: IconName } {
  // The name decides first; a description only when the name says nothing.
  const hit = CLUB_GROUPS.find(g => g.words.test(club.name))
    ?? CLUB_GROUPS.find(g => g.group !== "Competitions" && g.words.test(club.description));
  return hit ? { group: hit.group, icon: hit.icon } : { group: "Hobbies", icon: "sparkle" };
}

/**
 * Plain-language notes for clubs whose name means nothing to a new student.
 * Written from what these organizations are generally known for; each club's
 * own description and Instagram say how Trudeau's version runs.
 */
const EXPLAINERS: [RegExp, string, string][] = [
  [/\bdeca\b/i, "DECA", "Business competitions. You get a marketing, finance or management case, plan a solution and present it to a judge, at regional, provincial and international conferences."],
  [/\bhosa\b/i, "HOSA", "Health science competitions for future health professionals: written tests and role-plays on medicine, health and first aid, at provincial and international conferences."],
  [/\bfblc\b/i, "FBLC", "Future Business Leaders of Canada: business case competitions and conferences, a lot like DECA."],
  [/model united nations/i, "Model UN", "You represent a country and debate world problems with students from other schools at conferences, writing and voting on resolutions."],
  [/\bdebate\b/i, "Debate", "Practise arguing a side with evidence, then compete at tournaments against other schools."],
  [/reach for the top/i, "Reach for the Top", "Team trivia on every subject, played buzzer-style against other schools."],
  [/\btrubotics\b/i, "Robotics", "The school robotics team: design, build and program a robot for competitions."],
  [/\bmath\b/i, "Math club", "Problem solving beyond class, a good way to prepare for math contests like the Waterloo ones."],
  [/\bjack\.org\b/i, "Jack.org", "A national youth mental health charity. Chapters run awareness campaigns and events at school."],
];

export function explainer(club: Club): { title: string; text: string } | null {
  const hit = EXPLAINERS.find(([words]) => words.test(club.name));
  return hit ? { title: hit[1], text: hit[2] } : null;
}

export const isCompetition = (club: Club) => clubGroup(club).group === "Competitions";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"] as const;
export type Weekday = typeof DAYS[number];
export const WEEKDAYS = DAYS;

/** "Monday, Wednesday, biweekly" -> ["Monday", "Wednesday"]. */
export function meetingDays(club: Club): Weekday[] {
  return DAYS.filter(d => new RegExp(`\\b${d}`, "i").test(club.meets ?? ""));
}

export interface ClubFilter { query: string; group: ClubGroup | ""; day: Weekday | ""; openOnly: boolean }

export function filterClubs(clubs: Club[], f: ClubFilter): Club[] {
  const words = f.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return clubs.filter(c => {
    if (f.openOnly && !c.open) return false;
    if (f.group && clubGroup(c).group !== f.group) return false;
    if (f.day && !meetingDays(c).includes(f.day)) return false;
    const text = `${c.name} ${c.description} ${explainer(c)?.text ?? ""}`.toLowerCase();
    return words.every(w => text.includes(w));
  });
}

// Events -------------------------------------------------------------------------

export type EventKind = "noschool" | "exam" | "tsac" | "sports" | "arts" | "trip" | "future" | "faith" | "other";

export const EVENT_KINDS: Record<EventKind, { label: string; icon: IconName; words?: RegExp }> = {
  noschool: { label: "No school", icon: "sparkle", words: /\b(pa day|no school|school holiday|break|family day|victoria day|good friday|easter monday|labour day|thanksgiving|canada day)\b/i },
  exam: { label: "Tests & exams", icon: "pencil", words: /\b(exams?|eqao|osslt|literacy test|assessment|culminating)\b/i },
  tsac: { label: "TSAC", icon: "flag", words: /\b(tsac|spirit|trudeaumania|semi-?formal|blazers bash|dance)\b/i },
  sports: { label: "Sports", icon: "ball", words: /\b(basketball|volleyball|soccer|badminton|yraa|track|cross country|swim|hockey|rugby|tennis|game)\b/i },
  arts: { label: "Shows & arts", icon: "palette", words: /\b(concert|showcase|cabaret|drama|fest|performance|play|musical|art show|melodies)\b/i },
  trip: { label: "Trips", icon: "map", words: /\b(field trip|trip|tour|immersion)\b/i },
  future: { label: "Courses & future", icon: "compass", words: /\b(course selection|career|universit|college|outreach|lab day|post-?secondary|grad photos?|retakes)\b/i },
  faith: { label: "Faith days", icon: "calendar", words: /\b(significant faith day|ramadan|diwali|eid|lunar new year)\b/i },
  other: { label: "School", icon: "building" },
};

const KIND_ORDER: EventKind[] = ["noschool", "exam", "future", "tsac", "trip", "arts", "sports", "faith"];

export function eventKind(e: SchoolEvent): EventKind {
  return KIND_ORDER.find(k => EVENT_KINDS[k].words!.test(e.title)) ?? "other";
}

/**
 * The calendar writes one "Exams" entry per day. Join same-titled events on
 * consecutive days into one ("Exams · Jan 25 – 29").
 */
export function joinRuns(events: SchoolEvent[]): SchoolEvent[] {
  const result: SchoolEvent[] = [];
  const sorted = [...events].sort((a, b) => a.start.localeCompare(b.start) || (a.time ?? "").localeCompare(b.time ?? ""));
  for (const e of sorted) {
    const run = result.find(r => r.title.toLowerCase() === e.title.toLowerCase() && !r.time && !e.time
      && nextDay(r.end) >= e.start && r.end <= e.end);
    if (run) run.end = e.end;
    else result.push({ ...e });
  }
  return result;
}

function nextDay(day: string): string {
  const d = new Date(day + "T12:00:00");
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** The next exam period on the calendar, if any: "Exams" runs, not one-off tests. */
export function nextExams(events: SchoolEvent[], today: string): SchoolEvent | null {
  return joinRuns(events).find(e => /^exams?$/i.test(e.title.trim()) && e.end >= today) ?? null;
}

/** Days off coming up, so a student can plan around them. */
export function daysOff(events: SchoolEvent[], today: string): SchoolEvent[] {
  return joinRuns(events).filter(e => eventKind(e) === "noschool" && e.end >= today);
}

// The main Calendar ----------------------------------------------------------------

/** The source id the main Calendar uses for the school and board calendars. */
export const SCHOOL_CAL = "school:trudeau";

const KIND_COLOR: Partial<Record<EventKind, string>> = { noschool: "#8BE3B5", exam: "#FF8FA3" };

/**
 * A school event in the shape the main Calendar already draws. Days off are
 * green and exams red, so they stand out; everything else is sky blue.
 */
export function asCalendarEvent(e: SchoolEvent): GoogleEvent {
  const timed = e.time !== null;
  return {
    id: `school-${e.id}`,
    calendar: e.source === "board" ? "YRDSB calendar" : "Trudeau calendar",
    calendar_id: SCHOOL_CAL,
    color: KIND_COLOR[eventKind(e)] ?? "#7CC8FF",
    title: e.title,
    location: e.location,
    all_day: !timed,
    start: timed ? `${e.start}T${e.time}:00` : e.start,
    // Google's all-day end is the day after; ours is the last day itself.
    end: timed ? null : nextDay(e.end),
    link: null,
  };
}
