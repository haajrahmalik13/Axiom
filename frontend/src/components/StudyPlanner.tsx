import { LOCAL } from "../lib/mode";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Item, StudyBlock } from "../types";
import { colorFor } from "../lib/day";
import type { GoogleEvent } from "../lib/gcal";
import { shortTitle } from "../lib/present";
import { allocate, initialWindow, plannedBlock, SESSION, slotKey, studyGoals, studyWindows } from "../lib/studyPlanner";
import { addDays, dayName, formatTime, fromISO, shortDate } from "../lib/time";
import type { SchoolEvent } from "../lib/trudeau";
import { CampusPainting } from "./DayScene";
import { Icon } from "./Icon";
import "../styles/studyPlanner.css";

interface Props {
  items: Item[];
  today: string;
  now: number;
  events: GoogleEvent[];
  school: SchoolEvent[];
  calendarState: "loading" | "ready" | "unavailable";
  onSave: (blocks: StudyBlock[]) => Promise<void>;
  onFocus: (id: string) => void;
  onClose: () => void;
  onAdd: () => void;
}

function sampleWeek(today: string): Item[] {
  const base = { date_posted: today, source: "classroom", priority: "medium", content: "" } as const;
  return [
    { ...base, id: "math", course: "Math", title: "Quadratics quiz", deadline: addDays(today, 1) },
    { ...base, id: "eng", course: "English", title: "Poetry essay", deadline: addDays(today, 3) },
    { ...base, id: "bio", course: "Biology", title: "Cell division test", deadline: addDays(today, 5) },
    { ...base, id: "team", source: "me", title: "Swim practice", event_date: today, event_time: "16:00", end_time: "17:00" },
  ];
}

const hours = Array.from({ length: 29 }, (_, i) => 8 * 60 + 30 * i);
const sessions = (n: number) => n + (n === 1 ? " session" : " sessions");

function useDraft() {
  const [options, setOptions] = useState(initialWindow);
  const [counts, setCounts] = useState<Record<string, number>>({});
  return { options, setOptions, counts, setCounts };
}

export function StudyPlanner(props: Props) {
  const personal = useDraft();
  const dialog = useRef<HTMLDialogElement>(null);
  const [sample, setSample] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return createPortal(
    <dialog className="study-planner" ref={dialog} aria-labelledby="planner-title"
      onCancel={e => { if (saving) e.preventDefault(); }} onClose={props.onClose}>
      <header>
        <div><small>{sample ? "Sample week" : "Next 7 days"}</small><h2 id="planner-title">Plan study time</h2></div>
        <button disabled={saving} onClick={() => dialog.current?.close()} aria-label="Close study planner"><Icon name="x" /></button>
      </header>
      <WeekEditor key={sample ? "sample" : "personal"} today={props.today} draft={sample ? undefined : personal} live={sample ? undefined : props} saving={saving}
        setSaving={setSaving} switchWeek={() => setSample(!sample)} />
    </dialog>, document.body);
}

/** No account or API dependency. Only the synthetic schedule enters the editor. */
export function PlannerDemo() {
  const [revision, setRevision] = useState(0);
  return <main className="planner-demo">
    <div className="demo-intro">
      <div className="demo-campus"><CampusPainting light="evening" lit /></div>
      <small>PETHS Bulletin · Interactive demo</small>
      <h1>A week that <br />fits <em>you.</em></h1>
      <p>Swim practice today. A quiz tomorrow. An essay on Thursday. Can you keep Wednesday free?</p>
      <span>A student project. Not made or approved by Pierre Elliott Trudeau HS or YRDSB.</span>
    </div>
    <div className="study-planner">
      <header><div><small>Sample week · No sign-in</small><h2>Plan study time</h2></div></header>
      <WeekEditor key={revision} today="2026-12-14" saving={false} switchWeek={() => setRevision(n => n + 1)} standalone />
    </div>
  </main>;
}

function WeekEditor({ live, draft, today, saving, setSaving, standalone, switchWeek }: {
  draft?: ReturnType<typeof useDraft>;
  live?: Props; today: string; saving: boolean; setSaving?: (value: boolean) => void;
  standalone?: boolean; switchWeek: () => void;
}) {
  const sample = !live;
  const calendarState = live?.calendarState;
  const preview = useDraft();
  const { options, setOptions, counts, setCounts } = draft ?? preview;
  const [error, setError] = useState("");
  const source = live?.items ?? sampleWeek(today);
  const goals = studyGoals(source, today).map(g => ({ ...g, sessions: counts[g.item.id] ?? g.sessions }));
  const days = studyWindows(source, live?.events ?? [], live?.school ?? [], today, live?.now ?? 720, options);
  const { suggestions, missing } = allocate(goals, days, options.limit);
  const untimed = days.filter(day => day.untimed && suggestions.some(s => s.date === day.date));
  const loading = !sample && calendarState === "loading";
  const count = suggestions.length;
  const wednesdayFree = standalone && options.daysOff.has(days[2].date);
  const challengeMet = wednesdayFree && goals.every(goal => goal.sessions >= (goal.item.id === "math" ? 1 : 2))
    && !missing.length;

  function toggleDay(date: string) {
    const daysOff = new Set(options.daysOff);
    if (daysOff.has(date)) daysOff.delete(date);
    else daysOff.add(date);
    setOptions({ ...options, daysOff });
  }
  async function save() {
    if (!count || sample || saving || loading) return;
    setError("");
    setSaving?.(true);
    try {
      await live.onSave(suggestions.map(plannedBlock));
      live.onClose();
    } catch (e) {
      setSaving?.(false);
      const message = e instanceof Error ? e.message : "Check your connection and try again.";
      setError(message === "Not Found" ? "The server needs an update before it can save study plans." : message);
    }
  }

  return <>
    <div className="plan-body" role="region" aria-label="Proposed study week" tabIndex={0} inert={saving}>
      {sample && <p className={challengeMet ? "plan-note solved" : "plan-note"} role="status">
        {challengeMet ? "Wednesday is free and every session fits before its deadline."
          : wednesdayFree ? "Wednesday is free. Can you fit all five sessions?"
          : "Swim practice ends at 5 PM today. Nothing here is saved."}
      </p>}
      {!goals.length ? <div className="planner-empty">
        <Icon name="book" size={40} />
        <h3>No deadlines this week</h3>
        <p>Add a task with a due date. We’ll find time for it around classes and events.</p>
        <button className="plan-action" onClick={() => { live?.onClose(); live?.onAdd(); }}>Add a task</button>
      </div> : <>
        <p className="plan-stats" role="status">{sessions(count)} <span>·</span> {count * SESSION} min
          {missing.length > 0 && <strong>{missing.reduce((sum, m) => sum + m.count, 0)} left to fit</strong>}</p>
        <div className="plan-week" role="group" aria-label="Days to keep free">
          {days.map(({date}) => {
            const free = options.daysOff.has(date);
            const blocks = suggestions.filter(b => b.date === date);
            const weekday = fromISO(date).toLocaleDateString("en-US", { weekday: "short" });
            return <button key={date} aria-pressed={free} onClick={() => toggleDay(date)}
              aria-label={`${weekday} ${fromISO(date).getDate()}, keep ${shortDate(date)} free, ${sessions(blocks.length)} proposed`}>
              {weekday}{" "}<b>{fromISO(date).getDate()}</b>
              <span aria-hidden="true">{free ? "Off" : blocks.length ? blocks.map(b =>
                <i key={b.start} style={{ background: colorFor(b.goal.item) }} />) : "–"}</span>
            </button>;
          })}
        </div>
        <p>Tap a day to keep it free. Each session lasts 25 minutes.</p>
        <details className="plan-settings">
          <summary>Adjust hours &amp; subjects <span>{formatTime(options.start)} – {formatTime(options.end)}</span></summary>
          <div className="plan-hours">
            {(["start", "end"] as const).map(field => <label key={field}>{field === "start" ? "Start" : "Finish by"}
              <select value={options[field]} onChange={e => setOptions({ ...options, [field]: Number(e.target.value), skip: new Set() })}>
                {hours.filter(h => field === "start" ? h < options.end : h > options.start)
                  .map(h => <option key={h} value={h}>{formatTime(h)}</option>)}
              </select></label>)}
            <label>Daily max<select value={options.limit} onChange={e => setOptions({ ...options, limit: Number(e.target.value) })}>
              {[1, 2, 3, 4].map(n => <option key={n}>{n}</option>)}</select></label>
          </div>
          {goals.map(({item, sessions: n, due, cutoff, saved}) =>
            <label key={item.id} className="plan-line">
              <span>{shortTitle(item)}<small>Due {shortDate(due)} {cutoff !== null && formatTime(cutoff)}
                {saved > 0 && ` · ${saved} already planned or done`}</small></span>
              <select aria-label={`New sessions for ${shortTitle(item)}`} value={n}
                onChange={e => setCounts({ ...counts, [item.id]: Number(e.target.value) })}>
                {[0, 1, 2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{sessions(n)}</option>)}
              </select>
            </label>)}
          <p>These are starting points. Choose how much practice you need or set a task to zero to leave it out.</p>
        </details>
        {!sample && LOCAL && <p className="plan-note">Uses your saved plans and regular school hours. Check days off before saving.</p>}
        {!sample && calendarState !== "ready" && <p className="plan-note">{loading ? "Checking Google Calendar…" :
          "Google Calendar is unavailable. Check for conflicts before saving."}</p>}
        {untimed.length > 0 && <p className="plan-note">Check all-day or untimed events on {untimed.map(d => shortDate(d.date)).join(", ")}. Those times are still open.</p>}
        {missing.length > 0 && <div className="plan-note">
          <b>Couldn’t fit before the deadline</b>
          {missing.map(({ goal, count }) => <div key={goal.item.id} className="plan-line">
            <span>{shortTitle(goal.item)}<small>{sessions(count)} · Due {shortDate(goal.due)} {goal.cutoff !== null && formatTime(goal.cutoff)}</small></span>
            {!sample && <button onClick={() => { live.onClose(); live.onFocus(goal.item.id); }}>Focus now</button>}
          </div>)}
        </div>}
        {options.skip.size > 0 && <button className="plan-reset" onClick={() => setOptions({ ...options, skip: new Set() })}>Restore skipped times</button>}
        {!count && !missing.length && <p>Nothing new to schedule. Open Adjust hours &amp; subjects to add sessions.</p>}
        {days.map(({ date }) => {
          const slots = suggestions.filter(b => b.date === date);
          return slots.length > 0 && <section key={date} className="plan-day">
            <h3>{dayName(date, today)} <small>{shortDate(date)}</small></h3>
            {slots.map(({ goal, start }) => <div key={start} className="plan-line">
              <span className="plan-time">{formatTime(start)}<small>{formatTime(start + SESSION)}</small></span>
              <span className="plan-subject" style={{ borderColor: colorFor(goal.item) }}>{shortTitle(goal.item)}
                <small>Due {shortDate(goal.due)} {goal.cutoff !== null && formatTime(goal.cutoff)}</small></span>
              <button aria-label={`Skip time: ${formatTime(start)} on ${shortDate(date)}`}
                onClick={() => setOptions({ ...options, skip: new Set(options.skip).add(slotKey(date, start)) })}>Skip time</button>
            </div>)}
          </section>;
        })}
        <p>We leave five minutes between sessions and work around school hours and timed events. Without a due time, we plan by the day before.</p>
      </>}
    </div>
    <footer>
      {error && <p role="alert">{error}</p>}
      <button className="plan-switch" disabled={saving} onClick={switchWeek}>{standalone ? "Reset sample week" : sample ? "Back to my week" : "Try sample week"}</button>
      {!sample && goals.length > 0 && <button className="plan-action" disabled={saving || !count || loading} onClick={save}>
        {saving ? "Saving…" : `Save ${sessions(count)}`}</button>}
    </footer>
  </>;
}
