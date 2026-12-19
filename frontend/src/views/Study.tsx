import { useMemo, useState } from "react";
import type { Item } from "../types";
import { api } from "../api";
import { Icon } from "../components/Icon";
import { cx } from "../components/ui";
import { shortDate } from "../lib/time";
import {
  addMistake, dueOf, loadMistakes, removeMistake, resourcesFor, scoreLine, studyClasses, subjectOf,
  type Mistake, type Question, type StudyClass,
} from "../lib/study";
import "../styles/study.css";

interface Props { items: Item[]; today: string }

// Practice without a class: any topic, at a general high school level.
const ANY: StudyClass = { name: "", code: null, grade: null, subject: "other", upcoming: [] };

type Run =
  | { kind: "idle" }
  | { kind: "loading"; topic: string }
  | { kind: "error"; message: string }
  | { kind: "ai_off" }
  | { kind: "quiz"; title: string; note: string; topic: string; questions: Question[]; review: boolean };

const SUBJECT_NAMES: Record<string, string> = {
  math: "Math", science: "Science", english: "English", french: "French", history: "History",
  geography: "Geography", computing: "Computer science", business: "Business", arts: "Arts",
  health: "Health & PE", social: "Social sciences", tech: "Technology", languages: "Languages",
  careers: "Civics & careers", other: "General",
};

export function Study({ items, today }: Props) {
  const classes = useMemo(() => studyClasses(items, today), [items, today]);
  const [selected, setSelected] = useState<string | null>(null);
  const current = classes.find(c => c.name === selected) ?? classes[0] ?? ANY;
  const [topic, setTopic] = useState("");
  const [count, setCount] = useState(5);
  const [run, setRun] = useState<Run>({ kind: "idle" });
  const [mistakes, setMistakes] = useState<Mistake[]>(() => loadMistakes());
  const mine = mistakes.filter(m => m.course === current.name);
  const busy = run.kind === "loading";

  function pick(name: string) {
    if (busy) return;
    setSelected(name);
    setRun({ kind: "idle" });
    setTopic("");
  }

  async function makeQuiz(about: string, itemId?: string) {
    const text = about.trim();
    if (text.length < 2 || busy) return;
    setRun({ kind: "loading", topic: text });
    try {
      const result = await api.studyQuiz({ topic: text, course: current.name || null, item_id: itemId ?? null, count });
      if (result.status === "ai_off") return setRun({ kind: "ai_off" });
      const { quiz } = result;
      if (!quiz.questions.length) {
        return setRun({ kind: "error", message: quiz.note || "No questions came back for that topic. Try wording it differently." });
      }
      setRun({ kind: "quiz", title: quiz.title, note: quiz.note, topic: text, questions: quiz.questions, review: false });
    } catch (error) {
      setRun({ kind: "error", message: (error as Error).message });
    }
  }

  function review() {
    setRun({ kind: "quiz", title: "Your mistakes", note: "", topic: "Review", questions: mine.slice(0, 10), review: true });
  }

  const subject = current.name ? subjectOf(current.name, current.code) : "other";
  return (
    <div className="view study">
      <header className="view-head compact">
        <div className="stamp">STUDY</div>
        <h1 className="display">Study help</h1>
        <p className="briefing">
          Practise for your classes with quizzes that explain every answer. Start from a test that’s coming up, or any topic.
        </p>
      </header>

      <div className="study-layout">
        <nav className="study-classes" aria-label="Your classes">
          {classes.length ? classes.map(c => (
            <button key={c.name} aria-pressed={c.name === current.name} onClick={() => pick(c.name)} disabled={busy && c.name !== current.name}>
              <b>{c.name}</b>
              <small>
                {[c.grade && `Grade ${c.grade}`, SUBJECT_NAMES[c.subject]].filter(Boolean).join(" · ")}
                {c.upcoming.length ? <span className="chip tone-amber">{c.upcoming.length} coming up</span> : null}
              </small>
            </button>
          )) : (
            <p className="study-empty">
              Your Classroom classes appear here after you sync with your school account. You can still practise any topic.
            </p>
          )}
        </nav>

        <section className="study-main" aria-live="polite">
          {run.kind === "quiz" ? (
            <QuizRun
              key={run.title + run.questions.length + run.review}
              {...run}
              onMistake={(q, wrong) => setMistakes(
                wrong
                  ? addMistake({ ...q, course: current.name, topic: run.topic, saved: today })
                  : removeMistake({ course: current.name, question: q.question }),
              )}
              onDone={() => setRun({ kind: "idle" })}
              onAgain={run.review ? undefined : () => makeQuiz(run.topic)}
            />
          ) : (
            <>
              {current.name && <h2 className="study-class-name">{current.name}</h2>}

              {current.upcoming.length > 0 && (
                <div className="study-card">
                  <h3><Icon name="flag" size={16} />Coming up</h3>
                  <ul className="study-upcoming">
                    {current.upcoming.map(i => (
                      <li key={i.id}>
                        <div>
                          <b>{i.title.replace(`${current.name}: `, "")}</b>
                          <small>{i.category === "test" ? "Test" : "Assignment"} · {shortDate(dueOf(i)!)}</small>
                        </div>
                        <button className="btn" disabled={busy} onClick={() => makeQuiz(i.title.replace(`${current.name}: `, ""), i.id)}>
                          Practise for this
                        </button>
                      </li>
                    ))}
                  </ul>
                  <p className="study-fine">Quizzes for these use the post from your teacher, so they match your class.</p>
                </div>
              )}

              <form className="study-card study-topic" onSubmit={e => { e.preventDefault(); void makeQuiz(topic); }}>
                <h3><Icon name="sparkle" size={16} />Practise a topic</h3>
                <div className="study-topic-row">
                  <input
                    value={topic}
                    onChange={e => setTopic(e.target.value)}
                    maxLength={200}
                    disabled={busy}
                    aria-label="Topic"
                    placeholder={subject === "math" ? "e.g. factoring quadratics" : subject === "science" ? "e.g. chemical reactions" : "e.g. a unit or topic from class"}
                  />
                  <select value={count} onChange={e => setCount(Number(e.target.value))} disabled={busy} aria-label="Number of questions">
                    <option value={5}>5 questions</option>
                    <option value={10}>10 questions</option>
                  </select>
                  <button className="btn btn-primary" disabled={busy || topic.trim().length < 2}>Make a quiz</button>
                </div>
                {mine.length > 0 && (
                  <button type="button" className="quiet-link" disabled={busy} onClick={review}>
                    <Icon name="undo" size={15} />Review {mine.length} {mine.length === 1 ? "mistake" : "mistakes"}
                  </button>
                )}
              </form>

              {run.kind === "loading" && (
                <div className="study-card study-status" role="status">
                  <span className="study-spinner" aria-hidden="true" />
                  Writing questions on “{run.topic}”. This can take up to a minute.
                </div>
              )}
              {run.kind === "error" && <div className="study-card study-status is-error" role="alert"><span>{run.message}</span></div>}
              {run.kind === "ai_off" && (
                <div className="study-card study-status is-error" role="alert">
                  <span>Practice quizzes need Claude connected on this Axiom’s server. Whoever runs it can run <code>ant auth login</code> and restart the server.</span>
                </div>
              )}

              <div className="study-card">
                <h3><Icon name="bookmark" size={16} />Free resources{subject !== "other" ? ` · ${SUBJECT_NAMES[subject]}` : ""}</h3>
                <ul className="study-resources">
                  {resourcesFor(subject).map(r => (
                    <li key={r.name + r.url}>
                      <a href={r.url} target="_blank" rel="noreferrer">
                        <b>{r.name}</b><span>{r.what}</span><Icon name="external" size={13} />
                      </a>
                    </li>
                  ))}
                </ul>
                <p className="study-fine">Your textbook (like Nelson) is the best match for your class. Ask your teacher for the online edition.</p>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function QuizRun({ title, note, questions, review, onMistake, onDone, onAgain }: {
  title: string; note: string; questions: Question[]; review: boolean;
  onMistake: (q: Question, wrong: boolean) => void; onDone: () => void; onAgain?: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [chosen, setChosen] = useState<number | null>(null);
  const [right, setRight] = useState(0);
  const finished = index >= questions.length;
  const q = questions[index];

  function choose(i: number) {
    if (chosen !== null) return;
    setChosen(i);
    const correct = i === q.answer;
    if (correct) setRight(r => r + 1);
    // Wrong answers are saved to review; a review question answered right is cleared.
    if (!correct || review) onMistake(q, !correct);
  }

  if (finished) {
    return (
      <div className="study-card study-done">
        <div className="study-score mono">{right}/{questions.length}</div>
        <h2>{scoreLine(right, questions.length)}</h2>
        {right < questions.length && !review && <p>Questions you missed are saved to review later, on this device.</p>}
        <div className="study-actions">
          <button className="btn" onClick={onDone}>Back to class</button>
          {onAgain && <button className="btn btn-primary" onClick={onAgain}>New quiz on this topic</button>}
        </div>
      </div>
    );
  }

  return (
    <div className="study-card study-quiz">
      <div className="study-quiz-head">
        <span>{title}</span>
        <span className="mono">{index + 1} / {questions.length}</span>
      </div>
      <div className="study-progress"><span style={{ width: `${(index / questions.length) * 100}%` }} /></div>
      {index === 0 && note && <p className="study-fine">{note}</p>}
      <h2 className="study-question">{q.question}</h2>
      <div className="study-choices">
        {q.choices.map((choice, i) => (
          <button
            key={i}
            disabled={chosen !== null}
            className={cx(chosen !== null && i === q.answer && "is-right", chosen === i && i !== q.answer && "is-wrong")}
            onClick={() => choose(i)}
          >
            <span className="study-letter">{"ABCD"[i]}</span>{choice}
          </button>
        ))}
      </div>
      {chosen !== null && (
        <div className={cx("study-explain", chosen === q.answer ? "is-right" : "is-wrong")} role="status">
          <b>{chosen === q.answer ? "Correct" : `Not quite. The answer is ${"ABCD"[q.answer]}.`}</b>
          <p>{q.explanation}</p>
          {q.skill && <small>Skill: {q.skill}</small>}
        </div>
      )}
      <div className="study-actions">
        <button className="btn" onClick={onDone}>Stop</button>
        <button className="btn btn-primary" disabled={chosen === null} onClick={() => { setIndex(index + 1); setChosen(null); }}>
          {index + 1 === questions.length ? "See score" : "Next question"}
        </button>
      </div>
      <p className="study-fine study-ai"><Icon name="sparkle" size={12} />Made by AI for practice. If something looks wrong, check your notes or ask your teacher.</p>
    </div>
  );
}
