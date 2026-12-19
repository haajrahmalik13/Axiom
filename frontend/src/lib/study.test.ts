import { describe, expect, it } from "vitest";
import type { Item } from "../types";
import {
  RESOURCES, addMistake, courseCode, gradeOf, loadMistakes, removeMistake, resourcesFor, scoreLine,
  studyClasses, subjectOf, type Mistake,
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

describe("mistakes", () => {
  const memory = () => {
    const data = new Map<string, string>();
    return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
  };
  const mistake = (question: string, course = "MPM2D"): Mistake => ({
    question, choices: ["a", "b", "c", "d"], answer: 1, explanation: "", skill: "", course, topic: "t", saved: "2026-12-19",
  });
  it("keeps the newest first without repeats, and forgets one answered right", () => {
    const store = memory();
    addMistake(mistake("Q1"), store);
    addMistake(mistake("Q2"), store);
    addMistake(mistake("Q1"), store);
    addMistake(mistake("Q1", "ENG2D"), store);
    expect(loadMistakes(store).map(m => m.question + m.course)).toEqual(["Q1ENG2D", "Q1MPM2D", "Q2MPM2D"]);
    removeMistake({ course: "MPM2D", question: "Q1" }, store);
    expect(loadMistakes(store).map(m => m.question + m.course)).toEqual(["Q1ENG2D", "Q2MPM2D"]);
  });
  it("survives broken or missing storage", () => {
    const store = memory();
    store.setItem("axiom.study.mistakes", "{not json");
    expect(loadMistakes(store)).toEqual([]);
    expect(loadMistakes(null)).toEqual([]);
  });
  it("words the score", () => {
    expect(scoreLine(5, 5)).toMatch(/Perfect/);
    expect(scoreLine(1, 5)).toMatch(/more practice/);
  });
});
