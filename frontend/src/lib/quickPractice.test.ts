import { describe, expect, it } from "vitest";
import { nextExamples, practiceSets, remix, suggestedSet } from "./quickPractice";

describe("Built-in practice", () => {
  it("matches the course and topic without using a different subject as a fallback", () => {
    expect(suggestedSet("computing","Unit 2 · circuits")?.title).toBe("Electric circuits");
    expect(suggestedSet("computing","Binary test")?.title).toBe("Logic & binary");
    expect(suggestedSet("science","Unit 1","Grade 11 Biology")?.title).toBe("Cell biology");
    expect(suggestedSet("computing","Resistance","Computer Technology")?.title).toBe("Electric circuits");
    expect(suggestedSet("english","Poems")?.title).toBe("Poetry & imagery");
    expect(suggestedSet("arts","Concert")).toBeUndefined();
  });

  it.each(practiceSets)("keeps the right answer and hint when shuffling $title", set => {
    const round = remix(set.questions, () => 0);
    expect(round.length).toBe(3);
    const retry = remix(round, () => .52);
    retry.forEach((q, i) => {
      const original = set.questions[i];
      expect(new Set(q.choices).size).toEqual(4);
      expect(q.hint?.length).toBeGreaterThan(10);
      expect(q.choices[q.answer]).toBe(original.choices[original.answer]);
      expect(round[i].answer).not.toBe(original.answer);
    });
  });
});

it.each(practiceSets)("gives a fresh example for each skill in $title", set => {
  nextExamples(set.questions).forEach((q, i) => {
    expect(q.skill).toBe(set.questions[i].skill);
    expect(q.question).not.toBe(set.questions[i].question);
    expect(new Set(q.choices).size).toBe(4);
    expect(q.choices[q.answer]).toBeTruthy();
    expect(q.hint).toBeTruthy();
  });
});
