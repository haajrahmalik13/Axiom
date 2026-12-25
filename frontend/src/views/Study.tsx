import { Sticker } from "../components/Sticker";
import { LOCAL } from "../lib/mode";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Item, TaskInput } from "../types";
import { api, type AIStatus } from "../api";
import { Question, ResourceLibrary } from "../components/ResourceLibrary";
import { warmupFor, type Resource } from "../lib/resources";
import { Recall } from "../components/Recall";
import { PracticeStart } from "../components/PracticeStart";
import { StudyClock, type StudyClockProps } from "../components/StudyClock";
import { practiceSets, suggestedSet } from "../lib/quickPractice";
import type { Quiz } from "../lib/studyAI";
import { ClaudeCards, ClaudeQuiz, ClaudeResources, ExplainCard, QuizRound, SolveProblem } from "../components/StudyAI";
import { LearnPath } from "../components/LearnPath";
import { TimeCheck } from "../components/TimeCheck";
import { learnSet } from "../lib/learn";
import { Icon } from "../components/Icon";
import { cx } from "../components/ui";
import { addDays, daysBetween, dayName, postedAgo, shortDate } from "../lib/time";
import { presentTitle } from "../lib/present";
import {
  DAILY_GOAL, PERSONAL, STUDY_TIPS, choicesFor, classPosts, deckNames, deckStats, dueCards, dueOf, matchCards, minutesFor,
  mixedReview, parseCards, readiness, sameAnswer, scoreLine, shuffle, streakOf, studyClasses, studyPlan,
  subjectOf, type Card, type StudyClass, type StudyDay,
} from "../lib/study";
import { offOn } from "../lib/schoolInfo";
import { eventKind, nextExams, type SchoolEvent } from "../lib/trudeau";
import "../styles/study.css";
import "../styles/studysession.css";
import "../styles/study-tabs.css";
import "../styles/studyDesk.css";

interface Props {
  initialCourse?: string;
  clock: StudyClockProps;
  items: Item[];
  today: string;
  onOpen: (id: string) => void;
  onFocus: (id: string) => void;
  onAddTasks: (tasks: TaskInput[]) => Promise<void>;
}

type Tab = "practise" | "cards" | "plan" | "posts" | "resources";
type Mode = "flip" | "choice" | "type" | "match" | "learn";
type Round = { mode: Mode; queue: Card[]; mixed?: boolean };
const SESSION = 20; // cards per practice round

const shortName = (title: string, course: string) => title.replace(`${course}: `, "");
/** "Mr. Campoli's Grade 10 Academic English ENG2D1-3 (period 2)" -> "Grade 10 Academic English". */
const deckLabel = (name: string) => name === PERSONAL ? name
  : name.replace(/^(?:Mr|Ms|Mrs|Mx|Dr)\.?\s+[\w-]+'s\s+/i, "").replace(/^P\d+\s*-\s*/i, "")
    .replace(/\s*\b[A-Z]{3}\d[A-Z][A-Z0-9]?(?:-\d+)?\b.*$/, "").trim() || name;

export function Study({ initialCourse, clock, items, today, onOpen, onFocus, onAddTasks }: Props) {
  const classes = useMemo(() => studyClasses(items, today), [items, today]);
  const [cards, setCards] = useState<Card[] | null>(null);
  const [activity, setActivity] = useState<"loading" | "ready" | "failed">("loading");
  const [calendarNote, setCalendarNote] = useState("");
  const [days, setDays] = useState<StudyDay[]>([]);
  const [events, setEvents] = useState<SchoolEvent[]>([]);
  const [loadError, setLoadError] = useState("");
  const [selected, setSelected] = useState<string | null>(initialCourse ?? null);
  const [recall, setRecall] = useState(false);
  const [roundId, setRoundId] = useState(0);
  const [tab, setTab] = useState<Tab>(initialCourse ? "plan" : "practise");
  const [resourceItem, setResourceItem] = useState<string>();
  const [round, setRound] = useState<Round | null>(null);
  const [quizzing, setQuizzing] = useState(false);
  const [solving, setSolving] = useState(false);
  const [quick, setQuick] = useState<{ quiz: Quiz; together: boolean; deck: string } | null>(null);
  const [setTitle, setSetTitle] = useState("");
  const [ai, setAI] = useState<AIStatus>();
  const live = !!(ai?.choices?.study && ai.configured && !ai.paused && !!ai.remaining);
  useEffect(() => {
    let active = true;
    if (LOCAL) return;
    const refresh = () => api.aiStatus().then(result => { if (active) setAI(result); }).catch(() => { if (active) setAI(undefined); });
    void refresh();
    window.addEventListener("axiom:ai-changed", refresh);
    return () => { active = false; window.removeEventListener("axiom:ai-changed", refresh); };
  }, [tab, quizzing, today]);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    setActivity("loading");
    setLoadError("");
    api.studyCards().then(result => { if (live) setCards(result); })
      .catch(() => { if (live) setLoadError("Check your connection or browser storage and reload."); });
    api.studyActivity(addDays(today, -400)).then(result => {
      if (live) { setDays(result); setActivity("ready"); }
    }).catch(() => { if (live) setActivity("failed"); });
    if (!LOCAL) {
      setCalendarNote("Checking school dates…");
      setEvents([]);
      api.schoolEvents(today, addDays(today, 150)).then(r => {
        if (!live) return;
        if (!r.stale) setEvents(r.events);
        setCalendarNote(r.stale || r.missing.length ? "Some school dates are outdated or unavailable. Check your exam dates." : "");
      }).catch(() => { if (live) setCalendarNote("Couldn’t load school dates. Enter your test date below."); });
    }
    return () => { live = false; };
  }, [today]);

  const decks = deckNames(classes, cards ?? []);
  const deck = selected && decks.includes(selected) ? selected : decks[0];
  const cls: StudyClass | undefined = classes.find((c) => c.name === deck);
  const upcoming = cls?.upcoming.find(item => item.id === resourceItem) ?? cls?.upcoming[0];
  const inDeck = (cards ?? []).filter((c) => c.deck === deck);
  const subject = cls?.subject ?? (deck === PERSONAL ? "other" : subjectOf(deck));
  const suggested = suggestedSet(subject, upcoming?.title ?? "", deck);
  const set = practiceSets.find(s => s.title === setTitle) ?? suggested;
  const practiceDeck = set && !set.subjects.includes(subject)
    ? classes.find(c => set.subjects.includes(c.subject))?.name ?? PERSONAL
    : deck;
  const warmup = useMemo(() => warmupFor(subject, deck, upcoming ? shortName(upcoming.title, deck) : "", today), [subject, deck, upcoming, today]);
  const saved = (r: Resource) => inDeck.some(c => c.front === r.question && c.back === r.answer);
  async function saveQuestion(r: Resource) {
    const made = await api.addCards(deck, today, [{ front: r.question, back: r.answer }]);
    setCards(current => [...(current ?? []), ...made]);
  }
  const tabs: [Tab, string][] = [
    ["practise", "Practise"], ["cards", "Cards"], ["plan", "Plan"],
    ...(cls ? [["posts", "Posts"] as [Tab, string]] : []), ["resources", "Resources"],
  ];

  function pick(name: string) {
    setRecall(false);
    setQuizzing(false);
    setSolving(false);
    setSetTitle("");
    setSelected(name);
    setResourceItem(undefined);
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
  function workspaceTop() {
    requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start" }));
  }
  function start(r: Round) {
    setRoundId(n => n + 1);
    setRound(r);
    requestAnimationFrame(() => top.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  const inSession = !!(quick || round || recall || ((quizzing || solving) && live));
  // School days off (PA days, breaks) from the school calendar, for the time check.
  const daysOff = useMemo(() => {
    const off = new Set<string>();
    // The board's own calendar, so breaks count even with no school feed.
    for (let i = 0; i < 14; i++) if (offOn(addDays(today, i))) off.add(addDays(today, i));
    for (const e of events) {
      if (eventKind(e) !== "noschool") continue;
      for (let d = e.start; d <= (e.end ?? e.start) && off.size < 400; d = addDays(d, 1)) off.add(d);
    }
    return off;
  }, [events, today]);
  function exitQuiz() {
    setQuick(null);
    setQuizzing(false);
    workspaceTop();
  }
  function addCards(made: Card[]) {
    setCards(list => [...(list ?? []), ...made]);
  }
  return (
    <div className="view study">
      <header className="view-head compact">
        <h1 className="display"><Sticker page="study" />{round?.mixed ? "Daily review" : solving && live ? "Study Hub" : inSession ? quick?.together ? "Play together" : deckLabel(quick?.deck ?? deck) : "Study Hub"}</h1>
        <div className="study-tools">
        {!inSession && live && <button className="btn" onClick={() => { setSolving(true); workspaceTop(); }}>
          <Icon name="camera" size={17} />Stuck on a problem
        </button>}
        {!inSession && (tab !== "practise" || !!inDeck.length) && <button className="btn" onClick={() => { setRecall(true); workspaceTop(); }}>
          <Icon name="pencil" size={17} />Practise from notes
        </button>}
        <StudyClock {...clock}/>
        </div>
      </header>

      {!inSession && tab === "plan" && <p role="status" className="study-fine">{LOCAL ? "School dates are off. Add your test dates manually." : calendarNote}</p>}
      {!inSession && !!cards?.length && tab === "practise" && activity !== "ready" &&
        <p role="status">{activity === "failed" ? "Study history unavailable. Your cards still work." : "Loading study history…"}</p>}
      {!inSession && !!cards?.length && tab === "practise" && activity === "ready" && <StudyToday cards={cards} days={days} events={events} classes={classes} today={today}
        onReview={() => start({ mode: "flip", queue: mixedReview(cards, today), mixed: true })}
        onPick={(name) => { pick(name); setTab("plan"); }} />}

      <div className={cx("study-layout", inSession && "in-session")} ref={top}>
        {!inSession && <nav className="study-classes" aria-label="Decks">
          {decks.map((name, index) => {
            const c = classes.find((x) => x.name === name);
            const own = (cards ?? []).filter((x) => x.deck === name);
            const due = own.filter((x) => x.due <= today).length;
            return (
              <button key={name} style={{ "--spine": ["#ffc771", "#76e9cd", "#ffa2bc", "#95cfff", "#c4adff"][index % 5] } as React.CSSProperties} aria-pressed={name === deck} onClick={() => pick(name)}>
                <b>{deckLabel(name)}</b>
                {(own.length > 0 || !!c?.upcoming.length) && <small>
                  {own.length > 0 && <span>{own.length} {own.length === 1 ? "card" : "cards"}</span>}
                  {due > 0 && <span className="chip tone-iris">{due} due</span>}
                  {!!c?.upcoming.length && <span className="chip tone-amber">{c.upcoming.length} coming up</span>}
                </small>}
                {own.length > 0 && <span className="study-meter" title={`${readiness(own)}% learned`}><span style={{ width: `${readiness(own)}%` }} /></span>}
              </button>
            );
          })}
          {!classes.length && (
            <p className="study-empty">{LOCAL ? "Add flashcards to start a deck for each class." : "Sync Classroom to add your classes."}</p>
          )}
        </nav>}

        <section className="study-main">
          {quick ? <QuizRound builtIn together={quick.together} quiz={quick.quiz} deck={quick.deck} today={today} onClose={exitQuiz} onAdded={addCards}/>
            : solving && live ? <SolveProblem classes={classes.map((c) => c.name)} course={cls?.name ?? null} today={today}
              deck={deck} remaining={ai!.remaining.solve ?? 0} onAdded={addCards} onClose={() => { setSolving(false); workspaceTop(); }} />
            : quizzing && live ? <ClaudeQuiz key={deck} course={deck} isClass={!!cls} items={items} today={today}
              deck={deck} remaining={ai!.remaining} onAdded={addCards} onClose={exitQuiz}/>
            : recall ? <Recall deck={deck} cards={inDeck} today={today}
            onSaved={made => setCards(list => [...(list ?? []), ...made])}
            onExit={() => { setRecall(false); setTab("practise"); }} /> : round ? (
            round.mode === "learn" ? (
              <LearnPath key={roundId} cards={round.queue} deck={inDeck} today={today} live={live}
                goal={upcoming ? shortName(presentTitle(upcoming).title, deck) : null}
                onReviewed={replace} onDone={() => setRound(null)} />
            ) : round.mode === "match" ? (
              <Match key={roundId} deck={deck} cards={round.queue} pool={inDeck}
                onAgain={(q) => start({ mode: "match", queue: q })} onDone={() => setRound(null)} />
            ) : (
              <Practice
                key={roundId}
                mode={round.mode}
                queue={round.queue}
                mixed={!!round.mixed}
                pool={cards ?? []}
                today={today}
                live={live}
                onReviewed={replace}
                onAgain={(queue) => start({ ...round, queue })}
                onDone={() => setRound(null)}
              />
            )
          ) : (
            <>
              <h2 className="study-class-name">{deckLabel(deck)}</h2>
              <select className="study-picker" aria-label="Study deck" value={deck} onChange={e => pick(e.target.value)}>
                {decks.map(name => <option key={name} value={name}>{deckLabel(name)}</option>)}
              </select>
              <div className="study-tabs" role="tablist" aria-label="Study tools">
                {tabs.map(([id, label], index) => (
                  <button key={id} role="tab" aria-selected={tab === id} tabIndex={tab === id ? 0 : -1}
                    onKeyDown={event => {
                      const target = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 };
                      if (!Object.hasOwn(target, event.key)) return;
                      event.preventDefault();
                      const i = target[event.key as keyof typeof target];
                      const button = event.currentTarget.parentElement!.querySelectorAll("button")[(i + tabs.length) % tabs.length];
                      button.click();
                      button.focus();
                    }}
                    onClick={() => { setQuizzing(false); setResourceItem(undefined); setTab(id); }}>
                    <Icon name={({ practise: "play", cards: "book", plan: "calendar", posts: "classroom", resources: "compass" } as const)[id]} size={16}/>{label}
                  </button>
                ))}
              </div>
              {loadError && <div className="study-card study-status is-error" role="alert"><span>Couldn’t load your cards: {loadError}</span></div>}
              {tab === "practise" && <>
                <PracticeStart set={set} onSelect={setSetTitle} onStart={(quiz, together) => {
                  setQuick({ quiz, together, deck: practiceDeck });
                  workspaceTop();
                }}/>
                {live && <button className="custom-quiz" onClick={() => { setQuizzing(true); workspaceTop(); }}>
                  <Icon name="pencil" size={22}/>
                  <span><b>Build a quiz</b><small>{upcoming ? shortName(upcoming.title, deck) : "Choose a topic"}</small></span>
                  <Icon name="arrow" size={17}/>
                </button>}
                {!loadError && <PractiseTab onRecall={() => { setRecall(true); workspaceTop(); }} cards={cards} deck={inDeck} deckName={deck} today={today} onStart={(mode, queue) => start({ mode, queue })} onCards={() => setTab("cards")} />}
                <TimeCheck onFocus={onFocus} items={items} today={today} daysOff={daysOff} onOpen={onOpen} />
                {warmup && cards && <section className="study-card warmup" aria-label="Daily warm-up">
                  <div className="warmup-heading"><span><Icon name="book" size={17}/>Quick check</span>
                    <button onClick={() => setTab("resources")}>Resources <Icon name="arrow" size={15}/></button>
                  </div>
                  <h3>{warmup.name}</h3>
                  <Question key={deck + warmup.url} resource={warmup} saved={saved(warmup)} onSave={saveQuestion}/>
                </section>}
                {ai?.configured && !ai.choices?.study && <p className="study-fine">Optional study tools are off. Review sharing in Account &amp; privacy.</p>}
                {ai?.paused && <p className="study-fine">Live AI is paused. Practice sets, notes and flashcards still work.</p>}
              </>}
              {tab === "cards" && cards && live && <ClaudeCards key={deck} course={deck} isClass={!!cls} items={items} today={today} deck={deck}
                onAdded={(made) => setCards((list) => [...(list ?? []), ...made])} />}
              {tab === "cards" && cards && (
                <CardsTab key={deck}
                  deck={deck}
                  list={inDeck}
                  today={today}
                  onAdded={(made) => setCards((list) => [...(list ?? []), ...made])}
                  onChanged={(card) => setCards((list) => list?.map((c) => (c.id === card.id ? card : c)) ?? null)}
                  onDeleted={(id) => setCards((list) => list?.filter((c) => c.id !== id) ?? null)}
                  onPractise={(queue) => start({ mode: "flip", queue })}
                />
              )}
              {tab === "plan" && <PlanTab key={deck} onResources={id => { setResourceItem(id); setTab("resources"); workspaceTop(); }} cls={cls} deck={deck} items={items} today={today} cardCount={inDeck.length} ready={inDeck.length ? readiness(inDeck) : null} exams={nextExams(events, today)} onOpen={onOpen} onFocus={onFocus} onAddTasks={onAddTasks} />}
              {tab === "posts" && cls && <PostsTab key={cls.name} course={cls.name} items={items} today={today} onOpen={onOpen} />}
              {tab === "resources" && <>
                {live && <ClaudeResources key={`${deck}:${resourceItem ?? ""}`} course={deck} isClass={!!cls} items={items} today={today} prefer={resourceItem} />}
                <ResourceLibrary key={deck} subject={subject} course={deck}
                  upcoming={upcoming ? shortName(upcoming.title, deck) : ""}
                  saved={saved} onSave={cards ? saveQuestion : undefined} />
                <details className="tip-notes">
                  <summary>Study tips</summary>
                  <ul>
                    {STUDY_TIPS.map((t, i) => <li key={t.name} style={{ rotate: `${[-1.2, 0.8, -0.4, 1.1, -0.9, 0.5][i % 6]}deg` }}><b>{t.name}</b><span>{t.how}</span></li>)}
                  </ul>
                </details>
              </>}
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
  const nextTest = classes.flatMap((c) => c.upcoming.map((i) => ({ c, i, date: dueOf(i)! }))).filter((t) => t.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))[0];

  const round = Math.min(due, 30);
  const next = nextTest && (!exams || nextTest.date <= exams.start) ? nextTest : null;
  return (
    <section className="review-strip" aria-label="Today">
      <div className="review-goal">
        <Ring value={done} max={DAILY_GOAL}>
          <b>{done}</b><small>of {DAILY_GOAL}</small>
        </Ring>
        <div>
          {due ? <>
            <small>Daily review · {minutesFor(round)} min</small>
            <button className="btn btn-primary" onClick={onReview}><Icon name="play" size={15} />Review {round} {round === 1 ? "card" : "cards"}</button>
          </> : <b>All caught up{nextDueText(cards, today)}</b>}
        </div>
      </div>
      <div className="review-week">
        <b><Icon name="flame" size={18}/>{streak.current ? streak.current + "-day streak" : "This week"}</b>
        <div className="st-week">
          {week.map(d => <span key={d} className={cx(studied.has(d) && "on", d === today && "today")}
            title={shortDate(d)} role="img" aria-label={shortDate(d) + (studied.has(d) ? ", studied" : "")}>
            {studied.has(d) ? <Icon name="check" size={14}/> : new Date(d + "T12:00:00").toLocaleDateString("en-CA", { weekday: "narrow" })}
          </span>)}
        </div>
      </div>
      {next ? <button className="review-date" onClick={() => onPick(next.c.name)}>
        <small>{dayName(next.date, today)} · Plan <Icon name="arrow" size={14}/></small>
        <b>{shortName(presentTitle(next.i).title, next.c.name)}</b>
      </button> : exams && <div className="review-date">
        <small>School exams</small>
        <b>{shortDate(exams.start)} – {shortDate(exams.end)}</b>
      </div>}
    </section>
  );
}

function nextDueText(cards: Card[], today: string): string {
  const next = cards.map((c) => c.due).filter((d) => d > today).sort()[0];
  return next ? `. Next review: ${dayName(next, today)}` : "";
}

// ---------- Practise ----------

function PractiseTab({ onRecall, cards, deck, deckName, today, onStart, onCards }: {
  onRecall: () => void; cards: Card[] | null; deck: Card[]; deckName: string; today: string; onStart: (mode: Mode, queue: Card[]) => void; onCards: () => void;
}) {
  if (!cards) return <div className="study-card study-status" role="status"><span className="study-spinner" aria-hidden="true" />Loading your cards…</div>;
  if (!deck.length) {
    return (
      <div className="study-card notes-option">
        <button className="notes-start" onClick={onRecall}>
          <Icon name="pencil" size={22}/>
          <span><b>Fill in the blanks</b><small>Use your own notes.</small></span>
          <Icon name="arrow" size={17}/>
        </button>
        <button className="text-btn" onClick={onCards}><Icon name="plus" size={16}/>Make flashcards</button>
      </div>
    );
  }
  const stats = deckStats(deck, today);
  const due = dueCards(deck, today);
  // Due cards first, then the rest in a new order each time.
  const mixed = [...due, ...shuffle(deck.filter((c) => c.due > today))].slice(0, SESSION);
  const choiceQueue = mixed.filter(c => choicesFor(c, deck));
  const pairs = matchCards(deck);
  const best = bestTime(deckName);
  return (
    <>
      <div className="study-stats">
        <div><b className="mono">{stats.due}</b><span>due today</span></div>
        <div><b className="mono">{stats.fresh}</b><span>new</span></div>
        <div><b className="mono">{readiness(deck)}<small>%</small></b><span>learned</span></div>
      </div>
      <button className="custom-quiz study-learn" onClick={() => onStart("learn", learnSet(deck, today))}>
        <Icon name="award" size={22} />
        <span><b>Learn this deck</b><small>{Math.min(10, learnSet(deck, today).length)} cards, from picking the answer to knowing it cold. Ends when you’ve got every one.</small></span>
        <Icon name="arrow" size={17} />
      </button>
      <div className="study-modes">
        <button className="study-mode" onClick={() => onStart("flip", due.length ? due.slice(0, SESSION) : mixed)}>
          <Icon name="undo" size={18} />
          <b>{due.length ? `Review ${Math.min(due.length, SESSION)} due` : "Flashcards"}</b>
          <span>{due.length ? "Recall each answer, then flip to check." : "Nothing due. Practise ahead anyway."}</span>
        </button>
        <button className="study-mode" disabled={!choiceQueue.length} onClick={() => onStart("choice", choiceQueue)}>
          <Icon name="check" size={18} />
          <b>Multiple choice</b>
          <span>{choiceQueue.length ? "Pick the right answer from four." : "Needs at least 4 cards with different answers."}</span>
        </button>
        <button className="study-mode" onClick={() => onStart("type", mixed)}>
          <Icon name="pencil" size={18} />
          <b>Type the answer</b>
          <span>Write from memory and check your answer.</span>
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

function Practice({ mode, queue: start, mixed, pool, today, live, onReviewed, onAgain, onDone }: {
  mode: Mode; queue: Card[]; mixed: boolean; pool: Card[]; today: string; live: boolean;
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
          {result === "wrong" && live && <ExplainCard key={card.id + index} card={card} given={picked ?? (typed.trim() || null)} />}
        </div>
      )}
      {mode === "flip" && result === "wrong" && live && <ExplainCard key={card.id + index} card={card} given={null} />}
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

/** Where each card is on its way to memory, from its Leitner box. */
const STAGES = [
  { name: "New", tone: "muted", has: (box: number) => box === 0 },
  { name: "Learning", tone: "iris", has: (box: number) => box === 1 || box === 2 },
  { name: "Almost", tone: "amber", has: (box: number) => box === 3 },
  { name: "Mastered", tone: "jade", has: (box: number) => box >= 4 },
] as const;
type CardFilter = "all" | "due" | "new" | "mastered";

function CardsTab({ deck, list, today, onAdded, onChanged, onDeleted, onPractise }: {
  deck: string; list: Card[]; today: string;
  onAdded: (cards: Card[]) => void; onChanged: (card: Card) => void; onDeleted: (id: string) => void;
  onPractise: (queue: Card[]) => void;
}) {
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [paste, setPaste] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<CardFilter>("all");
  const [flipped, setFlipped] = useState<Set<string>>(new Set());
  const parsed = useMemo(() => parseCards(paste), [paste]);

  const due = dueCards(list, today);
  const counts = STAGES.map((stage) => list.filter((c) => stage.has(c.box)).length);
  const [previewBack, setPreviewBack] = useState<string | null>(null);
  const sample = list.length ? list[list.length - 1] : null;
  const preview = sample?.id ?? "example";
  const showBack = previewBack === preview;
  const needle = query.trim().toLowerCase();
  const shown = list.filter((c) =>
    (filter === "all" || (filter === "due" && c.due <= today) || (filter === "new" && c.box === 0) || (filter === "mastered" && c.box >= 4))
    && (!needle || c.front.toLowerCase().includes(needle) || c.back.toLowerCase().includes(needle)))
    .slice().reverse();
  const filters: [CardFilter, string, number][] = [
    ["all", "All", list.length], ["due", "Due", due.length], ["new", "New", counts[0]], ["mastered", "Mastered", counts[3]],
  ];
  function flip(id: string) {
    setFlipped((set) => { const next = new Set(set); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  }

  async function add(newCards: { front: string; back: string }[], done: () => void) {
    setBusy(true);
    setMessage("");
    try {
      onAdded(await api.addCards(deck, today, newCards));
      done();
      setMessage(newCards.length === 1 ? "Card added. It’s on the top of the pile." : `${newCards.length} cards added.`);
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <section className="deck-shelf" aria-label="This deck">
        <button type="button" className="shelf-stack" aria-pressed={showBack}
          onClick={() => setPreviewBack(showBack ? null : preview)}>
          <span className="ic ic-3" /><span className="ic ic-2" />
          <span className="ic ic-1">
            <small>{sample ? "Newest" : "Example"} · Tap to flip</small>
            <b>{showBack ? sample?.back ?? "A comparison using like or as." : sample?.front ?? "What’s a simile?"}</b>
          </span>
        </button>
        <div className="shelf-info">
          <h3>{list.length ? `${list.length} ${list.length === 1 ? "card" : "cards"} in this deck` : "Make your first card"}</h3>
          {list.length > 0 ? <>
            <div className="shelf-bar" role="img" aria-label={STAGES.map((s, i) => `${counts[i]} ${s.name.toLowerCase()}`).join(", ")}>
              {STAGES.map((s, i) => counts[i] > 0 && <span key={s.name} className={`tone-${s.tone}`} style={{ flexGrow: counts[i] }} />)}
            </div>
            <ul className="shelf-legend">
              {STAGES.map((s, i) => <li key={s.name} className={`tone-${s.tone}`}><i />{s.name}<b>{counts[i]}</b></li>)}
            </ul>
            <div className="shelf-go">
              {due.length > 0
                ? <button className="btn btn-primary" onClick={() => onPractise(due.slice(0, SESSION))}><Icon name="play" size={15} />Practise {Math.min(due.length, SESSION)} due</button>
                : <p className="study-fine">Nothing due today{nextDueText(list, today)}.</p>}
            </div>
          </> : <p className="study-fine">Question on the front. Answer on the back.</p>}
        </div>
      </section>

      <form className="study-card study-add index-card" onSubmit={(e) => { e.preventDefault(); void add([{ front, back }], () => { setFront(""); setBack(""); }); }}>
        <h3><Icon name="plus" size={16} />New card</h3>
        <label className="ic-line"><span>Front</span>
          <input value={front} onChange={(e) => setFront(e.target.value)} maxLength={1000} placeholder="A term, question or date" disabled={busy} />
        </label>
        <label className="ic-line"><span>Back</span>
          <textarea value={back} onChange={(e) => setBack(e.target.value)} maxLength={2000} rows={2} placeholder="The answer, in your own words" disabled={busy} />
        </label>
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
            <button type="button" className="btn btn-primary" disabled={busy || !parsed.cards.length || parsed.cards.length > 300}
              onClick={() => void add(parsed.cards.slice(0, 300), () => setPaste(""))}>
              {parsed.cards.length > 300 ? "Split into batches of 300" : `Add ${parsed.cards.length || ""} cards`}
            </button>
          </div>
        </details>
        {message && <p className="study-fine" role="status">{message}</p>}
      </form>

      {list.length > 0 && <>
        <div className="card-tools">
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search your cards" aria-label="Search your cards" />
          <div className="rl-filters" role="group" aria-label="Show cards">
            {filters.map(([id, label, n]) => (
              <button key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}<small>{n}</small></button>
            ))}
          </div>
        </div>
        <p className="study-fine card-hint">Tap a card to flip it.</p>
        {shown.length ? (
          <ul className="card-grid">
            {shown.map((card) => editing === card.id ? (
              <CardEditor key={card.id} card={card} onSaved={(c) => { onChanged(c); setEditing(null); }} onCancel={() => setEditing(null)} />
            ) : (
              <li key={card.id} className={cx("mini-card", flipped.has(card.id) && "is-flipped", card.due <= today && "is-due")}>
                <button className="mini-flip" onClick={() => flip(card.id)} aria-pressed={flipped.has(card.id)}
                  aria-label={`${card.front}. ${flipped.has(card.id) ? card.back : "Flip to see the answer"}`}>
                  <span className="mini-face mini-front" aria-hidden="true"><b>{card.front}</b></span>
                  <span className="mini-face mini-back" aria-hidden="true"><span>{card.back}</span></span>
                </button>
                <div className="mini-foot">
                  <span className="study-boxes" title={card.box ? `Box ${card.box} of 5 · next ${dayName(card.due, today)}` : "New"}>
                    {[1, 2, 3, 4, 5].map((n) => <i key={n} className={cx(n <= card.box && "is-on")} />)}
                  </span>
                  <small>{card.box === 0 ? "New" : card.due <= today ? "Due" : dayName(card.due, today)}</small>
                  <button className="icon-btn" title="Edit" aria-label={`Edit ${card.front}`} onClick={() => setEditing(card.id)}><Icon name="pencil" size={15} /></button>
                  <button className="icon-btn" title="Delete" aria-label={`Delete ${card.front}`} onClick={() => {
                    if (!window.confirm(`Delete the card "${card.front}"?`)) return;
                    api.deleteCard(card.id).then(() => onDeleted(card.id)).catch(() => setMessage("Couldn’t delete that card."));
                  }}><Icon name="trash" size={15} /></button>
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="study-fine">No cards match. Try another search.</p>}
      </>}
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

function PlanTab({ onResources, cls, deck, items, today, cardCount, ready, exams, onOpen, onFocus, onAddTasks }: {
  onResources: (id: string) => void;
  cls?: StudyClass; deck: string; items: Item[]; today: string; cardCount: number; ready: number | null; exams: SchoolEvent | null;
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
  tests.sort((a, b) => a.date.localeCompare(b.date));

  const titleFor = (name: string) => `Study: ${name}`;
  const already = (name: string, day: string) =>
    items.some((i) => i.source === "me" && i.title === titleFor(name) && (i.deadline === day || i.event_date === day || i.due_date === day));

  async function add(name: string, date: string, days: string[]) {
    setAdding(name);
    const note = `Spaced study for ${name} on ${shortDate(date)}.${cardCount ? ` Practise your ${deck} cards in Study Hub.` : ""}`;
    await onAddTasks(days.filter((d) => !already(name, d)).map((d) => ({ title: titleFor(name), date: d, kind: "task", note })));
    setAdding(null);
  }
  const weekday = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("en-US", { weekday: "short" });

  return (
    <>
      {tests.length ? tests.map((t) => {
        const days = studyPlan(t.date, today);
        const missing = days.filter((d) => !already(t.name, d));
        const left = daysBetween(today, t.date);
        const tone = left <= 2 ? "tone-rose" : left <= 7 ? "tone-amber" : "tone-iris";
        return (
          <article key={t.key} className={cx("ticket", tone)}>
            <div className="ticket-stub">
              {left <= 0 ? <b className="is-word">Today</b> : <><b>{left}</b><small>{left === 1 ? "day left" : "days left"}</small></>}
              <span>{weekday(t.date)} {shortDate(t.date)}</span>
            </div>
            <div className="ticket-body">
              <div className="study-plan-head">
                <div>
                  <span className="st-label">{t.item ? (t.item.category === "test" ? "Test" : "Assignment") : t.key === "exams" ? "Exam" : "Your date"}</span>
                  <b>{t.name}</b>
                  {t.label && <small>{t.label}</small>}
                </div>
                {t.item && <button className="text-btn" onClick={() => onOpen(t.item!.id)}>Open post <Icon name="arrow" size={13} /></button>}
              </div>
              <ol className="session-dates" aria-label="Suggested study days">
                {days.map(d => (
                  <li key={d} className={already(t.name, d) ? "scheduled" : undefined}>
                    <small>{d === today ? "Today" : weekday(d)}</small>
                    <b>{shortDate(d)}</b>
                    {already(t.name, d) && <span aria-label="Scheduled" role="img"><Icon name="check" size={14}/></span>}
                  </li>
                ))}
              </ol>
              <p className="study-fine">About half an hour each day is plenty.</p>
              {ready !== null && <p className="study-fine">{ready}% of this deck learned</p>}
              <div className="study-actions">
                {t.item && <button className="btn" onClick={() => onResources(t.item!.id)}><Icon name="book" size={15} />Find resources</button>}
                {t.item && <button className="btn" onClick={() => onFocus(t.item!.id)}><Icon name="timer" size={15} />Focus</button>}
                <button className="btn btn-primary" disabled={!missing.length || adding === t.name} onClick={() => void add(t.name, t.date, days)}>
                  {missing.length ? `Add ${missing.length} ${missing.length === 1 ? "session" : "sessions"}` : <><Icon name="check" size={15} />On your schedule</>}
                </button>
              </div>
            </div>
          </article>
        );
      }) : (
        <div className="study-card plan-empty">
          <div className="cal-page" aria-hidden="true">
            <span>{new Date(today + "T12:00:00").toLocaleDateString("en-US", { month: "short" })}</span>
            <b>{Number(today.slice(8))}</b>
          </div>
          <div>
            <h3>No tests on the radar</h3>
            <p className="study-fine">
              Add a test date to see when to study.
            </p>
          </div>
        </div>
      )}
      <form className="study-card study-custom" onSubmit={(e) => e.preventDefault()}>
        <h3><Icon name="calendar" size={16} />Plan for another test</h3>
        <div className="study-topic-row">
          <input value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} maxLength={120} placeholder="e.g. Unit 3 test" aria-label="Test name" />
          <input type="date" value={custom.date} min={today} onChange={(e) => setCustom({ ...custom, date: e.target.value })} aria-label="Test date" />
        </div>
        {custom.name.trim() && custom.date >= today && <p className="study-fine">Your plan is in the list above.</p>}
      </form>
    </>
  );
}

// ---------- Class posts ----------

type PostKind = "all" | "test" | "assignment" | "post";
const postKind = (p: Item): Exclude<PostKind, "all"> => p.category === "test" ? "test" : p.category === "assignment" ? "assignment" : "post";
const POST_LABEL = { test: "Test", assignment: "Assignment", post: "Post" } as const;
const POST_TONE = { test: "tone-rose", assignment: "tone-amber", post: "tone-iris" } as const;

function PostsTab({ course, items, today, onOpen }: { course: string; items: Item[]; today: string; onOpen: (id: string) => void }) {
  const [kind, setKind] = useState<PostKind>("all");
  const posts = classPosts(items, course);
  if (!posts.length) {
    return <div className="study-card plan-empty">
      <div className="cal-page is-quiet" aria-hidden="true"><Icon name="classroom" size={26} /></div>
      <div><h3>All quiet in this class</h3><p className="study-fine">New assignments, tests and announcements from Classroom show up here after you sync.</p></div>
    </div>;
  }
  const soon = posts
    .filter((p) => { const d = dueOf(p); return !!d && d >= today && daysBetween(today, d) <= 7; })
    .sort((a, b) => dueOf(a)!.localeCompare(dueOf(b)!)).slice(0, 4);
  const count = (k: PostKind) => k === "all" ? posts.length : posts.filter((p) => postKind(p) === k).length;
  const shown = posts.filter((p) => kind === "all" || postKind(p) === kind);
  const recent = shown.filter((p) => daysBetween(p.date_posted.slice(0, 10), today) < 7);
  const older = shown.filter((p) => daysBetween(p.date_posted.slice(0, 10), today) >= 7);
  const row = (p: Item) => {
    const due = dueOf(p);
    const fresh = daysBetween(p.date_posted.slice(0, 10), today) <= 1;
    return (
      <li key={p.id} className={POST_TONE[postKind(p)]}>
        <i className="post-dot" aria-hidden="true" />
        <button onClick={() => onOpen(p.id)}>
          <b>{presentTitle(p).title}{fresh && <span className="post-new">New</span>}</b>
          <small>
            {POST_LABEL[postKind(p)]} · {postedAgo(p.date_posted, today)}
            {due && due >= today ? ` · due ${dayName(due, today)}` : ""}
          </small>
        </button>
        {p.url && <a className="icon-btn" href={p.url} target="_blank" rel="noreferrer" title="Open in Classroom"><Icon name="external" size={15} /></a>}
      </li>
    );
  };
  return (
    <>
      {kind === "all" && posts.length > 4 && soon.length > 0 && <section className="due-strip" aria-label="Due in the next week">
        <span className="st-label">Due this week</span>
        <div>
          {soon.map((p, i) => {
            const left = daysBetween(today, dueOf(p)!);
            return (
              <button key={p.id} className={cx("due-note", POST_TONE[postKind(p)])} style={{ rotate: `${[-1.5, 1, -0.5, 1.5][i]}deg` }} onClick={() => onOpen(p.id)}>
                <span className="due-when">{left === 0 ? "Today" : left === 1 ? "Tomorrow" : `In ${left} days`}</span>
                <b>{presentTitle(p).title}</b>
                <small>{POST_LABEL[postKind(p)]} · {dayName(dueOf(p)!, today)}</small>
              </button>
            );
          })}
        </div>
      </section>}
      {(kind !== "all" || new Set(posts.map(postKind)).size > 1) && <div className="rl-filters post-filters" role="group" aria-label="Show posts">
        {(["all", "test", "assignment", "post"] as PostKind[]).map((k) => count(k) > 0 || k === "all" ? (
          <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>
            {k === "all" ? "Everything" : `${POST_LABEL[k]}s`}<small>{count(k)}</small>
          </button>
        ) : null)}
      </div>}
      <div className="study-card post-feed">
        {recent.length > 0 && <><h4>This week</h4><ul className="study-posts">{recent.map(row)}</ul></>}
        {older.length > 0 && <><h4>Earlier</h4><ul className="study-posts">{older.map(row)}</ul></>}
      </div>
    </>
  );
}
