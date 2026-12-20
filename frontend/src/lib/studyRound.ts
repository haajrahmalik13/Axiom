import type { QuizQuestion } from "./studyAI";

/** A turn is local to this screen. The two students answer the same question
 * independently. Neither a choice nor a hint is shown across the handoff. */
export interface Turn {
  picks: number[];
  hinted: number[];
  passing: boolean;
}

export const emptyTurn = (): Turn => ({ picks: [], hinted: [], passing: false });

export function answer(turn: Turn, option: number, players: number): Turn {
  if (turn.passing || turn.picks.length >= players || !Number.isInteger(option) || option < 0 || option > 3) return turn;
  const picks = [...turn.picks, option];
  return { ...turn, picks, passing: picks.length < players };
}

export function hint(turn: Turn): Turn {
  const player = turn.picks.length;
  if (turn.passing || turn.hinted.includes(player)) return turn;
  return { ...turn, hinted: [...turn.hinted, player] };
}

export function results(questions: QuizQuestion[], turns: Turn[], players: number) {
  const scores = Array.from({ length: players }, (_, p) =>
    questions.filter((q, i) => turns[i].picks[p] === q.answer).length);
  const wrong = (q: QuizQuestion, i: number) => turns[i].picks.some(n => n !== q.answer);
  return {
    scores,
    missed: questions.filter(wrong),
    review: questions.filter((q, i) => wrong(q, i) || turns[i].hinted.length > 0),
    hints: turns.reduce((n, turn) => n + turn.hinted.length, 0),
  };
}
