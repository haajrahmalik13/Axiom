import { useMemo, useState } from "react";
import { api } from "../api";
import { Icon } from "./Icon";
import { cx } from "./ui";
import { ExplainCard } from "./StudyAI";
import { choicesFor, sameAnswer, type Card } from "../lib/study";
import { answer, nextItem, progress, startLearn, type LearnItem } from "../lib/learn";

/**
 * Learn: a guided session that keeps going until every card in the set has
 * been recalled from memory. Pick it from four first, then type it. A miss
 * sends the card back a step and it comes round again.
 */
export function LearnPath({ cards, deck, today, goal, live, onReviewed, onDone }: {
  cards: Card[]; deck: Card[]; today: string; goal: string | null; live: boolean;
  onReviewed: (card: Card, right: boolean) => void; onDone: () => void;
}) {
  const [frozen] = useState(deck);
  const [items, setItems] = useState<LearnItem[]>(() => startLearn(cards, frozen));
  const [current, setCurrent] = useState<LearnItem | undefined>(() => nextItem(items, null));
  const [asked, setAsked] = useState(0);
  const [result, setResult] = useState<"right" | "wrong" | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");
  // The card as it was when asked: answering changes its stage, not what's on screen.
  const [before, setBefore] = useState<LearnItem | undefined>(current);
  const p = progress(items);
  const card = current?.card;
  const stage = before?.stage ?? 0;
  // A new set of four each time the card is asked, steady while it's on screen.
  const choices = useMemo(() => (card && stage === 0 ? choicesFor(card, frozen.filter((c) => c.deck === card.deck)) : null),
    [card, stage, frozen, asked]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Each card is saved to the schedule once: a miss when first missed, or right when learned clean. */
  function save(c: Card, right: boolean) {
    if (saved.has(c.id)) return;
    setSaved((s) => new Set(s).add(c.id));
    api.reviewCard(c.id, right ? "right" : "wrong", today).then((r) => onReviewed(r, right))
      .catch(() => setError("Couldn’t save an answer. Learning continues; check the server."));
  }

  function mark(right: boolean) {
    if (!card || result) return;
    setResult(right ? "right" : "wrong");
    const updated = answer(items, card.id, right);
    setItems(updated);
    const now = updated.find((i) => i.card.id === card.id)!;
    if (!right) save(card, false);
    else if (now.stage === 2 && !now.missed) save(card, true);
  }
  // The checker was too strict: count it as right after all.
  function overrule() {
    if (!card || !before) return;
    const fixed = { ...before, stage: Math.min(2, before.stage + 1) as LearnItem["stage"] };
    setItems((list) => list.map((i) => i.card.id === card.id ? fixed : i));
    setResult("right");
    if (fixed.stage === 2 && !fixed.missed) {
      api.reviewCard(card.id, "right", today).then((r) => onReviewed(r, true)).catch(() => {});
    }
  }
  function next() {
    const following = nextItem(items, card?.id ?? null);
    setCurrent(following);
    setBefore(following);
    setAsked((n) => n + 1);
    setResult(null);
    setPicked(null);
    setTyped("");
  }

  if (!current || !card) {
    const clean = items.filter((i) => !i.missed).length;
    return (
      <div className="study-card learn-done">
        <Icon name="award" size={34} />
        <h2>All {p.total} learned</h2>
        <p>{clean === p.total ? "Every card right the first time through." : `${clean} right first time. The ${p.total - clean} you missed come back tomorrow, when it counts most.`}</p>
        {goal && <p className="learn-goal">One step closer for <b>{goal}</b>.</p>}
        <div className="study-actions"><button className="btn btn-primary" onClick={onDone}>Done</button></div>
      </div>
    );
  }

  return (
    <div className="study-card study-quiz learn">
      <div className="study-quiz-head">
        <span>Learn{goal ? ` · for ${goal}` : ""}</span>
        <span className="mono">{p.learned} / {p.total} learned</span>
      </div>
      <div className="learn-bar" aria-hidden="true">
        <span className="is-learned" style={{ width: `${(p.learned / p.total) * 100}%` }} />
        <span className="is-typing" style={{ width: `${(p.typing / p.total) * 100}%` }} />
      </div>
      <div className="learn-legend">
        <span><i className="is-picking" />Recognize · {p.picking}</span>
        <span><i className="is-typing" />Recall · {p.typing}</span>
        <span><i className="is-learned" />Learned · {p.learned}</span>
      </div>

      <span className="learn-step">{stage === 0 ? "Pick the answer" : "Now from memory"}</span>
      <h2 className="study-question">{card.front}</h2>

      {stage === 0 && choices ? (
        <div className="study-choices">
          {choices.map((choice, i) => (
            <button key={choice} disabled={!!result}
              className={cx(result && choice === card.back && "is-right", picked === choice && choice !== card.back && "is-wrong")}
              onClick={() => { setPicked(choice); mark(choice === card.back); }}>
              <span className="study-letter">{i + 1}</span>{choice}
            </button>
          ))}
        </div>
      ) : (
        <form className="study-type" onSubmit={(e) => { e.preventDefault(); if (!result && typed.trim()) mark(sameAnswer(typed, card.back)); }}>
          <input autoFocus value={typed} disabled={!!result} onChange={(e) => setTyped(e.target.value)} placeholder="Type the answer" aria-label="Your answer" />
          {!result && <>
            <button className="btn btn-primary" disabled={!typed.trim()}>Check</button>
            <button type="button" className="text-btn" onClick={() => mark(false)}>I don’t know</button>
          </>}
        </form>
      )}

      {result && (
        <div className={cx("study-explain", result === "right" ? "is-right" : "is-wrong")} role="status">
          <b>{result === "right" ? (stage === 1 ? "Learned" : "Right. Next time, from memory.") : "Not yet. It’ll come round again."}</b>
          <p className="study-back">{card.back}</p>
          {result === "wrong" && live && <ExplainCard key={card.id + asked} card={card} given={picked ?? (typed.trim() || null)} />}
        </div>
      )}
      {error && <p className="study-fine is-error" role="alert">{error}</p>}

      <div className="study-actions">
        <button className="btn" onClick={onDone}>Stop</button>
        {result === "wrong" && stage === 1 && typed.trim() && <button className="btn" onClick={overrule}>I was right</button>}
        {result && <button className="btn btn-primary" autoFocus onClick={next}>Next</button>}
      </div>
    </div>
  );
}
