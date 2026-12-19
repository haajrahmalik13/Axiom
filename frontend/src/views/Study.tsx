import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Item, TaskInput } from "../types";
import { api } from "../api";
import { Icon } from "../components/Icon";
import { cx } from "../components/ui";
import { addDays, daysBetween, dayName, postedAgo, shortDate } from "../lib/time";
import { presentTitle } from "../lib/present";
import {
  DAILY_GOAL, PERSONAL, STUDY_TIPS, choicesFor, classPosts, deckNames, deckStats, dueCards, dueOf, matchCards, minutesFor,
  mixedReview, parseCards, readiness, resourcesFor, sameAnswer, scoreLine, shuffle, streakOf, studyClasses, studyPlan,
  subjectOf, type Card, type StudyClass, type StudyDay,
} from "../lib/study";
import { nextExams, type SchoolEvent } from "../lib/trudeau";
import "../styles/study.css";

interface Props {
  items: Item[];
  today: string;
  onOpen: (id: string) => void;
  onFocus: (id: string) => void;
  onAddTasks: (tasks: TaskInput[]) => Promise<void>;
}

type Tab = "practise" | "cards" | "plan" | "posts" | "resources";
type Mode = "flip" | "choice" | "type" | "match";
type Round = { mode: Mode; queue: Card[]; mixed?: boolean };
const SESSION = 20; // cards per practice round

const SUBJECT_NAMES: Record<string, string> = {
  math: "Math", science: "Science", english: "English", french: "French", history: "History",
  geography: "Geography", computing: "Computer science", business: "Business", arts: "Arts",
  health: "Health & PE", social: "Social sciences", tech: "Technology", languages: "Languages",
  careers: "Civics & careers", other: "General",
};

const shortName = (title: string, course: string) => title.replace(`${course}: `, "");
/** "Mr. Campoli's Grade 10 Academic English ENG2D1-3 (period 2)" -> "Grade 10 Academic English". */
const deckLabel = (name: string) => name === PERSONAL ? name
  : name.replace(/^(?:Mr|Ms|Mrs|Mx|Dr)\.?\s+[\w-]+'s\s+/i, "").replace(/^P\d+\s*-\s*/i, "")
    .replace(/\s*\b[A-Z]{3}\d[A-Z][A-Z0-9]?(?:-\d+)?\b.*$/, "").trim() || name;

export function Study({ items, today, onOpen, onFocus, onAddTasks }: Props) {
  const classes = useMemo(() => studyClasses(items, today), [items, today]);
  const [cards, setCards] = useState<Card[] | null>(null);
  const [days, setDays] = useState<StudyDay[]>([]);
  const [events, setEvents] = useState<SchoolEvent[]>([]);
  const [loadError, setLoadError] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("practise");
  const [round, setRound] = useState<Round | null>(null);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api.studyCards().then(setCards).catch((e: Error) => setLoadError(e.message));
    api.studyActivity(addDays(today, -400)).then(setDays).catch(() => {});
    // The school calendar is a bonus: without it there's just no exam countdown.
    api.schoolEvents(today, addDays(today, 150)).then((r) => setEvents(r.events)).catch(() => {});
  }, [today]);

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
  const replace = useCallback((card: Card, right: boolean) => {
    setCards((list) => list?.map((c) => (c.id === card.id ? card : c)) ?? null);
    setDays((list) => {
      const found = list.find((d) => d.day === today);
      const add = (d: StudyDay) => ({ ...d, reviews: d.reviews + 1, right: d.right + (right ? 1 : 0) });
      return found ? list.map((d) => (d.day === today ? add(d) : d)) : [...list, add({ day: today, reviews: 0, right: 0 })];
    });
  }, [today]);
  function start(r: Round) {
    setRound(r);
    requestAnimationFrame(() => top.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  return (
    <div className="view study">
      <header className="view-head compact">
        <div className="stamp">STUDY HUB</div>
        <h1 className="display">Study Hub</h1>
        <p className="briefing">A few minutes a day beats a night of cramming. Your cards come back right before you'd forget them.</p>
      </header>

      {cards && <StudyToday cards={cards} days={days} events={events} classes={classes} today={today}
        onReview={() => start({ mode: "flip", queue: mixedReview(cards, today), mixed: true })}
        onPick={(name) => { pick(name); setTab("practise"); }} />}

      <div className="study-layout" ref={top}>
        <nav className="study-classes" aria-label="Decks">
          {decks.map((name) => {
            const c = classes.find((x) => x.name === name);
            const own = (cards ?? []).filter((x) => x.deck === name);
            const due = own.filter((x) => x.due <= today).length;
            return (
              <button key={name} aria-pressed={name === deck} onClick={() => pick(name)}>
                <b>{deckLabel(name)}</b>
                <small>
                  {name === PERSONAL ? "Cards for anything else"
                    : c ? [c.grade && `Grade ${c.grade}`, SUBJECT_NAMES[c.subject]].filter(Boolean).join(" · ") : "Your deck"}
                  {due > 0 && <span className="chip tone-iris">{due} due</span>}
                  {c && c.upcoming.length > 0 && <span className="chip tone-amber">{c.upcoming.length} coming up</span>}
                </small>
                {own.length > 0 && <span className="study-meter" title={`${readiness(own)}% learned`}><span style={{ width: `${readiness(own)}%` }} /></span>}
              </button>
            );
          })}
          {!classes.length && (
            <p className="study-empty">Your Classroom classes appear here after you sync with your school account.</p>
          )}
        </nav>

        <section className="study-main">
          {round ? (
            round.mode === "match" ? (
              <Match key={round.queue.map((c) => c.id).join()} deck={deck} cards={round.queue} pool={inDeck}
                onAgain={(q) => setRound({ mode: "match", queue: q })} onDone={() => setRound(null)} />
            ) : (
              <Practice
                key={round.mode + round.queue[0]?.id + round.queue.length}
                mode={round.mode}
                queue={round.queue}
                mixed={!!round.mixed}
                pool={cards ?? []}
                today={today}
                onReviewed={replace}
                onAgain={(queue) => setRound({ ...round, queue })}
                onDone={() => setRound(null)}
              />
            )
          ) : (
            <>
              <h2 className="study-class-name">{deckLabel(deck)}</h2>
              <div className="study-tabs" role="tablist">
                {tabs.map(([id, label]) => (
                  <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>
                ))}
              </div>
              {loadError && <div className="study-card study-status is-error" role="alert"><span>Couldn’t load your cards: {loadError}</span></div>}
              {tab === "practise" && (
                <PractiseTab cards={cards} deck={inDeck} deckName={deck} today={today} onStart={(mode, queue) => start({ mode, queue })} onCards={() => setTab("cards")} />
              )}
              {tab === "cards" && cards && (
                <CardsTab
                  deck={deck}
                  list={inDeck}
                  today={today}
                  onAdded={(made) => setCards((list) => [...(list ?? []), ...made])}
                  onChanged={(card) => setCards((list) => list?.map((c) => (c.id === card.id ? card : c)) ?? null)}
                  onDeleted={(id) => setCards((list) => list?.filter((c) => c.id !== id) ?? null)}
                />
              )}
              {tab === "plan" && <PlanTab cls={cls} deck={deck} items={items} today={today} cardCount={inDeck.length} exams={nextExams(events, today)} onOpen={onOpen} onFocus={onFocus} onAddTasks={onAddTasks} />}
              {tab === "posts" && cls && <PostsTab course={cls.name} items={items} today={today} onOpen={onOpen} />}
              {tab === "resources" && <ResourcesTab subject={subject} />}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

// ---------- Today: goal, streak, exam countdown ----------

function Ring({ value, max, children }: { value: number; max: number; children: React.ReactNode }) {
  const share = Math.min(1, max ? value / max : 0);
  const r = 34;
  const c = 2 * Math.PI * r;
  return (
    <div className={cx("study-ring", share >= 1 && "is-full")}>
      <svg viewBox="0 0 80 80" aria-hidden="true">
        <circle cx="40" cy="40" r={r} className="track" />
        <circle cx="40" cy="40" r={r} className="fill" strokeDasharray={c} strokeDashoffset={c * (1 - share)} />
      </svg>
      <div>{children}</div>
    </div>
  );
}

function StudyToday({ cards, days, events, classes, today, onReview, onPick }: {
  cards: Card[]; days: StudyDay[]; events: SchoolEvent[]; classes: StudyClass[]; today: string;
  onReview: () => void; onPick: (deck: string) => void;
}) {
  const done = days.find((d) => d.day === today)?.reviews ?? 0;
  const due = dueCards(cards, today).length;
  const streak = streakOf(days, today);
  const exams = nextExams(events, today);
  const monday = addDays(today, -((new Date(today + "T12:00:00").getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const studied = new Set(days.filter((d) => d.reviews > 0).map((d) => d.day));
  const decks = classes.map((c) => ({ name: c.name, list: cards.filter((x) => x.deck === c.name) }));
  const nextTest = classes.flatMap((c) => c.upcoming.map((i) => ({ c, i, date: dueOf(i)! }))).filter((t) => t.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))[0];

  return (
    <section className="study-today" aria-label="Today">
      <article className="st-goal">
        <Ring value={done} max={DAILY_GOAL}>
          <b className="mono">{done}</b><small>of {DAILY_GOAL}</small>
        </Ring>
        <div>
          <span className="st-label">Today</span>
          {due > 0 ? <>
            <h2>{due} {due === 1 ? "card is" : "cards are"} ready</h2>
            <p>About {minutesFor(Math.min(due, 30))} min, mixed across your classes. Mixing subjects makes recall stick better than one at a time.</p>
            <button className="btn btn-primary" onClick={onReview}><Icon name="play" size={15} />Start today's review</button>
          </> : cards.length ? <>
            <h2>{done >= DAILY_GOAL ? "Goal done. Nice." : "All caught up"}</h2>
            <p>Nothing else is due today{nextDueText(cards, today)}. Add cards from today's class while it's fresh.</p>
          </> : <>
            <h2>Start your first deck</h2>
            <p>Pick a class below and add 10 cards from your notes: terms, formulas, dates. Five minutes a day is enough.</p>
          </>}
        </div>
      </article>

      <article className="st-streak">
        <span className="st-label">Streak</span>
        <div className="st-big">
          <Icon name="sparkle" size={22} />
          <b className="mono">{streak.current}</b>
          <span>{streak.current === 1 ? "day" : "days"}</span>
        </div>
        <div className="st-week" aria-label="This week">
          {week.map((d) => <span key={d} className={cx(studied.has(d) && "on", d === today && "today", d > today && "later")} title={shortDate(d)}>
            {new Date(d + "T12:00:00").toLocaleDateString("en-CA", { weekday: "narrow" })}
          </span>)}
        </div>
        <small>{streak.current > 0 && !streak.doneToday ? "Answer one card today to keep it going." : streak.best > streak.current ? `Best: ${streak.best} days` : "Answer at least one card a day."}</small>
      </article>

      <article className="st-exam">
        {exams ? <>
          <span className="st-label">Exams · school calendar</span>
          <h2>{exams.start <= today ? "Exams are on" : <>in <b className="mono">{daysBetween(today, exams.start)}</b> days</>}</h2>
          <small>{shortDate(exams.start)} – {shortDate(exams.end)}</small>
        </> : nextTest ? <>
          <span className="st-label">Next test or due date</span>
          <h2>{dayName(nextTest.date, today)}</h2>
          <small>{shortName(presentTitle(nextTest.i).title, nextTest.c.name)}</small>
        </> : <>
          <span className="st-label">Ready for tests</span>
          <h2>How well you know each class</h2>
        </>}
        <ul className="st-ready">
          {decks.map((d) => <li key={d.name}>
            <button onClick={() => onPick(d.name)}>
              <span>{deckLabel(d.name)}</span>
              <span className="study-meter"><span style={{ width: `${readiness(d.list)}%` }} /></span>
              <small className="mono">{d.list.length ? `${readiness(d.list)}%` : "no cards"}</small>
            </button>
          </li>)}
        </ul>
      </article>
    </section>
  );
}

function nextDueText(cards: Card[], today: string): string {
  const next = cards.map((c) => c.due).filter((d) => d > today).sort()[0];
  return next ? `. Next review: ${dayName(next, today)}` : "";
}

// ---------- Practise ----------

function PractiseTab({ cards, deck, deckName, today, onStart, onCards }: {
  cards: Card[] | null; deck: Card[]; deckName: string; today: string; onStart: (mode: Mode, queue: Card[]) => void; onCards: () => void;
}) {
  if (!cards) return <div className="study-card study-status" role="status"><span className="study-spinner" aria-hidden="true" />Loading your cards…</div>;
  if (!deck.length) {
    return (
      <div className="study-card study-empty-deck">
        <h3><Icon name="book" size={16} />No cards in this deck yet</h3>
        <p>Write a card for each term, formula or date you need to know, or paste a whole list from your notes or a Quizlet export. Then practise here.</p>
        <button className="btn btn-primary" onClick={onCards}><Icon name="plus" size={15} />Add cards</button>
      </div>
    );
  }
  const stats = deckStats(deck, today);
  const due = dueCards(deck, today);
  // Due cards first, then the rest in a new order each time.
  const mixed = [...due, ...shuffle(deck.filter((c) => c.due > today))].slice(0, SESSION);
  const canChoose = deck.filter((c) => choicesFor(c, deck)).length > 0;
  const pairs = matchCards(deck);
  const best = bestTime(deckName);
  return (
    <>
      <div className="study-stats">
        <div><b className="mono">{stats.due}</b><span>due today</span></div>
        <div><b className="mono">{stats.fresh}</b><span>new</span></div>
        <div><b className="mono">{readiness(deck)}<small>%</small></b><span>learned</span></div>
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
        <button className="study-mode is-game" disabled={pairs.length < 3} onClick={() => onStart("match", pairs)}>
          <Icon name="timer" size={18} />
          <b>Match</b>
          <span>{pairs.length < 3 ? "Needs at least 3 cards with different answers." : best ? `Beat your best: ${formatSeconds(best)}` : "Pair terms with answers against the clock."}</span>
        </button>
      </div>
      <p className="study-fine">Every answer in the first three modes counts: cards you know come back less often, and ones you miss come back tomorrow. Keys: Space flips, 1 and 2 answer, Enter goes on.</p>
    </>
  );
}

function Practice({ mode, queue: start, mixed, pool, today, onReviewed, onAgain, onDone }: {
  mode: Mode; queue: Card[]; mixed: boolean; pool: Card[]; today: string;
  onReviewed: (card: Card, right: boolean) => void; onAgain: (queue: Card[]) => void; onDone: () => void;
}) {
  const [queue, setQueue] = useState(start);
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState(false);     // answer revealed (flip) or checked (choice/type)
  const [picked, setPicked] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [result, setResult] = useState<"right" | "wrong" | null>(null);
  const [score, setScore] = useState({ right: 0, seen: new Set<string>(), missed: [] as Card[] });
  const [combo, setCombo] = useState({ now: 0, best: 0 });
  const [error, setError] = useState("");
  const [firstTry, setFirstTry] = useState(false);
  const card = queue[index];
  // The cards as they were when the round started. Saving an answer updates
  // the live deck, which must not reshuffle the choices on screen.
  const [frozen] = useState(pool);
  const choices = useMemo(() => (mode === "choice" && card ? choicesFor(card, frozen.filter((c) => c.deck === card.deck)) : null), [mode, card, frozen]);

  async function record(outcome: "right" | "wrong") {
    if (result) return;
    setResult(outcome);
    setShown(true);
    const first = !score.seen.has(card.id);
    // The first try at each card is what counts for the score.
    setFirstTry(first);
    if (first) {
      setScore((s) => ({
        right: s.right + (outcome === "right" ? 1 : 0), seen: new Set(s.seen).add(card.id),
        missed: outcome === "wrong" ? [...s.missed, card] : s.missed,
      }));
    }
    setCombo((c) => outcome === "right" ? { now: c.now + 1, best: Math.max(c.best, c.now + 1) } : { ...c, now: 0 });
    // A missed card comes round again at the end of this session, once.
    if (outcome === "wrong" && queue.filter((c) => c.id === card.id).length === 1) setQueue((q) => [...q, card]);
    try {
      onReviewed(await api.reviewCard(card.id, outcome, today), outcome === "right");
    } catch {
      setError("Couldn’t save that answer. Your practice continues; check the server.");
    }
  }

  // The checker was too strict: count it right and don't bring the card back.
  function overrule() {
    setResult("right");
    if (firstTry) setScore((s) => ({ ...s, right: s.right + 1, missed: s.missed.filter((c) => c.id !== card.id) }));
    setCombo((c) => ({ now: 1, best: Math.max(c.best, 1) }));
    setQueue((q) => q.filter((c, i) => i <= index || c.id !== card.id));
    api.reviewCard(card.id, "right", today).then((c) => onReviewed(c, true)).catch(() => setError("Couldn’t save that answer."));
  }

  function next() {
    setIndex((i) => i + 1);
    setShown(false);
    setPicked(null);
    setTyped("");
    setResult(null);
    setFirstTry(false);
  }

  // Keyboard: Space flips, 1/2 answer a flipped card, 1-4 pick a choice, Enter goes on.
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e: KeyboardEvent) => {
    if (!card || (e.target as HTMLElement)?.tagName === "INPUT" && e.key !== "Enter") return;
    if (e.key === "Enter" && result) { e.preventDefault(); next(); return; }
    if (mode === "flip") {
      if ((e.key === " " || e.key === "Enter") && !shown) { e.preventDefault(); setShown(true); }
      else if (shown && !result && e.key === "1") void record("wrong");
      else if (shown && !result && e.key === "2") void record("right");
    }
    if (mode === "choice" && !shown && choices && /^[1-4]$/.test(e.key)) {
      const choice = choices[Number(e.key) - 1];
      if (choice) { setPicked(choice); void record(choice === card.back ? "right" : "wrong"); }
    }
  };
  useEffect(() => {
    const listen = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);

  if (!card) {
    const total = score.seen.size;
    const share = total ? Math.round((score.right / total) * 100) : 0;
    return (
      <div className="study-card study-done">
        <Ring value={score.right} max={total}><b className="mono">{share}%</b><small>right</small></Ring>
        <h2>{scoreLine(score.right, total)}</h2>
        <div className="study-done-stats">
          <span><b className="mono">{score.right}/{total}</b> first try</span>
          {combo.best > 2 && <span><b className="mono">{combo.best}</b> in a row, best</span>}
        </div>
        {score.missed.length > 0 && (
          <ul className="study-missed">
            {score.missed.map((c) => <li key={c.id}><b>{c.front}</b><span>{c.back}</span></li>)}
          </ul>
        )}
        <div className="study-actions">
          {score.missed.length > 0 && <button className="btn" onClick={() => onAgain(shuffle(score.missed))}>Practise the {score.missed.length} missed</button>}
          <button className="btn btn-primary" onClick={onDone}>Done</button>
        </div>
      </div>
    );
  }

  return (
    <div className="study-card study-quiz">
      <div className="study-quiz-head">
        <span>{mode === "flip" ? (mixed ? "Today's review" : "Flashcards") : mode === "choice" ? "Multiple choice" : "Type the answer"}</span>
        {combo.now >= 3 && <span className="study-combo"><Icon name="sparkle" size={13} />{combo.now} in a row</span>}
        <span className="mono">{index + 1} / {queue.length}</span>
      </div>
      <div className="study-progress"><span style={{ width: `${(index / queue.length) * 100}%` }} /></div>
      {mixed && <span className="study-deck-tag">{deckLabel(card.deck)}</span>}

      {mode === "flip" ? (
        <button className={cx("study-flip", shown && "is-flipped", result && `is-${result}`)} onClick={() => !shown && setShown(true)}
          aria-label={shown ? `Answer: ${card.back}` : `${card.front}. Show the answer`}>
          <span className="face front"><b>{card.front}</b><small>Think of the answer, then tap or press Space</small></span>
          <span className="face back"><small>{card.front}</small><b>{card.back}</b></span>
        </button>
      ) : <h2 className="study-question">{card.front}</h2>}

      {mode === "choice" && choices && (
        <div className="study-choices">
          {choices.map((choice, i) => (
            <button
              key={choice}
              disabled={shown}
              className={cx(shown && choice === card.back && "is-right", picked === choice && choice !== card.back && "is-wrong")}
              onClick={() => { setPicked(choice); void record(choice === card.back ? "right" : "wrong"); }}
            >
              <span className="study-letter">{i + 1}</span>{choice}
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
            <button className="btn btn-wrong" onClick={() => void record("wrong")}><kbd>1</kbd>Not yet</button>
            <button className="btn btn-primary" onClick={() => void record("right")}><kbd>2</kbd>Got it</button>
          </>
        )}
        {mode === "type" && shown && result === "wrong" && (
          <button className="btn" onClick={overrule}>I was right</button>
        )}
        {result && <button className="btn btn-primary" onClick={next}>{index + 1 === queue.length ? "See how you did" : "Next"}</button>}
      </div>
    </div>
  );
}

// ---------- Match ----------

const MATCH_KEY = "axiom:match:";
function bestTime(deck: string): number | null {
  try { const v = Number(localStorage.getItem(MATCH_KEY + deck)); return v > 0 ? v : null; } catch { return null; }
}
const formatSeconds = (tenths: number) => `${(tenths / 10).toFixed(1)}s`;

function Match({ deck, cards, pool, onAgain, onDone }: {
  deck: string; cards: Card[]; pool: Card[]; onAgain: (queue: Card[]) => void; onDone: () => void;
}) {
  const tiles = useMemo(() => shuffle(cards.flatMap((c) => [
    { key: c.id + "f", id: c.id, text: c.front, side: "front" }, { key: c.id + "b", id: c.id, text: c.back, side: "back" },
  ])), [cards]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [gone, setGone] = useState<Set<string>>(new Set());
  const [miss, setMiss] = useState<string[]>([]);
  const [tenths, setTenths] = useState(0);
  const [penalty, setPenalty] = useState(0);
  const [record, setRecord] = useState<{ best: number | null; isNew: boolean } | null>(null);
  const finished = gone.size === cards.length;

  useEffect(() => {
    if (finished) return;
    const timer = setInterval(() => setTenths((t) => t + 1), 100);
    return () => clearInterval(timer);
  }, [finished]);

  useEffect(() => {
    if (!finished || record) return;
    const total = tenths + penalty;
    const best = bestTime(deck);
    const isNew = best === null || total < best;
    if (isNew) try { localStorage.setItem(MATCH_KEY + deck, String(total)); } catch { /* private mode */ }
    setRecord({ best: isNew ? total : best, isNew });
  }, [finished, record, tenths, penalty, deck]);

  function tap(key: string) {
    const tile = tiles.find((t) => t.key === key)!;
    if (gone.has(tile.id) || miss.length) return;
    if (!chosen) { setChosen(key); return; }
    if (chosen === key) { setChosen(null); return; }
    const other = tiles.find((t) => t.key === chosen)!;
    if (other.id === tile.id) {
      setGone(new Set(gone).add(tile.id));
      setChosen(null);
    } else {
      setMiss([chosen, key]);
      setPenalty((p) => p + 10); // a wrong pair adds one second
      setTimeout(() => { setMiss([]); setChosen(null); }, 450);
    }
  }

  if (finished && record) {
    const total = tenths + penalty;
    return (
      <div className="study-card study-done">
        <div className="study-score mono">{formatSeconds(total)}</div>
        <h2>{record.isNew ? "New best time!" : `Your best is ${formatSeconds(record.best!)}`}</h2>
        <p>{penalty ? `Includes ${penalty / 10}s for wrong pairs. ` : "No wrong pairs. "}Match is for warming up: it doesn't change when your cards come back.</p>
        <div className="study-actions">
          <button className="btn" onClick={onDone}>Done</button>
          <button className="btn btn-primary" onClick={() => onAgain(matchCards(pool))}>Play again</button>
        </div>
      </div>
    );
  }

  return (
    <div className="study-card study-match">
      <div className="study-quiz-head">
        <span>Match · tap a term, then its answer</span>
        <span className="mono study-timer">{formatSeconds(tenths + penalty)}</span>
      </div>
      <div className="match-grid">
        {tiles.map((t) => (
          <button key={t.key} className={cx("match-tile", t.side === "front" && "is-term", chosen === t.key && "is-chosen",
            gone.has(t.id) && "is-gone", miss.includes(t.key) && "is-miss")} disabled={gone.has(t.id)} onClick={() => tap(t.key)}>
            {t.text}
          </button>
        ))}
      </div>
      <div className="study-actions"><button className="btn" onClick={onDone}>Stop</button></div>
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

function PlanTab({ cls, deck, items, today, cardCount, exams, onOpen, onFocus, onAddTasks }: {
  cls?: StudyClass; deck: string; items: Item[]; today: string; cardCount: number; exams: SchoolEvent | null;
  onOpen: (id: string) => void; onFocus: (id: string) => void; onAddTasks: (tasks: TaskInput[]) => Promise<void>;
}) {
  const [custom, setCustom] = useState({ name: "", date: "" });
  const [adding, setAdding] = useState<string | null>(null);
  const tests: { key: string; item?: Item; name: string; date: string; label?: string }[] =
    (cls?.upcoming ?? []).map((i) => ({ key: i.id, item: i, name: shortName(i.title, cls!.name), date: dueOf(i)! }));
  // Your own exam day isn't on the school calendar, so plan back from the first day of exams.
  if (cls && exams && exams.start > today) {
    tests.push({ key: "exams", name: `${deckLabel(deck)} exam`, date: exams.start, label: `Exams ${shortDate(exams.start)} – ${shortDate(exams.end)} · school calendar` });
  }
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
                <small>{t.label ?? `${t.item ? (t.item.category === "test" ? "Test" : "Assignment") : "Your date"} · ${dayName(t.date, today)}`}</small>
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
