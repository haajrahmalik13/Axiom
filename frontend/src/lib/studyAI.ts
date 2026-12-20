/**
 * Study Hub with Claude: practice quizzes, flashcard drafts and resources
 * matched to the Ontario curriculum. The server makes each one; nothing here
 * calls Claude directly.
 */
import type { Item } from "../types";
import { classPosts, dueOf, sameAnswer } from "./study";

export interface QuizQuestion { question: string; choices: string[]; answer: number; explanation: string; skill: string; hint?: string }
export interface Quiz { title: string; note: string; questions: QuizQuestion[] }
export type QuizResult = { status: "ok"; quiz: Quiz } | { status: "ai_off" };

export interface DraftCard { front: string; back: string }
export type CardDraft = { status: "ok"; note: string; cards: DraftCard[] } | { status: "ai_off" };

export interface FoundResource { url: string; title: string; site: string; kind: "Lesson" | "Practice" | "Video" | "Tool"; why: string; try_this: string }
export interface Found {
  curriculum: { course: string; strand: string; expectations: string[]; url: string | null };
  resources: FoundResource[];
  note: string;
}
export type FoundResult = { status: "ok"; found: Found } | { status: "ai_off" };

/** What to work from: one of the class's posts, a typed topic or a selected excerpt. */
export type Work = { itemId: string; label: string } | { topic: string } | { notes: string };

/** A class's posts to pick from: what's coming up first, then the newest. At most 12. */
export function workChoices(items: Item[], course: string, today: string): Item[] {
  const posts = classPosts(items, course);
  const upcoming = posts.filter((i) => (dueOf(i) ?? "") >= today)
    .sort((a, b) => (dueOf(a) ?? "").localeCompare(dueOf(b) ?? ""));
  return [...upcoming, ...posts.filter((i) => !upcoming.includes(i))].slice(0, 12);
}

/** The body for /study/quiz, /study/cards/draft and /study/resources. */
export function workBody(work: Work, course: string | null): { topic: string; item_id: string | null; course: string | null; notes?: string } {
  if ("notes" in work) return { topic: "Practise the concepts in these notes", item_id: null, course, notes: work.notes.trim() };
  return "itemId" in work
    ? { topic: work.label.slice(0, 200), item_id: work.itemId, course }
    : { topic: work.topic.trim().slice(0, 200), item_id: null, course };
}

/** A missed quiz question as a flashcard: the question, and the answer with why. */
export function cardFromQuestion(q: QuizQuestion): DraftCard {
  const why = q.explanation.length > 400 ? q.explanation.slice(0, 397) + "…" : q.explanation;
  return { front: q.question.slice(0, 500), back: `${q.choices[q.answer].replace(/([^.!?])$/, "$1.")} ${why}`.slice(0, 2000) };
}

// Stuck on a problem, explain, attachments -----------------------------------

export interface Attachment { media_type: string; data: string }

const NUMBER = /-?\d+(?:\.\d+)?(?:\s*\/\s*-?\d+(?:\.\d+)?)?/g;
/** The numbers in an answer, fractions worked out: "x = -1/3 or x = -2" gives [-2, -0.333…]. */
function numbersIn(text: string): number[] {
  const clean = text.replace(/[−–]/g, "-").replace(/(\d),(\d{3})\b/g, "$1$2");
  return (clean.match(NUMBER) ?? []).map((n) => {
    const [top, bottom] = n.split("/").map(Number);
    return bottom === undefined ? top : top / bottom;
  }).filter(Number.isFinite).sort((a, b) => a - b);
}

/** A typed answer to a worked problem: the same words, or the same numbers in any order and form. */
export function sameWorkedAnswer(typed: string, expected: string): boolean {
  if (sameAnswer(typed, expected)) return true;
  const want = numbersIn(expected), got = numbersIn(typed);
  return want.length > 0 && want.length === got.length
    && want.every((n, i) => Math.abs(n - got[i]) <= Math.max(1e-6, Math.abs(n) * 0.005));
}
export interface Solution {
  readable: boolean;
  problem: string;
  topic: string;
  steps: { title: string; work: string }[];
  answer: string;
  practice: { question: string; answer: string; hint: string } | null;
  card: DraftCard | null;
  note: string;
}
export type SolveResult = { status: "ok"; solution: Solution } | { status: "ai_off" };

export interface Explanation { explanation: string; tip: string; example: string }
export type ExplainResult = { status: "ok"; explanation: Explanation } | { status: "ai_off" };
