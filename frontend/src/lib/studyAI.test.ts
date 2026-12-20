import { describe, expect, it } from "vitest";
import type { Item } from "../types";
import { cardFromQuestion, workBody, workChoices, sameWorkedAnswer } from "./studyAI";
import { filterResources } from "./resources";

const item = (over: Partial<Item>): Item => ({
  id: Math.random().toString(36), title: "", content: "", source: "classroom", date_posted: "2026-12-01",
  priority: "medium", ...over,
});

describe("Study Hub with Claude", () => {
  it("offers what's coming up first, then the newest posts, only from this class", () => {
    const course = "Grade 10 Computer Technology TEJ2O1-1";
    const later = item({ id: "later", course, title: "Logic gates quiz", due_date: "2027-01-12" });
    const soon = item({ id: "soon", course, title: "Circuits lab", due_date: "2026-12-22" });
    const old = item({ id: "old", course, title: "Welcome", date_posted: "2026-09-03" });
    const other = item({ id: "other", course: "ENG2D", title: "Essay", due_date: "2026-12-21" });
    expect(workChoices([later, old, other, soon], course, "2026-12-19").map((i) => i.id)).toEqual(["soon", "later", "old"]);
  });

  it("sends a post by id, never its text, and a typed topic trimmed", () => {
    expect(workBody({ itemId: "t1", label: "Circuits lab" }, "TEJ2O")).toEqual({ topic: "Circuits lab", item_id: "t1", course: "TEJ2O" });
    expect(workBody({ topic: "  logic gates " }, null)).toEqual({ topic: "logic gates", item_id: null, course: null });
  });

  it("turns a missed question into a card with the answer and why", () => {
    const card = cardFromQuestion({ question: "OR with inputs 1 and 1?", choices: ["0", "1", "2", "-1"], answer: 1,
      explanation: "OR is on when at least one input is on.", skill: "Logic" });
    expect(card).toEqual({ front: "OR with inputs 1 and 1?", back: "1. OR is on when at least one input is on." });
  });
});

describe("saved resources fit the class", () => {
  it("doesn't score a resource just because the class name says Grade or Academic", () => {
    const results = filterResources("english", "Grade 10 Academic English ENG2D1-3 (period 2)", "", "", "");
    const matched = results.filter((r) => r.score > 0).map((r) => r.resource.name);
    expect(matched).toContain("Build a thesis statement");
    for (const r of results.filter((x) => x.score > 0)) expect(r.resource.tags).toMatch(/\bENG|english|writing|essay/i);
  });
});

it("keeps the pasted excerpt separate from a class post", () => {
  const notes = "A line has a constant rate of change.";
  const result = workBody({ notes: "  " + notes + "  " }, "Math");
  expect(result.notes).toEqual(notes);
  expect(result.item_id).toBeNull();
  expect(workBody({ topic: "Lines" }, "Math")).not.toHaveProperty("notes");
});

it("keeps the punctuation in complete sentence answers", () => {
  expect(cardFromQuestion({choices:["Yes."], answer:0, question:"Question?", skill:"Example", explanation:"Why."}).back).toBe("Yes. Why.");
});

describe("checking a worked answer", () => {
  it("accepts the same numbers in any order or form", () => {
    expect(sameWorkedAnswer("x = -1/3 or x = -2", "x = -1/3 or x = -2")).toBe(true);
    expect(sameWorkedAnswer("-2, -1/3", "x = −1/3 or x = −2")).toBe(true);
    expect(sameWorkedAnswer("-0.333 and -2", "x = -1/3 or x = -2")).toBe(true);
    expect(sameWorkedAnswer("300 ohms", "R = 300 Ω")).toBe(true);
    expect(sameWorkedAnswer("1,200", "1200 J")).toBe(true);
  });
  it("rejects a different or partial answer", () => {
    expect(sameWorkedAnswer("-2", "x = -1/3 or x = -2")).toBe(false);
    expect(sameWorkedAnswer("1/3, 2", "x = -1/3 or x = -2")).toBe(false);
    expect(sameWorkedAnswer("photosynthesis", "respiration")).toBe(false);
  });
});
