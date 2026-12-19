import { useEffect, useMemo, useState } from "react";
import type { Item, TaskInput } from "../types";
import { api } from "../api";
import { Icon } from "../components/Icon";
import { cx } from "../components/ui";
import { dayName, postedAgo, shortDate } from "../lib/time";
import { presentTitle } from "../lib/present";
import {
  PERSONAL, STUDY_TIPS, choicesFor, classPosts, deckNames, deckStats, dueCards, dueOf, parseCards, resourcesFor,
  sameAnswer, scoreLine, shuffle, studyClasses, studyPlan, subjectOf, type Card, type StudyClass,
} from "../lib/study";
import "../styles/study.css";

interface Props {
  items: Item[];
  today: string;
  onOpen: (id: string) => void;
  onFocus: (id: string) => void;
  onAddTasks: (tasks: TaskInput[]) => Promise<void>;
}

type Tab = "practise" | "cards" | "plan" | "posts" | "resources";
type Mode = "flip" | "choice" | "type";
const SESSION = 20; // cards per practice round

const SUBJECT_NAMES: Record<string, string> = {
  math: "Math", science: "Science", english: "English", french: "French", history: "History",
  geography: "Geography", computing: "Computer science", business: "Business", arts: "Arts",
  health: "Health & PE", social: "Social sciences", tech: "Technology", languages: "Languages",
  careers: "Civics & careers", other: "General",
};

const shortName = (title: string, course: string) => title.replace(`${course}: `, "");

export function Study({ items, today, onOpen, onFocus, onAddTasks }: Props) {
  const classes = useMemo(() => studyClasses(items, today), [items, today]);
  const [cards, setCards] = useState<Card[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("practise");
  const [round, setRound] = useState<{ mode: Mode; queue: Card[] } | null>(null);

  useEffect(() => {
    api.studyCards().then(setCards).catch((e: Error) => setLoadError(e.message));
  }, []);

  const decks = deckNames(classes, cards ?? []);
  const deck = selected && decks.includes(selected) ? selected : decks[0];
  const cls: StudyClass | undefined = classes.find((c) => c.name === deck);
  const inDeck = (cards ?? []).filter((c) => c.deck === deck);
  const subject = cls?.subject ?? (deck === PERSONAL ? "other" : subjectOf(deck));
  const tabs: [Tab, string][] = [
    ["practise", "Practise"], ["cards", `Cards${inDeck.length ? ` · ${inDeck.length}` : ""}`], ["plan", "Test plan"],
    ...(cls ? [["posts", "Class posts"] as [Tab, string]] : []), ["resources", "Resources"],
  ];

  function pick(name: string) {
    setSelected(name);
    setRound(null);
    if (tab === "posts" && !classes.some((c) => c.name === name)) setTab("practise");
  }
  const replace = (card: Card) => setCards((list) => list?.map((c) => (c.id === card.id ? card : c)) ?? null);

  return (
    <div className="view study">
      <header className="view-head compact">
        <div className="stamp">STUDY HUB</div>
        <h1 className="display">Study Hub</h1>
        <p className="briefing">
          Make flashcards for each class, practise them on a schedule that beats cramming, and plan study days before every test.
        </p>
      </header>

      <div className="study-layout">
        <nav className="study-classes" aria-label="Decks">
          {decks.map((name) => {
            const c = classes.find((x) => x.name === name);
            const due = (cards ?? []).filter((x) => x.deck === name && x.due <= today).length;
            return (
              <button key={name} aria-pressed={name === deck} onClick={() => pick(name)}>
                <b>{name === PERSONAL ? "Personal" : name}</b>
                <small>
                  {name === PERSONAL ? "Cards for anything else"
                    : c ? [c.grade && `Grade ${c.grade}`, SUBJECT_NAMES[c.subject]].filter(Boolean).join(" · ") : "Your deck"}
                  {due > 0 && <span className="chip tone-iris">{due} due</span>}
                  {c && c.upcoming.length > 0 && <span className="chip tone-amber">{c.upcoming.length} coming up</span>}
                </small>
              </button>
            );
          })}
          {!classes.length && (
            <p className="study-empty">Your Classroom classes appear here after you sync with your school account.</p>
          )}
        </nav>

        <section className="study-main">
          <h2 className="study-class-name">{deck}</h2>
          {round ? (
            <Practice
              key={round.mode + round.queue[0]?.id}
              mode={round.mode}
              queue={round.queue}
              deck={inDeck}
              today={today}
              onReviewed={replace}
              onDone={() => setRound(null)}
            />
          ) : (
            <>
              <div className="study-tabs" role="tablist">
                {tabs.map(([id, label]) => (
                  <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>
                ))}
              </div>
              {loadError && <div className="study-card study-status is-error" role="alert"><span>Couldn’t load your cards: {loadError}</span></div>}
              {tab === "practise" && (
                <PractiseTab cards={cards} deck={inDeck} today={today} onStart={(mode, queue) => setRound({ mode, queue })} onCards={() => setTab("cards")} />
              )}
              {tab === "cards" && cards && (
                <CardsTab
                  deck={deck}
                  list={inDeck}
                  today={today}
                  onAdded={(made) => setCards((list) => [...(list ?? []), ...made])}
                  onChanged={replace}
                  onDeleted={(id) => setCards((list) => list?.filter((c) => c.id !== id) ?? null)}
                />
              )}
              {tab === "plan" && <PlanTab cls={cls} deck={deck} items={items} today={today} cardCount={inDeck.length} onOpen={onOpen} onFocus={onFocus} onAddTasks={onAddTasks} />}
              {tab === "posts" && cls && <PostsTab course={cls.name} items={items} today={today} onOpen={onOpen} />}
              {tab === "resources" && <ResourcesTab subject={subject} />}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

// ---------- Practise ----------

function PractiseTab({ cards, deck, today, onStart, onCards }: {
  cards: Card[] | null; deck: Card[]; today: string; onStart: (mode: Mode, queue: Card[]) => void; onCards: () => void;
}) {
  if (!cards) return <div className="study-card study-status" role="status"><span className="study-spinner" aria-hidden="true" />Loading your cards…</div>;
  if (!deck.length) {
    return (
      <div className="study-card study-empty-deck">
        <h3><Icon name="book" size={16} />No cards in this deck yet</h3>
        <p>Write a card for each term, formula or date you need to know, or paste a whole list from your notes. Then practise here.</p>
        <button className="btn btn-primary" onClick={onCards}><Icon name="plus" size={15} />Add cards</button>
      </div>
    );
  }
  const stats = deckStats(deck, today);
  const due = dueCards(deck, today);
  // Due cards first, then the rest in a new order each time.
  const mixed = [...due, ...shuffle(deck.filter((c) => c.due > today))].slice(0, SESSION);
  const canChoose = deck.filter((c) => choicesFor(c, deck)).length > 0;
  return (
    <>
      <div className="study-stats">
        <div><b className="mono">{stats.due}</b><span>due today</span></div>
        <div><b className="mono">{stats.fresh}</b><span>new</span></div>
        <div><b className="mono">{stats.mastered}<small>/{stats.total}</small></b><span>mastered</span></div>
      </div>
      <div className="study-modes">
        <button className="study-mode" onClick={() => onStart("flip", due.length ? due.slice(0, SESSION) : mixed)}>
          <Icon name="undo" size={18} />
          <b>{due.length ? `Review ${Math.min(due.length, SESSION)} due` : "Flashcards"}</b>
          <span>{due.length ? "Recall each answer, then flip to check." : "Nothing due. Practise ahead anyway."}</span>
        </button>
        <button className="study-mode" disabled={!canChoose} onClick={() => onStart("choice", mixed.filter((c) => choicesFor(c, deck)))}>
          <Icon name="check" size={18} />
          <b>Multiple choice</b>
          <span>{canChoose ? "Pick the right answer from four." : "Needs at least 4 cards with different answers."}</span>
        </button>
        <button className="study-mode" onClick={() => onStart("type", mixed)}>
          <Icon name="pencil" size={18} />
          <b>Type the answer</b>
          <span>The hardest and best practice. Small typos are fine.</span>
        </button>
      </div>
      <p className="study-fine">Every answer counts: cards you know come back less often, and ones you miss come back tomorrow.</p>
    </>
  );
}

function Practice({ mode, queue: start, deck, today, onReviewed, onDone }: {
  mode: Mode; queue: Card[]; deck: Card[]; today: string; onReviewed: (card: Card) => void; onDone: () => void;
}) {
  const [queue, setQueue] = useState(start);
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState(false);     // answer revealed (flip) or checked (choice/type)
  const [picked, setPicked] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [result, setResult] = useState<"right" | "wrong" | null>(null);
  const [score, setScore] = useState({ right: 0, seen: new Set<string>() });
  const [error, setError] = useState("");
  const [firstTry, setFirstTry] = useState(false);
  const card = queue[index];
  // The deck as it was when the round started. Saving an answer updates the
  // live deck, which must not reshuffle the choices on screen.
  const [pool] = useState(deck);
  const choices = useMemo(() => (mode === "choice" && card ? choicesFor(card, pool) : null), [mode, card, pool]);

  async function record(outcome: "right" | "wrong") {
    setResult(outcome);
    setShown(true);
    // The first try at each card is what counts for the score.
    setFirstTry(!score.seen.has(card.id));
    if (!score.seen.has(card.id)) {
      setScore((s) => ({ right: s.right + (outcome === "right" ? 1 : 0), seen: new Set(s.seen).add(card.id) }));
    }
    // A missed card comes round again at the end of this session, once.
    if (outcome === "wrong" && queue.filter((c) => c.id === card.id).length === 1) setQueue((q) => [...q, card]);
    try {
      onReviewed(await api.reviewCard(card.id, outcome, today));
    } catch {
      setError("Couldn’t save that answer. Your practice continues; check the server.");
    }
  }

  // The checker was too strict: count it right and don't bring the card back.
  function overrule() {
    setResult("right");
    if (firstTry) setScore((s) => ({ ...s, right: s.right + 1 }));
    setQueue((q) => q.filter((c, i) => i <= index || c.id !== card.id));
    api.reviewCard(card.id, "right", today).then(onReviewed).catch(() => setError("Couldn’t save that answer."));
  }

  function next() {
    setIndex(index + 1);
    setShown(false);
    setPicked(null);
    setTyped("");
    setResult(null);
    setFirstTry(false);
  }

  if (!card) {
    const total = score.seen.size;
    return (
      <div className="study-card study-done">
        <div className="study-score mono">{score.right}/{total}</div>
        <h2>{scoreLine(score.right, total)}</h2>
        <div className="study-actions">
          <button className="btn btn-primary" onClick={onDone}>Done</button>
        </div>
      </div>
    );
  }

  return (
    <div className="study-card study-quiz">
      <div className="study-quiz-head">
        <span>{mode === "flip" ? "Flashcards" : mode === "choice" ? "Multiple choice" : "Type the answer"}</span>
        <span className="mono">{index + 1} / {queue.length}</span>
      </div>
      <div className="study-progress"><span style={{ width: `${(index / queue.length) * 100}%` }} /></div>
      <h2 className="study-question">{card.front}</h2>

      {mode === "flip" && (
        shown ? (
          <div className={cx("study-explain", result === "wrong" ? "is-wrong" : "is-right")}><p className="study-back">{card.back}</p></div>
        ) : (
          <button className="study-reveal" onClick={() => setShown(true)}>Think of the answer, then tap to show it</button>
        )
      )}

      {mode === "choice" && choices && (
        <div className="study-choices">
          {choices.map((choice, i) => (
            <button
              key={choice}
              disabled={shown}
              className={cx(shown && choice === card.back && "is-right", picked === choice && choice !== card.back && "is-wrong")}
              onClick={() => { setPicked(choice); void record(choice === card.back ? "right" : "wrong"); }}
            >
              <span className="study-letter">{"ABCD"[i]}</span>{choice}
            </button>
          ))}
        </div>
      )}

      {mode === "type" && (
        <form className="study-type" onSubmit={(e) => { e.preventDefault(); if (!shown && typed.trim()) void record(sameAnswer(typed, card.back) ? "right" : "wrong"); }}>
          <input autoFocus value={typed} disabled={shown} onChange={(e) => setTyped(e.target.value)} placeholder="Your answer" aria-label="Your answer" />
          {!shown && <button className="btn btn-primary" disabled={!typed.trim()}>Check</button>}
        </form>
      )}
      {mode !== "flip" && shown && (
        <div className={cx("study-explain", result === "right" ? "is-right" : "is-wrong")} role="status">
          <b>{result === "right" ? "Correct" : "Not quite"}</b>
          <p className="study-back">{card.back}</p>
        </div>
      )}
      {error && <p className="study-fine is-error" role="alert">{error}</p>}

      <div className="study-actions">
        <button className="btn" onClick={onDone}>Stop</button>
        {mode === "flip" && shown && !result && (
          <>
            <button className="btn" onClick={() => void record("wrong")}>Not yet</button>
            <button className="btn btn-primary" onClick={() => void record("right")}>Got it</button>
          </>
        )}
        {mode === "type" && shown && result === "wrong" && (
          <button className="btn" onClick={overrule}>I was right</button>
        )}
        {result && <button className="btn btn-primary" onClick={next}>{index + 1 === queue.length ? "See score" : "Next"}</button>}
      </div>
    </div>
  );
}

// ---------- Cards ----------

function CardsTab({ deck, list, today, onAdded, onChanged, onDeleted }: {
  deck: string; list: Card[]; today: string;
  onAdded: (cards: Card[]) => void; onChanged: (card: Card) => void; onDeleted: (id: string) => void;
}) {
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [paste, setPaste] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const parsed = useMemo(() => parseCards(paste), [paste]);

  async function add(newCards: { front: string; back: string }[], done: () => void) {
    setBusy(true);
    setMessage("");
    try {
      onAdded(await api.addCards(deck, today, newCards));
      done();
      setMessage(newCards.length === 1 ? "Card added." : `${newCards.length} cards added.`);
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <form className="study-card study-add" onSubmit={(e) => { e.preventDefault(); void add([{ front, back }], () => { setFront(""); setBack(""); }); }}>
        <h3><Icon name="plus" size={16} />New card</h3>
        <input value={front} onChange={(e) => setFront(e.target.value)} maxLength={1000} placeholder="Front: a term, question or date" aria-label="Front" disabled={busy} />
        <textarea value={back} onChange={(e) => setBack(e.target.value)} maxLength={2000} rows={2} placeholder="Back: the answer" aria-label="Back" disabled={busy} />
        <div className="study-actions">
          <button className="btn btn-primary" disabled={busy || !front.trim() || !back.trim()}>Add card</button>
        </div>
        <details className="study-paste">
          <summary>Paste a list instead</summary>
          <p className="study-fine">One card per line: <code>term - definition</code>, <code>term: definition</code> or a copied two-column table. A Quizlet export works too.</p>
          <textarea value={paste} onChange={(e) => setPaste(e.target.value)} rows={6} placeholder={"Mitochondria - makes energy for the cell\nRibosome - builds proteins"} aria-label="List of cards" disabled={busy} />
          <div className="study-actions">
            {paste.trim() && (
              <span className="study-fine">
                {parsed.cards.length} {parsed.cards.length === 1 ? "card" : "cards"} ready
                {parsed.skipped > 0 && ` · ${parsed.skipped} ${parsed.skipped === 1 ? "line" : "lines"} without a separator skipped`}
              </span>
            )}
            <button type="button" className="btn btn-primary" disabled={busy || !parsed.cards.length}
              onClick={() => void add(parsed.cards.slice(0, 300), () => setPaste(""))}>
              Add {parsed.cards.length || ""} cards
            </button>
          </div>
        </details>
        {message && <p className="study-fine" role="status">{message}</p>}
      </form>

      {list.length > 0 && (
        <ul className="study-card study-list">
          {list.map((card) => editing === card.id ? (
            <CardEditor key={card.id} card={card} onSaved={(c) => { onChanged(c); setEditing(null); }} onCancel={() => setEditing(null)} />
          ) : (
            <li key={card.id}>
              <div className="study-list-text">
                <b>{card.front}</b>
                <span>{card.back}</span>
              </div>
              <span className="study-boxes" title={card.box ? `Box ${card.box} of 5 · next ${dayName(card.due, today)}` : "New"}>
                {[1, 2, 3, 4, 5].map((n) => <i key={n} className={cx(n <= card.box && "is-on")} />)}
              </span>
              <button className="icon-btn" title="Edit" onClick={() => setEditing(card.id)}><Icon name="pencil" size={15} /></button>
              <button className="icon-btn" title="Delete" onClick={() => {
                if (!window.confirm(`Delete the card "${card.front}"?`)) return;
                api.deleteCard(card.id).then(() => onDeleted(card.id)).catch(() => setMessage("Couldn’t delete that card."));
              }}><Icon name="trash" size={15} /></button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function CardEditor({ card, onSaved, onCancel }: { card: Card; onSaved: (card: Card) => void; onCancel: () => void }) {
  const [front, setFront] = useState(card.front);
  const [back, setBack] = useState(card.back);
  const [error, setError] = useState("");
  return (
    <li className="study-edit">
      <input value={front} onChange={(e) => setFront(e.target.value)} aria-label="Front" maxLength={1000} />
      <textarea value={back} onChange={(e) => setBack(e.target.value)} aria-label="Back" rows={2} maxLength={2000} />
      {error && <p className="study-fine is-error">{error}</p>}
      <div className="study-actions">
        <button className="btn" onClick={onCancel}>Cancel</button>
        <button className="btn btn-primary" disabled={!front.trim() || !back.trim()}
          onClick={() => api.editCard(card.id, front, back).then(onSaved).catch((e: Error) => setError(e.message))}>Save</button>
      </div>
    </li>
  );
}

// ---------- Test plan ----------

function PlanTab({ cls, deck, items, today, cardCount, onOpen, onFocus, onAddTasks }: {
  cls?: StudyClass; deck: string; items: Item[]; today: string; cardCount: number;
  onOpen: (id: string) => void; onFocus: (id: string) => void; onAddTasks: (tasks: TaskInput[]) => Promise<void>;
}) {
  const [custom, setCustom] = useState({ name: "", date: "" });
  const [adding, setAdding] = useState<string | null>(null);
  const tests: { key: string; item?: Item; name: string; date: string }[] =
    (cls?.upcoming ?? []).map((i) => ({ key: i.id, item: i, name: shortName(i.title, cls!.name), date: dueOf(i)! }));
  if (custom.name.trim() && custom.date >= today) tests.push({ key: "custom", name: custom.name.trim(), date: custom.date });

  const titleFor = (name: string) => `Study: ${name}`;
  const already = (name: string, day: string) =>
    items.some((i) => i.source === "me" && i.title === titleFor(name) && (i.deadline === day || i.event_date === day || i.due_date === day));

  async function add(name: string, date: string, days: string[]) {
    setAdding(name);
    const note = `Spaced study for ${name} on ${shortDate(date)}.${cardCount ? ` Practise your ${deck} cards in Study Hub.` : ""}`;
    await onAddTasks(days.filter((d) => !already(name, d)).map((d) => ({ title: titleFor(name), date: d, kind: "task", note })));
    setAdding(null);
  }

  return (
    <>
      {tests.length ? tests.map((t) => {
        const days = studyPlan(t.date, today);
        const missing = days.filter((d) => !already(t.name, d));
        return (
          <div key={t.key} className="study-card study-plan">
            <div className="study-plan-head">
              <div>
                <b>{t.name}</b>
                <small>{t.item ? (t.item.category === "test" ? "Test" : "Assignment") : "Your date"} · {dayName(t.date, today)}</small>
              </div>
              {t.item && <button className="text-btn" onClick={() => onOpen(t.item!.id)}>Open post <Icon name="arrow" size={13} /></button>}
            </div>
            <p className="study-fine">Short sessions on these days beat one long night before:</p>
            <div className="study-days">
              {days.map((d) => (
                <span key={d} className={cx("chip", already(t.name, d) ? "tone-jade" : "tone-iris")}>
                  {already(t.name, d) && <Icon name="check" size={12} />}{dayName(d, today)}
                </span>
              ))}
            </div>
            <div className="study-actions">
              {t.item && <button className="btn" onClick={() => onFocus(t.item!.id)}><Icon name="timer" size={15} />Focus on it now</button>}
              <button className="btn btn-primary" disabled={!missing.length || adding === t.name} onClick={() => void add(t.name, t.date, days)}>
                {missing.length ? `Add ${missing.length} study ${missing.length === 1 ? "session" : "sessions"} to my schedule` : "On your schedule"}
              </button>
            </div>
          </div>
        );
      }) : (
        <div className="study-card">
          <h3><Icon name="flag" size={16} />No tests found</h3>
          <p className="study-fine">
            {cls ? "Nothing with a date is coming up in this class on Classroom. " : ""}Know a test date? Add it below to get a study plan.
          </p>
        </div>
      )}
      <form className="study-card study-custom" onSubmit={(e) => e.preventDefault()}>
        <h3><Icon name="calendar" size={16} />Plan for another test</h3>
        <div className="study-topic-row">
          <input value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} maxLength={120} placeholder="e.g. Unit 3 test" aria-label="Test name" />
          <input type="date" value={custom.date} min={today} onChange={(e) => setCustom({ ...custom, date: e.target.value })} aria-label="Test date" />
        </div>
        {custom.name.trim() && custom.date >= today && <p className="study-fine">Your plan appears above.</p>}
      </form>
    </>
  );
}

// ---------- Class posts ----------

function PostsTab({ course, items, today, onOpen }: { course: string; items: Item[]; today: string; onOpen: (id: string) => void }) {
  const posts = classPosts(items, course);
  if (!posts.length) return <div className="study-card"><p className="study-fine">No posts from this class yet.</p></div>;
  return (
    <ul className="study-card study-posts">
      {posts.map((p) => {
        const due = dueOf(p);
        return (
          <li key={p.id}>
            <button onClick={() => onOpen(p.id)}>
              <b>{presentTitle(p).title}</b>
              <small>
                {p.category === "test" ? "Test" : p.category === "assignment" ? "Assignment" : "Post"} · {postedAgo(p.date_posted, today)}
                {due && due >= today ? ` · due ${dayName(due, today)}` : ""}
              </small>
            </button>
            {p.url && <a className="icon-btn" href={p.url} target="_blank" rel="noreferrer" title="Open in Classroom"><Icon name="external" size={15} /></a>}
          </li>
        );
      })}
    </ul>
  );
}

// ---------- Resources ----------

function ResourcesTab({ subject }: { subject: ReturnType<typeof subjectOf> }) {
  return (
    <>
      <div className="study-card">
        <h3><Icon name="bookmark" size={16} />Free resources{subject !== "other" ? ` · ${SUBJECT_NAMES[subject]}` : ""}</h3>
        <ul className="study-resources">
          {resourcesFor(subject).map((r) => (
            <li key={r.name + r.url}>
              <a href={r.url} target="_blank" rel="noreferrer"><b>{r.name}</b><span>{r.what}</span><Icon name="external" size={13} /></a>
            </li>
          ))}
        </ul>
        <p className="study-fine">Your textbook (like Nelson) is the best match for your class. Ask your teacher for the online edition.</p>
      </div>
      <div className="study-card">
        <h3><Icon name="sparkle" size={16} />How to study well</h3>
        <ul className="study-tips">
          {STUDY_TIPS.map((t) => <li key={t.name}><b>{t.name}</b><span>{t.how}</span></li>)}
        </ul>
      </div>
    </>
  );
}
