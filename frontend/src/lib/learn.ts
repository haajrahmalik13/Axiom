/**
 * Learn: one guided session that takes a set of cards from new to learned.
 * Each card climbs two steps, like a good tutor would ask: first pick the
 * answer from four (recognize it), then type it from memory (recall it).
 * Missing a card drops it back a step, so the session ends only when every
 * card has been recalled from memory.
 */
import { choicesFor, type Card } from "./study";

export type Stage = 0 | 1 | 2; // 0 pick the answer, 1 type it, 2 learned
export interface LearnItem { card: Card; stage: Stage; missed: boolean; choices: boolean }

/** Up to `size` cards that need it most: due and low boxes first, then new ones. */
export function learnSet(deck: Card[], today: string, size = 10): Card[] {
  const rank = (c: Card) => (c.due <= today ? 0 : 10) + c.box;
  return [...deck].filter((c) => c.box < 5 || c.due <= today)
    .sort((a, b) => rank(a) - rank(b) || a.front.localeCompare(b.front)).slice(0, size);
}

export function startLearn(cards: Card[], deck: Card[]): LearnItem[] {
  return cards.map((card) => {
    const choices = !!choicesFor(card, deck.filter((c) => c.deck === card.deck));
    return { card, stage: choices ? 0 : 1, missed: false, choices };
  });
}

/** The next card to ask: the least learned one, not the one just asked if there's another. */
export function nextItem(items: LearnItem[], lastId: string | null): LearnItem | undefined {
  const open = items.filter((i) => i.stage < 2);
  if (!open.length) return undefined;
  const low = Math.min(...open.map((i) => i.stage));
  const atLow = open.filter((i) => i.stage === low);
  return atLow.find((i) => i.card.id !== lastId) ?? open.find((i) => i.card.id !== lastId) ?? open[0];
}

/** Move a card up a step when right; back a step (to picking, if it can) when wrong. */
export function answer(items: LearnItem[], id: string, right: boolean): LearnItem[] {
  return items.map((i) => {
    if (i.card.id !== id) return i;
    if (right) return { ...i, stage: Math.min(2, i.stage + 1) as Stage };
    return { ...i, missed: true, stage: (i.choices ? 0 : 1) as Stage };
  });
}

export function progress(items: LearnItem[]) {
  return {
    learned: items.filter((i) => i.stage === 2).length,
    typing: items.filter((i) => i.stage === 1).length,
    picking: items.filter((i) => i.stage === 0).length,
    total: items.length,
  };
}
