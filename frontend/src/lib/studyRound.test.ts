import { expect, it } from "vitest";
import { answer, emptyTurn, hint, results } from "./studyRound";
import { practiceSets } from "./quickPractice";

const questions = practiceSets[0].questions;
it("locks the first answer during a handoff and after the reveal", () => {
  const turn = answer(hint(emptyTurn()), 2, 2);
  expect(turn.passing).toBe(true);
  expect(answer(turn, 3, 2)).toBe(turn);
  expect(hint(turn)).toBe(turn);
  const next = { ...turn, passing: false };
  expect(next.hinted).not.toContain(next.picks.length);
  const end = answer(hint(next), 0, 2);
  expect(end).toEqual({ picks: [2, 0], hinted: [0, 1], passing: false });
  expect(answer(end, 2, 2)).toBe(end);
});

it("includes both students' misses and assisted answers once in the next round", () => {
  const turns = questions.map((q, i) => ({
    picks: [i === 0 ? (q.answer + 1) % 4 : q.answer, i === 1 ? (q.answer + 1) % 4 : q.answer],
    hinted: i === 2 ? [1] : [], passing: false,
  }));
  expect(results(questions, turns, 2)).toEqual({
    scores: [2, 2], hints: 1, missed: questions.slice(0, 2), review: questions,
  });
});

it("keeps solo practice one tap and never changes a locked answer", () => {
  const turns = questions.map(q => answer(emptyTurn(), q.answer, 1));
  expect(turns[0].passing).toBe(false);
  expect(answer(turns[0], 2, 1)).toBe(turns[0]);
  expect(results(questions, turns, 1)).toEqual({ scores: [3], missed: [], review: [], hints: 0 });
});
