/**
 * Study Hub: the student's classes and what's coming up in each, their own
 * flashcards with spaced review, quizzes made from those cards, a study plan
 * for each test, and verified free resources by subject.
 *
 * Nothing here uses AI. Classes come from Classroom items Axiom already has;
 * cards are written or pasted by the student and stored on the server.
 */
import type { Item } from "../types";

export type Subject =
  | "math" | "science" | "english" | "french" | "history" | "geography" | "computing"
  | "business" | "arts" | "health" | "social" | "tech" | "languages" | "careers" | "other";

// Ontario course codes: MPM2D = Grade 10 academic math.
// A section number may follow (ENG2D1-3), so end at "not a letter", not a word break.
const CODE = /(?<![A-Z])([A-Z]{3})([1-4])([A-Z0-9])(?![A-Z])/;

export function courseCode(name: string): string | null {
  return CODE.exec(name.toUpperCase())?.slice(1).join("") ?? null;
}
export const gradeOf = (code: string | null) => (code ? Number(code[3]) + 8 : null);

// The first letter names the Ontario subject area.
const AREAS: Record<string, Subject> = {
  A: "arts", B: "business", E: "english", F: "french", G: "careers", H: "social",
  L: "languages", M: "math", P: "health", S: "science", T: "tech",
};
const KEYWORDS: [RegExp, Subject][] = [
  [/math|calculus|functions|algebra/i, "math"],
  [/science|biology|chemistry|physics/i, "science"],
  [/computer|coding|programming/i, "computing"],
  [/english|literature|writing/i, "english"],
  [/fran[cç]ais|french/i, "french"],
  [/history/i, "history"],
  [/geograph/i, "geography"],
  [/civics|careers/i, "careers"],
  [/business|accounting|marketing/i, "business"],
  [/\bart\b|visual|music|drama|dance/i, "arts"],
  [/phys(ical)? ed|health|\bgym\b/i, "health"],
];

export function subjectOf(name: string, code = courseCode(name)): Subject {
  if (code) {
    if (/^IC[SD]|^TEJ/.test(code)) return "computing"; // TEJ: computer technology
    if (/^CH[CWAY]/.test(code)) return "history";
    if (/^CG[CGF]/.test(code)) return "geography";
    if (/^CHV|^GLC/.test(code)) return "careers";
    if (AREAS[code[0]]) return AREAS[code[0]];
  }
  return KEYWORDS.find(([re]) => re.test(name))?.[1] ?? "other";
}

export interface StudyClass { name: string; code: string | null; grade: number | null; subject: Subject; upcoming: Item[] }

/** When a test or assignment is due, from whichever date it has. */
export const dueOf = (item: Item) => item.due_date ?? item.deadline ?? item.event_date ?? null;

/** The student's Classroom classes, each with its upcoming tests and assignments. */
export function studyClasses(items: Item[], today: string): StudyClass[] {
  const names = [...new Set(items.filter(i => i.source === "classroom" && i.course).map(i => i.course!))];
  return names.sort((a, b) => a.localeCompare(b)).map(name => {
    const code = courseCode(name);
    const upcoming = items
      .filter(i => i.course === name && i.status !== "done" && i.status !== "dismissed" && !i.merged_into)
      .filter(i => i.category === "test" || i.category === "assignment")
      .filter(i => (dueOf(i) ?? "") >= today)
      .sort((a, b) => dueOf(a)!.localeCompare(dueOf(b)!))
      .slice(0, 5);
    return { name, code, grade: gradeOf(code), subject: subjectOf(name, code), upcoming };
  });
}

export interface Resource { name: string; url: string; what: string }

// Free sources, each page checked to load (December 19, 2026). Textbooks like
// Nelson are copyrighted: students get them from their teacher, so they're
// mentioned in the page, not linked or copied.
const CURRICULUM: Resource = {
  name: "Ontario curriculum", url: "https://www.dcp.edu.gov.on.ca/en/curriculum",
  what: "What your course expects you to learn, by strand",
};
const KHAN = (path: string, what: string): Resource => ({ name: "Khan Academy", url: `https://www.khanacademy.org/${path}`, what });
const OPENSTAX = (path: string, what: string): Resource => ({ name: "OpenStax", url: `https://openstax.org/subjects/${path}`, what });
const TVO: Resource = { name: "TVO Learn", url: "https://www.tvolearn.com/", what: "Ontario lessons by grade and subject" };

export const RESOURCES: Record<Subject, Resource[]> = {
  math: [KHAN("math", "Videos and practice for every unit"), { name: "Desmos", url: "https://www.desmos.com/calculator", what: "Graph functions to see how they behave" }, OPENSTAX("math", "Free textbooks with worked examples"), TVO],
  science: [KHAN("science", "Biology, chemistry and physics lessons"), { name: "PhET", url: "https://phet.colorado.edu/", what: "Interactive science simulations" }, OPENSTAX("science", "Free science textbooks"), TVO],
  computing: [KHAN("computing", "Programming and computer science"), TVO],
  english: [{ name: "Purdue OWL", url: "https://owl.purdue.edu/owl/purdue_owl.html", what: "Essay structure, grammar and citations" }, KHAN("humanities/grammar", "Grammar lessons and practice")],
  french: [{ name: "IDÉLLO", url: "https://www.idello.org/", what: "French-language videos and lessons from Ontario" }, TVO],
  history: [KHAN("humanities", "World history and art history"), OPENSTAX("humanities", "Free history textbooks"), TVO],
  geography: [OPENSTAX("social-sciences", "Free social science textbooks"), TVO],
  careers: [OPENSTAX("social-sciences", "Free social science textbooks"), TVO],
  social: [OPENSTAX("social-sciences", "Psychology, sociology and more"), KHAN("humanities", "Humanities lessons")],
  business: [KHAN("economics-finance-domain", "Economics, finance and accounting"), OPENSTAX("business", "Free business textbooks")],
  arts: [TVO],
  health: [TVO],
  tech: [TVO],
  languages: [TVO],
  other: [KHAN("", "Lessons and practice in most subjects"), TVO],
};

export function resourcesFor(subject: Subject): Resource[] {
  return [...RESOURCES[subject], CURRICULUM];
}


/** Ways to study that research backs, in a sentence each. */
export const STUDY_TIPS: { name: string; how: string }[] = [
  { name: "Test yourself", how: "Answer from memory before looking. Struggling to recall is what makes it stick, more than rereading." },
  { name: "Space it out", how: "A few short sessions over several days beat one long cram. Review cards resurface on the days you’re about to forget them." },
  { name: "Mix it up", how: "Practise different kinds of questions together, so you learn to pick the method, not just repeat it." },
  { name: "Explain it simply", how: "Teach the idea out loud as if to a friend. Where you get stuck is what to review." },
  { name: "Practice tests", how: "Do old tests and textbook review questions under time, then check every mistake." },
  { name: "Sleep on it", how: "Memory settles while you sleep. An all-nighter costs more than it gains." },
];

/** A score in words, kind but honest. */
export function scoreLine(right: number, total: number): string {
  if (!total) return "";
  const share = right / total;
  if (share === 1) return "Perfect. You know this.";
  if (share >= 0.8) return "Strong. The ones you missed come back tomorrow.";
  if (share >= 0.5) return "Getting there. Missed cards come back tomorrow.";
  return "Keep going. Missed cards come back tomorrow, and spacing it out works.";
}

// ---------- Flashcards ----------

export interface Card {
  id: string;
  deck: string;
  front: string;
  back: string;
  /** 0 new, 1–5 learning to mastered. */
  box: number;
  due: string;
  right: number;
  wrong: number;
  reviewed_on: string | null;
}

export const PERSONAL = "Personal";

/** Decks to show: each class, any other deck with cards, then Personal. */
export function deckNames(classes: StudyClass[], cards: Card[]): string[] {
  const names = classes.map((c) => c.name);
  const extra = [...new Set(cards.map((c) => c.deck))].filter((d) => !names.includes(d) && d !== PERSONAL).sort();
  return [...names, ...extra, PERSONAL];
}

export function deckStats(cards: Card[], today: string) {
  return {
    total: cards.length,
    due: cards.filter((c) => c.due <= today).length,
    fresh: cards.filter((c) => c.box === 0).length,
    mastered: cards.filter((c) => c.box >= 4).length,
  };
}

/** Cards to review today: never-seen and shaky ones first. */
export function dueCards(cards: Card[], today: string): Card[] {
  return cards.filter((c) => c.due <= today).sort((a, b) => a.box - b.box || a.due.localeCompare(b.due));
}

// "term<TAB>definition" (Quizlet's export), "term - definition", "term: definition", "term = definition".
const SEPARATORS = [/\t/, /\s+[-–—]\s+/, /:\s+/, /\s+=\s+/];

/** Turn a pasted list into cards, one per line. Lines it can't split are counted. */
export function parseCards(text: string): { cards: { front: string; back: string }[]; skipped: number } {
  const cards: { front: string; back: string }[] = [];
  let skipped = 0;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    // A tab wins (copied tables); otherwise split at whichever separator comes first.
    const found = SEPARATORS.map((re) => re.exec(line)).filter((m): m is RegExpExecArray => !!m && m.index > 0);
    const sep = found.find((m) => m[0] === "\t") ?? found.sort((x, y) => x.index - y.index)[0];
    const front = sep ? line.slice(0, sep.index).trim() : "";
    const back = sep ? line.slice(sep.index + sep[0].length).trim() : "";
    if (front && back) cards.push({ front: front.slice(0, 1000), back: back.slice(0, 2000) });
    else skipped++;
  }
  return { cards, skipped };
}

/** Shuffle with an optional random source, so tests can fix the order. */
export function shuffle<T>(list: T[], random = Math.random): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Four choices for a card: its answer and three other answers from the same deck. */
export function choicesFor(card: Card, deck: Card[], random = Math.random): string[] | null {
  const others = [...new Set(deck.filter((c) => c.id !== card.id).map((c) => c.back))].filter((b) => !sameAnswer(b, card.back));
  if (others.length < 3) return null;
  return shuffle([card.back, ...shuffle(others, random).slice(0, 3)], random);
}

const normalize = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/^\s*(the|a|an)\s+/, "").replace(/\s+/g, " ").trim();

function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const keep = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = keep;
    }
  }
  return row[b.length];
}

/** Is a typed answer right? Ignores case, accents, punctuation, "the/a" and one typo in longer answers. */
export function sameAnswer(typed: string, expected: string): boolean {
  const a = normalize(typed), b = normalize(expected);
  if (!a) return false;
  return a === b || (b.length >= 6 && distance(a, b) <= 1);
}

/**
 * Study days before a test: a week, four days, two days and one day before,
 * skipping days already past. Spaced sessions beat cramming the night before.
 */
export function studyPlan(testDate: string, today: string): string[] {
  const out: string[] = [];
  const test = new Date(testDate + "T12:00:00");
  for (const before of [7, 4, 2, 1]) {
    const d = new Date(test);
    d.setDate(d.getDate() - before);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    if (iso >= today) out.push(iso);
  }
  if (!out.length && testDate >= today) out.push(today);
  return out;
}

/** Everything a class posted, newest first: assignments, tests and announcements. */
export function classPosts(items: Item[], course: string): Item[] {
  return items.filter((i) => i.course === course && !i.merged_into && i.status !== "dismissed")
    .sort((a, b) => b.date_posted.localeCompare(a.date_posted));
}

// ---------- Habits: daily goal, streaks, readiness ----------

export const DAILY_GOAL = 20;
export interface StudyDay { day: string; reviews: number; right: number }

const dayBefore = (iso: string) => {
  const d = new Date(iso + "T12:00:00");
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
};

/**
 * Days in a row with at least one card answered. Today not done yet doesn't
 * break the streak: it still counts from yesterday until the day is over.
 */
export function streakOf(days: StudyDay[], today: string): { current: number; best: number; doneToday: boolean } {
  const studied = new Set(days.filter((d) => d.reviews > 0).map((d) => d.day));
  const doneToday = studied.has(today);
  let current = 0;
  for (let d = doneToday ? today : dayBefore(today); studied.has(d); d = dayBefore(d)) current++;
  let best = 0;
  let run = 0;
  let last = "";
  for (const d of [...studied].sort()) {
    run = last && dayBefore(d) === last ? run + 1 : 1;
    best = Math.max(best, run);
    last = d;
  }
  return { current, best: Math.max(best, current), doneToday };
}

/** How well a deck is known, 0–100: each card counts by its box (new 0, mastered 100). */
export function readiness(cards: Card[]): number {
  if (!cards.length) return 0;
  return Math.round((cards.reduce((sum, c) => sum + Math.min(c.box, 5), 0) / (cards.length * 5)) * 100);
}

/** About 8 seconds a card. */
export const minutesFor = (count: number) => Math.max(1, Math.round((count * 8) / 60));

/** Due cards from every deck, mixed so the same class doesn't come twice in a row when it can be helped. */
export function mixedReview(cards: Card[], today: string, limit = 30, random = Math.random): Card[] {
  const byDeck = new Map<string, Card[]>();
  for (const c of shuffle(dueCards(cards, today), random)) byDeck.set(c.deck, [...(byDeck.get(c.deck) ?? []), c]);
  const out: Card[] = [];
  let last = "";
  while (out.length < limit && [...byDeck.values()].some((l) => l.length)) {
    const decks = [...byDeck.entries()].filter(([, l]) => l.length).sort((a, b) => b[1].length - a[1].length);
    const [name, list] = decks.find(([d]) => d !== last) ?? decks[0];
    out.push(list.shift()!);
    last = name;
  }
  return out;
}

/** Up to `pairs` cards for Match, each with a different front and back so every tile has one partner. */
export function matchCards(deck: Card[], pairs = 6, random = Math.random): Card[] {
  const fronts = new Set<string>();
  const backs = new Set<string>();
  const picked: Card[] = [];
  for (const c of shuffle(deck, random)) {
    const f = c.front.trim().toLowerCase();
    const b = c.back.trim().toLowerCase();
    if (fronts.has(f) || backs.has(b) || fronts.has(b) || backs.has(f)) continue;
    fronts.add(f);
    backs.add(b);
    picked.push(c);
    if (picked.length === pairs) break;
  }
  return picked;
}
