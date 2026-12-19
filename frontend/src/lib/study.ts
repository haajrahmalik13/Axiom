/**
 * Study help: the student's classes, what's coming up in each, verified free
 * resources by subject, and practice-quiz mistakes to review.
 *
 * Classes come from Classroom items Axiom already has. Quizzes are made by
 * Claude on the server (POST /study/quiz) and are labelled as AI practice.
 * Mistakes are kept in this browser only.
 */
import type { Item } from "../types";

export interface Question { question: string; choices: string[]; answer: number; explanation: string; skill: string }
export interface Quiz { title: string; note: string; questions: Question[] }
export type QuizResult = { status: "ok"; quiz: Quiz } | { status: "ai_off" };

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

// ---------- Mistakes to review (this browser only) ----------

export interface Mistake extends Question { course: string; topic: string; saved: string }

type Store = Pick<Storage, "getItem" | "setItem">;
const KEY = "axiom.study.mistakes";
const MAX_MISTAKES = 150;

function storage(): Store | null {
  try { return window.localStorage; } catch { return null; }
}

export function loadMistakes(store: Store | null = storage()): Mistake[] {
  try {
    const list = JSON.parse(store?.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? list.filter(m => m && typeof m.question === "string" && Array.isArray(m.choices)) : [];
  } catch {
    return [];
  }
}

function write(list: Mistake[], store: Store | null) {
  try { store?.setItem(KEY, JSON.stringify(list.slice(0, MAX_MISTAKES))); } catch { /* private mode or full */ }
}

const same = (a: Mistake, b: { course: string; question: string }) => a.course === b.course && a.question === b.question;

/** Remember a question answered wrong. The newest goes first; repeats move up. */
export function addMistake(m: Mistake, store: Store | null = storage()): Mistake[] {
  const list = [m, ...loadMistakes(store).filter(x => !same(x, m))];
  write(list, store);
  return list.slice(0, MAX_MISTAKES);
}

/** Forget a mistake once it's answered right on review. */
export function removeMistake(m: { course: string; question: string }, store: Store | null = storage()): Mistake[] {
  const list = loadMistakes(store).filter(x => !same(x, m));
  write(list, store);
  return list;
}

/** A score in words, kind but honest. */
export function scoreLine(right: number, total: number): string {
  if (!total) return "";
  const share = right / total;
  if (share === 1) return "Perfect. You know this.";
  if (share >= 0.8) return "Strong. Review the one you missed.";
  if (share >= 0.5) return "Getting there. Go over the explanations, then try again.";
  return "This topic needs more practice. Start with the explanations and the resources below.";
}
