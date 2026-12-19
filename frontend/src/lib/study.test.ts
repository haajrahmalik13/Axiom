import { describe, expect, it } from "vitest";
import type { Item } from "../types";
import {
  matchCards, mixedReview, readiness, streakOf,
  PERSONAL, RESOURCES, choicesFor, classPosts, courseCode, deckNames, deckStats, dueCards, gradeOf, parseCards,
  resourcesFor, sameAnswer, scoreLine, shuffle, studyClasses, studyPlan, subjectOf, type Card,
} from "./study";

const item = (over: Partial<Item>): Item => ({
  id: Math.random().toString(36), title: "", content: "", source: "classroom", date_posted: "2026-12-01",
  priority: "medium", ...over,
});

describe("classes and subjects", () => {
  it("reads Ontario course codes", () => {
    expect(courseCode("MPM2D-02 Principles of Math")).toBe("MPM2D");
    expect(gradeOf("SCH4U")).toBe(12);
    expect(courseCode("Crochet Club")).toBeNull();
    expect(courseCode("Mr. Smith's Grade 10 English ENG2D1-3 (period 2)")).toBe("ENG2D");
    expect(courseCode("P1 - Computer Technology TEJ2O1-1 (26/27-S1)")).toBe("TEJ2O");
    expect(subjectOf("TEJ2O1")).toBe("computing");
  });
  it("finds the subject from the code, or from the name without one", () => {
    expect(subjectOf("SNC2D Science")).toBe("science");
    expect(subjectOf("CHC2D")).toBe("history");
    expect(subjectOf("CGC1D")).toBe("geography");
    expect(subjectOf("ICS3U")).toBe("computing");
    expect(subjectOf("ENG2D")).toBe("english");
    expect(subjectOf("Grade 10 Chemistry")).toBe("science");
    expect(subjectOf("Homeroom")).toBe("other");
  });
  it("lists each Classroom class once with its upcoming tests and assignments, soonest first", () => {
    const items = [
      item({ course: "MPM2D Math", category: "test", due_date: "2026-12-22", title: "Unit 3 test" }),
      item({ course: "MPM2D Math", category: "assignment", deadline: "2026-12-20", title: "Worksheet" }),
      item({ course: "MPM2D Math", category: "test", due_date: "2026-12-01", title: "Old test" }),
      item({ course: "MPM2D Math", category: "test", due_date: "2026-12-23", status: "done" }),
      item({ course: "MPM2D Math", category: "announcement", event_date: "2026-12-22" }),
      item({ course: "ENG2D", category: "assignment" }),
      item({ source: "gmail", course: "Not a class" }),
    ];
    const classes = studyClasses(items, "2026-12-19");
    expect(classes.map(c => c.name)).toEqual(["ENG2D", "MPM2D Math"]);
    expect(classes[1].upcoming.map(i => i.title)).toEqual(["Worksheet", "Unit 3 test"]);
    expect(classes[1]).toMatchObject({ code: "MPM2D", grade: 10, subject: "math" });
    expect(classes[0].upcoming).toEqual([]);
  });
});

describe("resources", () => {
  it("gives every subject real https links and always the curriculum", () => {
    for (const subject of Object.keys(RESOURCES) as (keyof typeof RESOURCES)[]) {
      const list = resourcesFor(subject);
      expect(list.length).toBeGreaterThan(1);
      expect(list.at(-1)!.name).toBe("Ontario curriculum");
      for (const r of list) expect(r.url).toMatch(/^https:\/\//);
    }
  });
});

const card = (over: Partial<Card>): Card => ({
  id: Math.random().toString(36), deck: "SNC2D", front: "f", back: "b", box: 0, due: "2026-12-19",
  right: 0, wrong: 0, reviewed_on: null, ...over,
});
// A fixed "random" source so shuffles repeat.
const seeded = (seed = 1) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

describe("decks", () => {
  it("lists classes, then other decks with cards, then Personal", () => {
    const classes = studyClasses([item({ course: "MPM2D Math" })], "2026-12-19");
    const cards = [card({ deck: "Driving test" }), card({ deck: "MPM2D Math" }), card({ deck: PERSONAL })];
    expect(deckNames(classes, cards)).toEqual(["MPM2D Math", "Driving test", PERSONAL]);
  });
  it("counts due, new and mastered cards, and puts shaky due cards first", () => {
    const cards = [
      card({ id: "a", box: 3, due: "2026-12-18" }), card({ id: "b", box: 0 }),
      card({ id: "c", box: 5, due: "2027-01-10" }), card({ id: "d", box: 1, due: "2026-12-19" }),
    ];
    expect(deckStats(cards, "2026-12-19")).toEqual({ total: 4, due: 3, fresh: 1, mastered: 1 });
    expect(dueCards(cards, "2026-12-19").map((c) => c.id)).toEqual(["b", "d", "a"]);
  });
});

describe("pasting a list", () => {
  it("splits each line at a tab, dash, colon or equals sign, whichever comes first", () => {
    const { cards, skipped } = parseCards(
      "Mitochondria\tMakes ATP\nRibosome - builds proteins\nCell: the basic unit - of life\n\nE = mc squared\njust a note\n",
    );
    expect(cards).toEqual([
      { front: "Mitochondria", back: "Makes ATP" },
      { front: "Ribosome", back: "builds proteins" },
      { front: "Cell", back: "the basic unit - of life" },
      { front: "E", back: "mc squared" },
    ]);
    expect(skipped).toBe(1);
  });
  it("keeps hyphenated words and times together", () => {
    expect(parseCards("Self-esteem - how you value yourself").cards[0].front).toBe("Self-esteem");
    expect(parseCards("https://example.com").cards).toEqual([]);
  });
});

describe("quizzes from your cards", () => {
  const deck = ["ATP", "Proteins", "Glucose", "DNA", "Lipids"].map((back, i) => card({ id: String(i), back }));
  it("gives four different choices including the answer", () => {
    const choices = choicesFor(deck[0], deck, seeded())!;
    expect(choices).toHaveLength(4);
    expect(new Set(choices).size).toBe(4);
    expect(choices).toContain("ATP");
  });
  it("needs at least three other answers", () => {
    expect(choicesFor(deck[0], deck.slice(0, 3))).toBeNull();
    expect(choicesFor(deck[0], [...deck.slice(0, 3), card({ back: "atp." })])).toBeNull();
  });
  it("marks typed answers fairly", () => {
    expect(sameAnswer("the mitochondria", "Mitochondria")).toBe(true);
    expect(sameAnswer("mitocondria", "Mitochondria")).toBe(true);   // one typo
    expect(sameAnswer("Écosystème", "ecosysteme")).toBe(true);
    expect(sameAnswer("DNA", "RNA")).toBe(false);                   // short answers must be exact
    expect(sameAnswer("", "x")).toBe(false);
  });
  it("shuffles without losing anything", () => {
    expect(shuffle([1, 2, 3, 4], seeded()).sort()).toEqual([1, 2, 3, 4]);
  });
  it("words the score", () => {
    expect(scoreLine(5, 5)).toMatch(/Perfect/);
    expect(scoreLine(1, 5)).toMatch(/tomorrow/);
  });
});

describe("test plan", () => {
  it("spaces study days before the test and skips past ones", () => {
    expect(studyPlan("2027-01-15", "2026-12-19")).toEqual(["2027-01-08", "2027-01-11", "2027-01-13", "2027-01-14"]);
    expect(studyPlan("2026-12-22", "2026-12-19")).toEqual(["2026-12-20", "2026-12-21"]);
    expect(studyPlan("2026-12-19", "2026-12-19")).toEqual(["2026-12-19"]);
    expect(studyPlan("2026-12-01", "2026-12-19")).toEqual([]);
  });
  it("lists a class's own posts, newest first", () => {
    const posts = classPosts([
      item({ course: "ENG2D", title: "old", date_posted: "2026-12-01" }),
      item({ course: "ENG2D", title: "new", date_posted: "2026-12-15" }),
      item({ course: "ENG2D", title: "gone", status: "dismissed" }),
      item({ course: "MPM2D", title: "other" }),
    ], "ENG2D");
    expect(posts.map((p) => p.title)).toEqual(["new", "old"]);
  });
});

describe("habits", () => {
  const day = (d: string, reviews = 5) => ({ day: d, reviews, right: reviews });
  it("counts a streak through yesterday until today is done", () => {
    const days = [day("2026-12-15"), day("2026-12-17"), day("2026-12-18")];
    expect(streakOf(days, "2026-12-19")).toEqual({ current: 2, best: 2, doneToday: false });
    expect(streakOf([...days, day("2026-12-19")], "2026-12-19")).toEqual({ current: 3, best: 3, doneToday: true });
    expect(streakOf(days, "2026-12-20").current).toBe(0);
    expect(streakOf([day("2026-11-01"), day("2026-11-02"), day("2026-11-03"), day("2026-12-19")], "2026-12-19")).toEqual({ current: 1, best: 3, doneToday: true });
  });

  it("measures readiness from boxes", () => {
    expect(readiness([])).toBe(0);
    expect(readiness([card({ front: "a", back: "1", box: 5 }), card({ front: "b", back: "2", box: 0 })])).toBe(50);
  });

  it("mixes due cards across decks", () => {
    const cards = [
      card({ front: "a1", back: "x", deck: "A", due: "2026-12-19" }), card({ front: "a2", back: "x", deck: "A", due: "2026-12-19" }),
      card({ front: "a3", back: "x", deck: "A", due: "2026-12-19" }), card({ front: "b1", back: "y", deck: "B", due: "2026-12-18" }),
      card({ front: "b2", back: "y", deck: "B", due: "2026-12-30" }),
    ];
    const mixed = mixedReview(cards, "2026-12-19", 30, () => 0.3);
    expect(mixed).toHaveLength(4);
    expect(mixed.map((c) => c.deck)).toEqual(["A", "B", "A", "A"]);
  });

  it("picks Match pairs whose fronts and backs are all different", () => {
    const deck = [card({ front: "a", back: "1" }), card({ front: "b", back: "1" }), card({ front: "c", back: "2" }), card({ front: "d", back: "3" })];
    const picked = matchCards(deck, 6, () => 0.5);
    expect(new Set(picked.map((c) => c.back)).size).toBe(picked.length);
    expect(picked).toHaveLength(3);
  });
});
