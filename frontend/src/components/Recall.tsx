import { useState } from "react";
import { Icon } from "./Icon";
import { api } from "../api";
import { makePrompt, noteLines, noteTokens, sampleNotes, suggestedBlank, type RecallPrompt } from "../lib/recall";
import type { Card } from "../lib/study";

interface Props {
  deck: string;
  today: string;
  cards: Card[];
  onSaved: (cards: Card[]) => void;
  onExit: () => void;
}

export function Recall({ deck, today, cards, onSaved, onExit }: Props) {
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<string[]>([]);
  const [blanks, setBlanks] = useState<number[]>([]);
  const [round, setRound] = useState<RecallPrompt[]>([]);
  const [step, setStep] = useState(0);
  const [typed, setTyped] = useState("");
  const [checked, setChecked] = useState(false);
  const [missed, setMissed] = useState<RecallPrompt[]>([]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const prompts = lines.flatMap((line,i) => makePrompt(line, blanks[i]) ?? []);
  const question = round[step];
  const right = question && typed.trim().toLowerCase() === question.back.toLowerCase();
  const newCards = (missed.length ? missed : round).filter((p,i,list) =>
    !cards.some(c => c.front === p.front && c.back === p.back)
    && list.findIndex(c => c.front === p.front && c.back === p.back) === i);

  function preview(text: string) {
    const parts = noteLines(text);
    setNotes(text);
    setLines(parts);
    setBlanks(parts.map(suggestedBlank));
  }

  function start(list: RecallPrompt[]) {
    setRound(list);
    setStep(0);
    setMissed([]);
    setMessage("");
    setTyped("");
    setChecked(false);
  }

  async function save() {
    setSaving(true);
    try {
      const made = await api.addCards(deck, today, newCards);
      onSaved(made);
      setMessage("Saved to " + deck + ".");
    } catch { setMessage("Couldn’t save your cards. Try again."); }
    finally { setSaving(false); }
  }

  return <section className="study-card recall">
    <div className="study-quiz-head">
      <strong>Recall from notes</strong>
      <button className="text-btn" onClick={onExit} disabled={saving}>Close <Icon name="x" size={16} /></button>
    </div>
    {!lines.length ? <>
      <h2>What are you learning?</h2>
      <p>Paste a few sentences. Choose the words to hide, then fill in the blanks from memory.</p>
      <textarea rows={5} aria-label="Study notes" value={notes} onChange={e => setNotes(e.target.value)}
        placeholder="A metaphor compares two things directly." maxLength={6000} />
      <small>Your notes stay on this page. Only cards you choose to save go to your account.</small>
      <div className="study-actions">
        {!notes && <button className="btn" onClick={() => preview(sampleNotes)}>Try an English example</button>}
        <button className="btn btn-primary" disabled={!notes.trim()} onClick={() => preview(notes)}>Choose blanks</button>
      </div>
    </> : !round.length ? <>
      <h2>Which words should disappear?</h2>
      <p>Tap a word to hide it. Tap it again to skip that sentence.</p>
      {lines.map((line,i) => <div className="recall-line" key={i}>
        {line.length > 980 ? "Split this long line into shorter sentences." :
          noteTokens(line).map((word,j) => j % 2 ?
            <button key={j} aria-pressed={blanks[i] === j}
              onClick={() => setBlanks(blanks.map((v,k) => k === i ? (v === j ? -1 : j) : v))}>{word}</button> : word)}
        {!makePrompt(line, blanks[i]) && <small> · Skipped</small>}
      </div>)}
      <div className="study-actions">
        <button className="btn" onClick={() => setLines([])}>Edit notes</button>
        <button className="btn btn-primary" disabled={!prompts.length} onClick={() => start(prompts)}>Start · {prompts.length} {prompts.length === 1 ? "blank" : "blanks"}</button>
      </div>
    </> : question ? <form key={step} onSubmit={e => {
      e.preventDefault();
      if (!checked) { setChecked(true); return; }
      if (!right) setMissed(list => [...list,question]);
      setStep(step + 1);
      setChecked(false);
      setTyped("");
    }}>
      <div className="study-progress"><span style={{width: ((step + Number(checked))/round.length * 100) + "%"}} /></div>
      <small>{step + 1} of {round.length}</small>
      <h2>{question.front}</h2>
      <input autoFocus autoComplete="off" spellCheck={false} autoCorrect="off" readOnly={checked} value={typed} onChange={e => setTyped(e.target.value)}
        aria-label="Missing word" placeholder="Type the missing word" />
      {checked && <p className={"study-explain " + (right ? "is-right" : "is-wrong")} role="status">
        {right ? "You got it." : "Your notes say “" + question.back + "”."}
      </p>}
      <div className="study-actions"><button className="btn btn-primary">{checked ? (step + 1 === round.length ? "See results" : "Next") : typed.trim() ? "Check answer" : "Show answer"}</button></div>
    </form> : <>
      <h2>{round.length - missed.length} of {round.length} recalled</h2>
      {missed.length > 0 && <ul className="study-missed">{missed.map((p,i) => <li key={i}>{p.front}<b>{p.back}</b></li>)}</ul>}
      <p role="status">{message || (!newCards.length ? "These cards are already in your deck." : "Keep these for your next review in " + deck + ".")}</p>
      <div className="study-actions">
        <button className="btn" disabled={saving} onClick={() => start([])}>Change blanks</button>
        {!!newCards.length && <button className="btn" disabled={saving} onClick={save}>{saving ? "Saving…" : missed.length ? "Save missed cards" : "Save cards"}</button>}
        <button className="btn btn-primary" disabled={saving} onClick={() => start(missed.length ? missed : round)}>{missed.length ? "Retry missed words" : "Play again"}</button>
      </div>
    </>}
  </section>;
}
