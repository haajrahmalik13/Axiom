import { describe, expect, it } from "vitest";
import { answer, learnSet, nextItem, progress, startLearn } from "./learn";
import type { Card } from "./study";

const card = (id: string, over: Partial<Card> = {}): Card => ({
  id, deck: "MPM2D", front: `Q${id}`, back: `A${id}`, box: 0, due: "2026-12-20",
  right: 0, wrong: 0, reviewed_on: null, ...over,
});

describe("learn", () => {
  it("picks due and weak cards first and leaves mastered ones out", () => {
    const deck = [card("1", { box: 3 }), card("2", { box: 0 }), card("3", { box: 5, due: "2027-02-01" }), card("4", { box: 1, due: "2027-01-01" })];
    expect(learnSet(deck, "2026-12-20").map((c) => c.id)).toEqual(["2", "1", "4"]);
  });

  it("starts with multiple choice when the deck has enough other answers, else typing", () => {
    const deck = ["1", "2", "3", "4"].map((id) => card(id));
    expect(startLearn(deck, deck).every((i) => i.stage === 0)).toBe(true);
    const small = deck.slice(0, 2);
    expect(startLearn(small, small).every((i) => i.stage === 1)).toBe(true);
  });

  it("climbs a step when right, drops back when wrong, and ends when all are learned", () => {
    const deck = ["1", "2", "3", "4"].map((id) => card(id));
    let items = startLearn(deck.slice(0, 2), deck);
    items = answer(items, "1", true);
    expect(items[0].stage).toBe(1);
    items = answer(items, "1", false);
    expect(items[0]).toMatchObject({ stage: 0, missed: true });
    for (const id of ["1", "1", "2", "2"]) items = answer(items, id, true);
    expect(progress(items)).toEqual({ learned: 2, typing: 0, picking: 0, total: 2 });
    expect(nextItem(items, null)).toBeUndefined();
  });

  it("asks the least learned card next and avoids repeating the last one", () => {
    const deck = ["1", "2", "3", "4"].map((id) => card(id));
    let items = startLearn(deck.slice(0, 3), deck);
    items = answer(items, "1", true);
    expect(nextItem(items, "2")?.card.id).toBe("3");
    const one = startLearn(deck.slice(0, 1), deck);
    expect(nextItem(one, "1")?.card.id).toBe("1");
  });
});
