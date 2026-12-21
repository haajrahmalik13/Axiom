import { useEffect, useRef, useState } from "react";
import { LOCAL } from "../lib/mode";
import type { Item } from "../types";
import { api, type AIStatus } from "../api";
import { nextExamples, remix } from "../lib/quickPractice";
import { WorkPad } from "./WorkPad";
import { answer, emptyTurn, hint, results, type Turn } from "../lib/studyRound";
import { Icon } from "./Icon";
import { cx } from "./ui";
import { presentTitle } from "../lib/present";
import { shortDate } from "../lib/time";
import { dueOf, type Card } from "../lib/study";
import { toAttachment } from "../lib/attach";
import {
  cardFromQuestion, sameWorkedAnswer, workBody, workChoices,
  type Attachment, type DraftCard, type Explanation, type Found, type Quiz, type QuizQuestion, type Solution, type Work,
} from "../lib/studyAI";
import "../styles/studyai.css";

type Status<T> = { state: "idle" } | { state: "busy" } | { state: "off" } | { state: "error"; message: string } | { state: "done"; value: T };

/** Run one Claude request, with the "Claude isn't set up" answer kept apart from errors. */
function useClaude<T>() {
  const [status, setStatus] = useState<Status<T>>({ state: "idle" });
  async function run(call: () => Promise<{ status: "ok" } & T | { status: "ai_off" }>) {
    setStatus({ state: "busy" });
    try {
      const result = await call();
      if (result.status === "ai_off") setStatus({ state: "off" });
      else setStatus({ state: "done", value: result as T });
    } catch (e) {
      setStatus({ state: "error", message: (e as Error).message });
    }
  }
  return { status, run, reset: () => setStatus({ state: "idle" }) };
}

function ClaudeBadge({ children }: { children: React.ReactNode }) {
  return <span className="ai-badge"><Icon name="sparkle" size={14} />{children}</span>;
}

function Waiting({ children }: { children: React.ReactNode }) {
  return <div className="ai-wait" role="status"><span className="study-spinner" aria-hidden="true" />{children}</div>;
}

function Problem({ status, onRetry }: { status: Status<unknown>; onRetry: () => void }) {
  if (status.state === "off") {
    return <p className="ai-problem" role="alert">{LOCAL ? "Claude help comes with the school version of PETHS Bulletin." : <>Claude isn’t connected. Check Claude AI in Account &amp; privacy.</>} You can still practise with your notes and saved cards.</p>;
  }
  if (status.state === "error") {
    return <p className="ai-problem" role="alert">{status.message} <button className="text-btn" onClick={onRetry}>Try again</button></p>;
  }
  return null;
}

/** Explicitly choose a single source. Switching sources excludes the old input. */
function WorkPicker({ posts, course, value, onChange, label, allowNotes = false, busy }: {
  posts: Item[]; course: string; value: Work | null; onChange: (work: Work | null) => void;
  label: string; allowNotes?: boolean; busy: boolean;
}) {
  const [source, setSource] = useState(value && "itemId" in value ? "Class post" : value && "notes" in value ? "My notes" : "Topic");
  const [notes, setNotes] = useState(value && "notes" in value ? value.notes : "");
  const [topic, setTopic] = useState(value && "topic" in value ? value.topic : "");
  const [postId, setPostId] = useState(value && "itemId" in value ? value.itemId : posts[0]?.id);
  const name = (item: Item) => presentTitle(item).title.replace(`${course}: `, "");
  const sources = [...(posts.length ? ["Class post"] : []), "Topic", ...(allowNotes ? ["My notes"] : [])];
  function choose(kind: string, text: string) {
    setSource(kind);
    if (kind === "My notes") {
      setNotes(text);
      onChange(text.trim().length >= 20 ? { notes: text } : null);
    } else if (kind === "Topic") {
      setTopic(text);
      onChange(text.trim().length >= 2 ? { topic: text } : null);
    } else {
      setPostId(text);
      const post = posts.find(p => p.id === text);
      onChange(post ? { itemId: post.id, label: name(post) } : null);
    }
  }
  return (
    <fieldset className="ai-picker" disabled={busy}>
      <legend>{label}</legend>
      {sources.length > 1 && <div className="ai-count">
        {sources.map(kind => <button key={kind} aria-pressed={kind === source}
          onClick={() => choose(kind, kind === "Class post" ? postId ?? "" : kind === "Topic" ? topic : notes)}>{kind}</button>)}
      </div>}
      {source === "Class post" ? (
        <select aria-label="Class post" value={postId} onChange={e => choose(source, e.target.value)}>
          {posts.map(p => {
            const due = dueOf(p);
            return <option key={p.id} value={p.id}>{name(p)}{due ? ` · ${shortDate(due)}` : ""}</option>;
          })}
        </select>
      ) : source === "My notes" ? <>
        <textarea value={notes} autoComplete="off" maxLength={5000} rows={5}
          aria-label="Study notes" placeholder="Paste a paragraph from your notes here. Leave out names and personal details."
          onChange={e => choose(source, e.target.value)}/>
        <small>{notes.trim().length < 20 ? "Add at least 20 characters." : "Only this excerpt and your class name, if selected, go to Claude."} {notes.length.toLocaleString()} / 5,000</small>
      </> : <input type="text" value={topic} maxLength={200} placeholder="e.g. series and parallel circuits"
        aria-label="Topic" onChange={e => choose(source, e.target.value)} />}
    </fieldset>
  );
}

function firstWork(posts: Item[], course: string, prefer?: string): Work | null {
  const item = posts.find((p) => p.id === prefer) ?? posts[0];
  return item ? { itemId: item.id, label: presentTitle(item).title.replace(`${course}: `, "") } : null;
}

// ---------- Quiz ----------

/** A practice quiz Claude writes from a class post, one question at a time. */
export function ClaudeQuiz({ course, isClass, items, today, deck, onAdded, onClose, remaining }: {
  remaining: AIStatus["remaining"];
  course: string; isClass: boolean; items: Item[]; today: string; deck: string;
  onAdded: (cards: Card[]) => void; onClose: () => void;
}) {
  const posts = isClass ? workChoices(items, course, today) : [];
  const [work, setWork] = useState<Work | null>(() => firstWork(posts, course));
  const [count, setCount] = useState(5);
  const [challenge, setChallenge] = useState(false);
  const available = remaining[challenge ? "challenge" : "quiz"];
  const { status, run } = useClaude<{ quiz: Quiz }>();
  const make = () => work && run(() => api.studyQuiz({ ...workBody(work, isClass ? course : null), count, challenge }));

  if (status.state === "done") {
    return <QuizRound quiz={status.value.quiz} deck={deck} today={today} onAdded={onAdded} onClose={onClose} />;
  }
  return (
    <section className="study-card ai-panel">
      <div className="ai-head">
        <ClaudeBadge>Quiz me with Claude</ClaudeBadge>
        <button className="icon-btn" onClick={onClose} aria-label="Close" title="Close"><Icon name="x" size={16} /></button>
      </div>
      <h2>Build a practice quiz</h2>
      <p className="ai-lead">When you make a quiz, Claude receives the selected material and class name, if any. Hints and retries are included.</p>
      <WorkPicker busy={status.state === "busy"} posts={posts} course={course} value={work} onChange={setWork} allowNotes label="Quiz me on" />
      <label className="quiz-challenge">
        <input type="checkbox" checked={challenge} disabled={status.state === "busy"}
          onChange={e => setChallenge(e.target.checked)} />
        <span>Challenge mode<small>Multi-step questions with Opus · higher cost</small></span>
      </label>
      <div className="ai-row">
        <div className="ai-count" role="group" aria-label="Number of questions">
          {[5, 8, 10].map((n) => <button key={n} disabled={status.state === "busy"} aria-pressed={count === n} onClick={() => setCount(n)}>{n}</button>)}
          <span>questions</span>
        </div>
        <button className="btn btn-primary" disabled={!work || !available || status.state === "busy"} onClick={() => void make()}>
          <Icon name="sparkle" size={16} />Make my quiz
        </button>
      </div>
      <small className="ai-allowance">{challenge ? "Opus" : "Sonnet"} · {available} left today on this server · Uses AI credits</small>
      {status.state === "busy" && <Waiting>Claude is writing your quiz. This takes about 20 seconds.</Waiting>}
      <Problem status={status} onRetry={() => void make()} />
      <p className="study-fine">Made by AI: check anything surprising against your notes or textbook.</p>
    </section>
  );
}

export function QuizRound({ quiz: original, deck, today, onAdded, onClose, builtIn = false, together = false }: {
  together?: boolean; builtIn?: boolean; quiz: Quiz; deck: string; today: string; onAdded: (cards: Card[]) => void;
  onClose: () => void;
}) {
  const [quiz, setQuiz] = useState(original);
  const [round, setRound] = useState(1);
  const players = together ? 2 : 1;
  const [index, setIndex] = useState(0);
  const [turns, setTurns] = useState(() => quiz.questions.map(emptyTurn));
  const [saved, setSaved] = useState<"no" | "busy" | "yes" | "failed">("no");

  const freshExamples = builtIn && round === 1;
  const [savedPrompts, setSavedPrompts] = useState<string[]>([]);
  function retry(questions: QuizQuestion[]) {
    setSaved("no");
    setQuiz({ ...original, questions: remix(freshExamples ? nextExamples(questions) : questions) });
    setTurns(questions.map(emptyTurn));
    setIndex(0);
    setRound(n => n + 1);
  }
  const total = quiz.questions.length;
  const done = index >= total;
  const q = quiz.questions[Math.min(index, total - 1)];
  const turn = turns[index];
  const revealed = turn?.picks.length === players;
  const player = turn?.picks.length ?? 0;
  function updateTurn(change: (turn: Turn) => Turn) {
    setTurns(old => old.map((t, i) => i === index ? change(t) : t));
  }
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    panel.current?.scrollIntoView({ block: "start" });
    panel.current?.querySelector("h2")?.focus({ preventScroll: true });
  }, [index, round, turn?.passing]);

  useEffect(() => {
    if (done || turn.passing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
      if ((e.target as HTMLElement).closest("input, textarea, select")) return;
      const n = Number(e.key);
      if (!revealed && n >= 1 && n <= 4) updateTurn(t => answer(t, n - 1, players));
      else if (revealed && e.key === "Enter" && !(e.target as HTMLElement).closest("button")) {
        e.preventDefault();
        setIndex(i => i + 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, done, turn, players, revealed]);

  if (!total) {
    return (
      <section className="study-card ai-panel">
        <ClaudeBadge>Quiz</ClaudeBadge>
        <p className="ai-lead">{quiz.note || "Claude couldn’t make questions for that. Try a different post or topic."}</p>
        <div className="ai-row"><button className="btn" onClick={onClose}>Choose something else</button></div>
      </section>
    );
  }

  if (done) {
    const { scores, hints, missed, review } = results(quiz.questions, turns, players);
    const unsaved = missed.filter(q => !savedPrompts.includes(q.question));
    const right = total - missed.length;

    async function saveMissed() {
      setSaved("busy");
      try {
        onAdded(await api.addCards(deck, today, unsaved.map(cardFromQuestion)));
        setSavedPrompts([...savedPrompts, ...unsaved.map(q => q.question)]);
        setSaved("yes");
      } catch { setSaved("failed"); }
    }
    return (
      <section className="study-card ai-panel ai-summary" ref={panel}>
        <ClaudeBadge>{quiz.title}</ClaudeBadge>
        <div className="quiz-score" role="status">
          <strong>{right} / {total}</strong>
          <div><h2 tabIndex={-1}>{together ? "Right together" : right === total ? (round > 1 ? "You got it." : "All correct!") : "Round complete"}</h2>
            {together ? <p>Player 1 · {scores[0]}/{total}　 Player 2 · {scores[1]}/{total}</p> :
              <p>{right} correct · {hints} {hints === 1 ? "hint" : "hints"} used</p>}
          </div>
        </div>
        <div className="ai-row">
          <button className="btn btn-primary" disabled={saved === "busy"} onClick={() => retry(review.length ? review : original.questions)}>
            <Icon name="sync" size={16}/>{review.length ? `Retry ${review.length} tricky ${review.length === 1 ? "skill" : "skills"}` : freshExamples ? "Try 3 new questions" : "Practise again"}
          </button>
          <button className="btn" onClick={onClose}>Done</button>
        </div>
        <small className="ai-allowance">{freshExamples ? "New examples, same skills. No AI credits needed." : "Retries shuffle the choices and use no AI credits."}</small>
        {!!review.length && <p className="ai-lead">Review {Array.from(new Set(review.map(q => q.skill.toLowerCase()))).join(", ")}. {together ? "Try what either of you missed or used a hint for." : "We’ll focus on what you missed or needed a hint for."}</p>}
        {missed.length > 0 && <ul className="ai-missed">
          {missed.map((x) => <li key={x.question}><b>{x.question}</b><span>{x.choices[x.answer]}</span><small>{x.explanation}</small></li>)}
        </ul>}
        {!together && <div className="ai-row">
          {missed.length > 0 && <button className="btn btn-primary" disabled={saved === "busy" || !unsaved.length} onClick={() => void saveMissed()}>
            <Icon name={saved === "yes" ? "check" : "plus"} size={16} />
            {!unsaved.length ? "Added to your deck" : saved === "busy" ? "Adding…" : unsaved.length === 1 ? "Save as a flashcard" : `Save ${unsaved.length} flashcards`}
          </button>}
          {missed.length > 0 && <small className="ai-allowance">Deck · {deck}</small>}
        </div>}
        {saved === "failed" && <p className="ai-problem" role="alert">Couldn’t save the cards. Try again.</p>}
      </section>
    );
  }

  if (turn.passing) return (
    <section className="study-card ai-panel duo-pass" ref={panel}>
      <Icon name="swap" size={35}/>
      <h2 tabIndex={-1}>Pass to Player 2</h2>
      <p>Player 1’s answer is hidden. Compare your choices after you both answer.</p>
      <button className="btn btn-primary" onClick={() => updateTurn(t => ({ ...t, passing: false }))}>I’m ready</button>
      <button className="text-btn" onClick={onClose}>Exit quiz</button>
    </section>
  );

  const correct = turn.picks.every(n => n === q.answer);
  return (
    <section className="study-card ai-panel ai-question" ref={panel}>
      <div className="ai-head">
        <ClaudeBadge>{quiz.title}</ClaudeBadge>
        <span className="ai-progress mono">{index + 1} / {total}</span>
        <button className="icon-btn" onClick={onClose} aria-label="Exit quiz"><Icon name="x" size={17}/></button>
      </div>
      <div className="ai-bar" aria-hidden="true"><span style={{ width: `${((index + (revealed ? 1 : 0)) / total) * 100}%` }} /></div>
      {together && !revealed && <div className="duo-turn"><b>Player {player + 1}</b>
        {player === 0 ? "Pick privately, then pass the device." : "Choose before comparing answers."}</div>}
      <h2 tabIndex={-1}>{q.question}</h2>
      {!revealed && q.hint && (turn.hinted.includes(player)
        ? <p className="quiz-hint" role="status">{q.hint}</p>
        : <button className="text-btn hint-link" onClick={() => updateTurn(hint)}><Icon name="sparkle" size={16}/>Give me a hint</button>)}
      <WorkPad key={round + "-" + index}/>
      <div className="ai-choices">
        {q.choices.map((c, i) => (
          <button key={i} disabled={revealed}
            className={cx(revealed && i === q.answer && "is-right", revealed && turn.picks.includes(i) && i !== q.answer && "is-wrong")}
            onClick={() => updateTurn(t => answer(t, i, players))}>
            <kbd aria-hidden="true">{i + 1}</kbd><span>{c}</span>
            {together && revealed && turn.picks.includes(i) && <small className="duo-pick">{turn.picks[0] === turn.picks[1] ? "Both" : "P" + (turn.picks.indexOf(i) + 1)}</small>}
          </button>
        ))}
      </div>
      {revealed && (
        <div className={cx("ai-explain", correct ? "is-right" : "is-wrong")} role="status">
          <b>{correct ? (together ? "Both correct!" : "Correct!") : `The answer is ${q.choices[q.answer]}`}</b>
          <p>{q.explanation}</p>
          <small>{q.skill}</small>
          <div className="ai-row"><button className="btn btn-primary" autoFocus onClick={() => setIndex(index + 1)}>
            {index + 1 === total ? "See how you did" : together ? "Next · Player 1" : "Next question"}<Icon name="arrow" size={15} />
          </button></div>
        </div>
      )}
    </section>
  );
}

// ---------- Flashcard drafts ----------

/** Claude suggests cards from a post; the student ticks the ones to keep. */
export function ClaudeCards({ course, isClass, items, today, deck, onAdded }: {
  course: string; isClass: boolean; items: Item[]; today: string; deck: string; onAdded: (cards: Card[]) => void;
}) {
  const posts = isClass ? workChoices(items, course, today) : [];
  const [work, setWork] = useState<Work | null>(() => firstWork(posts, course));
  const { status, run, reset } = useClaude<{ note: string; cards: DraftCard[] }>();
  const [keep, setKeep] = useState<Set<number>>(new Set());
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [files, setFiles] = useState<{ name: string; file: Attachment }[]>([]);
  const [fileError, setFileError] = useState("");
  const draft = status.state === "done" ? status.value : null;

  async function make() {
    if (!work && !files.length) return;
    setMessage("");
    const cls = isClass ? course : null;
    await run(() => api.draftCards(files.length
      ? { topic: "My notes", item_id: null, course: cls, count: 12, files: files.map((f) => f.file) }
      : { ...workBody(work!, cls), count: 10 }));
  }
  async function addFiles(list: FileList | null) {
    setFileError("");
    const picked = Array.from(list ?? []).slice(0, 3 - files.length);
    try {
      const ready = await Promise.all(picked.map(async (f) => ({ name: f.name, file: await toAttachment(f) })));
      setFiles((old) => [...old, ...ready].slice(0, 3));
    } catch (e) { setFileError((e as Error).message); }
  }
  useEffect(() => { if (draft) setKeep(new Set(draft.cards.map((_, i) => i))); }, [draft]);

  async function save() {
    if (!draft) return;
    setSaving(true);
    try {
      const chosen = draft.cards.filter((_, i) => keep.has(i));
      onAdded(await api.addCards(deck, today, chosen));
      setMessage(`${chosen.length} ${chosen.length === 1 ? "card" : "cards"} added to your deck.`);
      reset();
    } catch (e) {
      setMessage((e as Error).message);
    } finally { setSaving(false); }
  }

  return (
    <section className="study-card ai-panel">
      <ClaudeBadge>Make cards with Claude</ClaudeBadge>
      {!draft && <>
        <p className="ai-lead">Claude receives your selected material and class name, if any. You choose which cards to keep. Uses AI credits.</p>
        {!files.length && <WorkPicker busy={status.state === "busy"} posts={posts} course={course} value={work} onChange={setWork} allowNotes label="Make cards for" />}
        <div className="ai-files">
          <label className={cx("btn", status.state === "busy" && "is-disabled")}>
            <Icon name="camera" size={16} />{files.length ? "Add another page" : "Or use a photo or PDF of your notes"}
            <input type="file" accept="image/*,application/pdf" multiple hidden disabled={status.state === "busy" || files.length >= 3}
              onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} />
          </label>
          {files.map((f, i) => (
            <span key={i} className="ai-file">{f.name}
              <button className="icon-btn" aria-label={`Remove ${f.name}`} onClick={() => setFiles(files.filter((_, j) => j !== i))}><Icon name="x" size={13} /></button>
            </span>
          ))}
          {!!files.length && <small>Up to 3 pages. Sent to Claude once to write the cards, then thrown away.</small>}
          {fileError && <small className="ai-problem" role="alert">{fileError}</small>}
        </div>
        <div className="ai-row">
          <button className="btn btn-primary" disabled={(!work && !files.length) || status.state === "busy"} onClick={() => void make()}>
            <Icon name="sparkle" size={16} />Suggest cards
          </button>
        </div>
        {status.state === "busy" && <Waiting>{files.length ? "Claude is reading your notes and writing cards." : "Claude is reading the post and writing cards."}</Waiting>}
        <Problem status={status} onRetry={() => void make()} />
      </>}
      {draft && <>
        {draft.note && <p className="ai-lead">{draft.note}</p>}
        {!draft.cards.length ? <div className="ai-row"><button className="btn" onClick={reset}>Try something else</button></div> : <>
          <ul className="ai-drafts">
            {draft.cards.map((c, i) => (
              <li key={i}>
                <label>
                  <input type="checkbox" checked={keep.has(i)} onChange={() => setKeep((k) => {
                    const next = new Set(k);
                    if (next.has(i)) next.delete(i); else next.add(i);
                    return next;
                  })} />
                  <span><b>{c.front}</b><small>{c.back}</small></span>
                </label>
              </li>
            ))}
          </ul>
          <div className="ai-row">
            <button className="btn btn-primary" disabled={!keep.size || saving} onClick={() => void save()}>
              <Icon name="plus" size={16} />{saving ? "Adding…" : `Add ${keep.size} ${keep.size === 1 ? "card" : "cards"}`}
            </button>
            <button className="text-btn" onClick={reset}>Discard</button>
          </div>
          <p className="study-fine">Made by AI: untick or fix anything that doesn’t match your notes. You can edit cards after adding them.</p>
        </>}
      </>}
      {message && <p className="study-fine" role="status">{message}</p>}
    </section>
  );
}

// ---------- Resources for this work ----------

const KIND_ICON = { Lesson: "book", Practice: "pencil", Video: "play", Tool: "compass" } as const;

/** Resources for one piece of work, matched to the Ontario curriculum expectations it covers. */
export function ClaudeResources({ course, isClass, items, today, prefer }: {
  course: string; isClass: boolean; items: Item[]; today: string; prefer?: string;
}) {
  const posts = isClass ? workChoices(items, course, today) : [];
  const [work, setWork] = useState<Work | null>(() => firstWork(posts, course, prefer));
  const { status, run } = useClaude<{ found: Found }>();
  const find = () => work && run(() => {
    const body = workBody(work, isClass ? course : null);
    return api.findResources({ ...body, topic: body.item_id ? null : body.topic });
  });
  const found = status.state === "done" ? status.value.found : null;

  return (
    <section className="study-card ai-panel ai-resources">
      <ClaudeBadge>Matched to your curriculum</ClaudeBadge>
      <h2>Resources for this exact work</h2>
      <p className="ai-lead">Claude uses your selected post or topic and class name to search for Ontario lessons and practice. Uses AI credits.</p>
      <WorkPicker busy={status.state === "busy"} posts={posts} course={course} value={work} onChange={setWork} label="Find resources for" />
      <div className="ai-row">
        <button className="btn btn-primary" disabled={!work || status.state === "busy"} onClick={() => void find()}>
          <Icon name="search" size={16} />Find resources
        </button>
      </div>
      {status.state === "busy" && <Waiting>Reading the curriculum and searching trusted sites. This can take up to a minute.</Waiting>}
      <Problem status={status} onRetry={() => void find()} />
      {found && <>
        {(found.curriculum.strand || found.curriculum.expectations.length > 0) && (
          <div className="ai-curriculum">
            <span className="st-label">What the curriculum expects</span>
            <b>{[found.curriculum.course, found.curriculum.strand].filter(Boolean).join(" · ")}</b>
            {found.curriculum.expectations.length > 0 && <ul>{found.curriculum.expectations.map((e) => <li key={e}>{e}</li>)}</ul>}
            {found.curriculum.url && <a href={found.curriculum.url} target="_blank" rel="noopener noreferrer">Read it on the curriculum site<Icon name="external" size={14} /></a>}
          </div>
        )}
        {found.note && <p className="ai-lead">{found.note}</p>}
        {found.resources.length > 0 ? (
          <ul className="ai-found">
            {found.resources.map((r) => (
              <li key={r.url}>
                <span className="ai-kind"><Icon name={KIND_ICON[r.kind]} size={17} /></span>
                <div>
                  <small>{r.kind} · {r.site}</small>
                  <b>{r.title}</b>
                  <p>{r.why}</p>
                  {r.try_this && <p className="ai-try"><Icon name="arrow" size={13} />{r.try_this}</p>}
                </div>
                <a className="btn" href={r.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${r.title}`}>Open<Icon name="external" size={14} /></a>
              </li>
            ))}
          </ul>
        ) : <p className="ai-lead">No page on the trusted sites matched this work closely enough, so none are shown.</p>}
        <p className="study-fine">Found by Claude. Every link came from a real search of trusted education sites. Claude summarizes the curriculum expectations in plain words.</p>
      </>}
    </section>
  );
}

// ---------- Explain a missed card ----------

/** After a miss: why the answer is right, a way to remember it, and an example. */
export function ExplainCard({ card, given }: { card: Card; given: string | null }) {
  const { status, run } = useClaude<{ explanation: Explanation }>();
  const ask = () => run(() => api.explainCard({ front: card.front, back: card.back, given: given || null, course: card.deck }));
  if (status.state === "idle") {
    return <button className="text-btn ai-why" onClick={() => void ask()}><Icon name="sparkle" size={15} />Explain this</button>;
  }
  if (status.state === "busy") return <Waiting>Claude is explaining…</Waiting>;
  if (status.state !== "done") return <Problem status={status} onRetry={() => void ask()} />;
  const e = status.value.explanation;
  return (
    <div className="ai-why-box" role="status">
      <p>{e.explanation}</p>
      {e.tip && <p><b>Remember it:</b> {e.tip}</p>}
      {e.example && <p><b>Example:</b> {e.example}</p>}
      <small>Made by AI · check it against your notes</small>
    </div>
  );
}

// ---------- Stuck on a problem ----------

/** Snap or type one problem: Claude shows the method step by step, then gives a similar one to try alone. */
export function SolveProblem({ classes, course, today, deck, onAdded, onClose, remaining }: {
  classes: string[]; course: string | null; today: string; deck: string;
  onAdded: (cards: Card[]) => void; onClose: () => void; remaining: number;
}) {
  const [text, setText] = useState("");
  const [image, setImage] = useState<{ name: string; file: Attachment; preview: string } | null>(null);
  const [cls, setCls] = useState(course ?? "");
  const [fileError, setFileError] = useState("");
  const { status, run, reset } = useClaude<{ solution: Solution }>();
  const ask = () => run(() => api.solve({ text: text.trim() || null, image: image?.file ?? null, course: cls || null }));
  const ready = text.trim().length >= 3 || !!image;

  async function pick(file: File | undefined) {
    setFileError("");
    if (!file) return;
    try {
      const att = await toAttachment(file);
      setImage({ name: file.name, file: att, preview: att.media_type.startsWith("image/") ? `data:${att.media_type};base64,${att.data}` : "" });
    } catch (e) { setFileError((e as Error).message); }
  }

  if (status.state === "done") {
    return <SolutionView solution={status.value.solution} deck={cls || deck} today={today} onAdded={onAdded}
      onAgain={() => { reset(); setText(""); setImage(null); }} onClose={onClose} />;
  }
  return (
    <section className="study-card ai-panel solve">
      <div className="ai-head">
        <ClaudeBadge>Stuck on a problem</ClaudeBadge>
        <button className="icon-btn" onClick={onClose} aria-label="Close" title="Close"><Icon name="x" size={16} /></button>
      </div>
      <h2>Show me the problem</h2>
      <p className="ai-lead">Claude walks you through the method one step at a time, then gives you a similar problem to try on your own. That second part is what makes it stick.</p>
      <div className="solve-input">
        <textarea value={text} rows={4} maxLength={5000} aria-label="The problem"
          placeholder="Type the question, e.g. Solve 2x² − 3x − 5 = 0" onChange={(e) => setText(e.target.value)} />
        <div className="solve-attach">
          {image ? (
            <span className="ai-file">
              {image.preview ? <img src={image.preview} alt="" /> : <Icon name="book" size={15} />}{image.name}
              <button className="icon-btn" aria-label="Remove the photo" onClick={() => setImage(null)}><Icon name="x" size={13} /></button>
            </span>
          ) : (
            <label className="btn">
              <Icon name="camera" size={16} />Add a photo
              <input type="file" accept="image/*,application/pdf" capture="environment" hidden
                onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
          )}
          {classes.length > 0 && (
            <select aria-label="Class" value={cls} onChange={(e) => setCls(e.target.value)}>
              <option value="">No class</option>
              {classes.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          )}
        </div>
        {fileError && <small className="ai-problem" role="alert">{fileError}</small>}
      </div>
      <div className="ai-row">
        <button className="btn btn-primary" disabled={!ready || !remaining || status.state === "busy"} onClick={() => void ask()}>
          <Icon name="sparkle" size={16} />Walk me through it
        </button>
      </div>
      <small className="ai-allowance">{remaining} left today on this server · Uses AI credits · The photo isn’t saved</small>
      {status.state === "busy" && <Waiting>Claude is working through the problem. This takes about 20 seconds.</Waiting>}
      <Problem status={status} onRetry={() => void ask()} />
    </section>
  );
}

function SolutionView({ solution: s, deck, today, onAdded, onAgain, onClose }: {
  solution: Solution; deck: string; today: string; onAdded: (cards: Card[]) => void; onAgain: () => void; onClose: () => void;
}) {
  const [shown, setShown] = useState(1);
  const [typed, setTyped] = useState("");
  const [checked, setChecked] = useState<"no" | "right" | "wrong" | "shown">("no");
  const [hint, setHint] = useState(false);
  const [saved, setSaved] = useState<"no" | "busy" | "yes" | "failed">("no");
  const allShown = shown >= s.steps.length;

  async function save() {
    if (!s.card) return;
    setSaved("busy");
    try { onAdded(await api.addCards(deck, today, [s.card])); setSaved("yes"); } catch { setSaved("failed"); }
  }

  if (!s.readable) {
    return (
      <section className="study-card ai-panel solve">
        <ClaudeBadge>Stuck on a problem</ClaudeBadge>
        <p className="ai-lead">{s.note || "Claude couldn’t read that clearly. Try a sharper photo in good light, or type the question."}</p>
        <div className="ai-row"><button className="btn btn-primary" onClick={onAgain}>Try again</button><button className="text-btn" onClick={onClose}>Close</button></div>
      </section>
    );
  }
  return (
    <section className="study-card ai-panel solve">
      <div className="ai-head">
        <ClaudeBadge>Stuck on a problem</ClaudeBadge>
        <button className="icon-btn" onClick={onClose} aria-label="Close" title="Close"><Icon name="x" size={16} /></button>
      </div>
      {s.topic && <span className="solve-topic">{s.topic}</span>}
      <p className="solve-problem">{s.problem}</p>
      <ol className="solve-steps">
        {s.steps.slice(0, shown).map((step, i) => (
          <li key={i}><b>{step.title}</b><p>{step.work}</p></li>
        ))}
      </ol>
      {!allShown ? (
        <div className="ai-row">
          <button className="btn btn-primary" onClick={() => setShown(shown + 1)}>Show the next step<Icon name="arrow" size={15} /></button>
          <button className="text-btn" onClick={() => setShown(s.steps.length)}>Show all</button>
          <small className="ai-allowance">Try the next step yourself before you open it.</small>
        </div>
      ) : (
        <div className="solve-answer"><span className="st-label">Answer</span><b>{s.answer}</b></div>
      )}
      {allShown && s.practice && (
        <div className="solve-turn">
          <span className="st-label">Your turn</span>
          <p>{s.practice.question}</p>
          {checked === "no" || checked === "wrong" ? <>
            <div className="ai-row">
              <input type="text" value={typed} aria-label="Your answer" placeholder="Your answer"
                onChange={(e) => { setTyped(e.target.value); setChecked("no"); }}
                onKeyDown={(e) => { if (e.key === "Enter" && typed.trim()) setChecked(sameWorkedAnswer(typed, s.practice!.answer) ? "right" : "wrong"); }} />
              <button className="btn btn-primary" disabled={!typed.trim()} onClick={() => setChecked(sameWorkedAnswer(typed, s.practice!.answer) ? "right" : "wrong")}>Check</button>
            </div>
            {checked === "wrong" && <p className="ai-problem" role="status">Not yet. Look back at the steps above, or take a hint.
              {" "}<button className="text-btn" onClick={() => setChecked("right")}>I was right</button></p>}
            <div className="ai-row">
              {s.practice.hint && !hint && <button className="text-btn" onClick={() => setHint(true)}>Give me a hint</button>}
              <button className="text-btn" onClick={() => setChecked("shown")}>Show the answer</button>
            </div>
            {hint && <p className="quiz-hint" role="status">{s.practice.hint}</p>}
          </> : (
            <p className={cx("solve-result", checked === "right" ? "is-right" : "")} role="status">
              {checked === "right" ? "You got it on your own. That’s the part that counts." : "The answer is"} <b>{s.practice.answer}</b>
              {checked === "shown" && <small>Answers worked out differently can still be right. Compare with your own.</small>}
            </p>
          )}
        </div>
      )}
      {allShown && <div className="ai-row">
        {s.card && <button className="btn" disabled={saved === "busy" || saved === "yes"} onClick={() => void save()}>
          <Icon name={saved === "yes" ? "check" : "plus"} size={16} />{saved === "yes" ? "Saved to your deck" : "Save the method as a flashcard"}
        </button>}
        <button className="btn" onClick={onAgain}>Another problem</button>
      </div>}
      {saved === "failed" && <p className="ai-problem" role="alert">Couldn’t save the card. Try again.</p>}
      {s.note && <p className="study-fine">{s.note}</p>}
      <p className="study-fine">Made by AI: it can make mistakes, especially reading handwriting. Check the steps make sense to you.</p>
    </section>
  );
}
