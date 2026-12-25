import { LOCAL } from "../lib/mode";
import { Sticker } from "../components/Sticker";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Item, Status } from "../types";
import { LOGIN_URL, api } from "../api";
import { Icon } from "../components/Icon";
import { cx } from "../components/ui";
import "../styles/calendar.css";
import { addDays, fromISO, longDate, toISO } from "../lib/time";
import { conciseCourse, presentTitle } from "../lib/present";
import {
  AXIOM, calendarWeek, deadlines, entriesByDay, loadHidden, monthGrid, nextUp, saveHidden,
  type Entry, type GoogleCalendarResult, type GoogleEvent,
} from "../lib/gcal";
import { SCHOOL_CAL, asCalendarEvent } from "../lib/trudeau";

import { findPlace, type Place } from "../lib/school";

const MODES = ["Week", "Month", "Deadlines"] as const;
type Mode = typeof MODES[number];

interface Props {
  onReminders: () => void;
  initialDate?: string;
  onStatus: (id: string, status: Status) => void;
  onDirections: (place: Place) => void;
  onStudy: (course: string) => void;
  items: Item[];
  today: string;
  selectedId: string | null;
  onOpen: (id: string) => void;
  onAdd: (date: string) => void;
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const SHOWN_PER_DAY = 3;

function shiftMonth(month: string, by: number): string {
  const d = fromISO(`${month}-01`);
  d.setMonth(d.getMonth() + by);
  return toISO(d).slice(0, 7);
}

/** Every date in one place: school deadlines and events, your own plans, and your Google Calendar. */
export function Calendar({ items, today, selectedId, onOpen, onAdd, onStatus, onStudy, onDirections, initialDate, onReminders }: Props) {
  const [mode, setMode] = useState<Mode>(() => {
    if (!initialDate) {
      try {
        const saved = localStorage.getItem("axiom:calendar-view");
        return MODES.find(m => m === saved) ?? "Week";
      } catch { /* Storage is optional. */ }
    }
    return "Week";
  });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [day, setDay] = useState(initialDate ?? today);
  const previousToday = useRef(today);
  useEffect(() => {
    const previous = previousToday.current;
    if (previous !== today) setDay(d => d === previous ? today : d);
    previousToday.current = today;
  }, [today]);
  const month = day.slice(0, 7);
  const week = calendarWeek(day);
  const [missing, setMissing] = useState(false);
  const [googleMissing, setGoogleMissing] = useState(false);
  const agenda = useRef<HTMLElement>(null);
  const [hidden, setHidden] = useState(loadHidden);
  const [google, setGoogle] = useState<GoogleCalendarResult | null>(null);
  const [school, setSchool] = useState<GoogleEvent[] | null>(null);
  const cells = useMemo(() => monthGrid(month), [month]);

  // Google events for the six weeks on screen, read live each time.
  useEffect(() => {
    if (LOCAL) return;
    let live = true;
    const offset = -new Date(`${cells[0]}T12:00:00`).getTimezoneOffset();
    setGoogle(null);
    setGoogleMissing(false);
    api.googleCalendar(cells[0], cells[41], offset)
      .then((found) => { if (live) setGoogle(found); })
      .catch(() => { if (live) setGoogleMissing(true); });
    return () => { live = false; };
  }, [cells]);

  // Trudeau's and the board's public calendars: days off, exams, school events.
  useEffect(() => {
    if (LOCAL) return;
    let live = true;
    setSchool(null);
    setMissing(false);
    api.schoolEvents(cells[0], cells[41])
      .then((found) => {
        if (!live) return;
        setSchool(found.events.map(asCalendarEvent));
        setMissing(!!found.stale || found.missing.length > 0);
      })
      .catch(() => { if (live) setMissing(true); });
    return () => { live = false; };
  }, [cells]);

  const events = useMemo(
    () => [...(school ?? []), ...(google?.status === "ok" ? google.events : [])],
    [school, google],
  );
  const byDay = useMemo(() => entriesByDay(items, events, hidden), [items, events, hidden]);

  const toggle = (source: string) => {
    const next = new Set(hidden);
    if (next.has(source)) next.delete(source); else next.add(source);
    setHidden(next);
    saveHidden(next);
  };

  const title = fromISO(`${month}-01`).toLocaleDateString("en-US", { month: "long" });
  const year = month.slice(0, 4);
  const dayEntries = byDay.get(day) ?? [];
  const upcoming = nextUp(byDay, day, 6).filter(({ entry }) =>
    !entry.event || !dayEntries.some(e => e.event?.id === entry.event?.id));
  const due = deadlines(byDay, today);
  const weekDue = week.flatMap(d => byDay.get(d) ?? []).filter(e => e.kind === "deadline");
  const done = weekDue.filter(e => e.done).length;
  const loading = !LOCAL && ((!school && !missing) || (!google && !googleMissing));
  function pickDate(date: string) {
    setDay(date);
    if (window.matchMedia("(max-width: 1150px)").matches) {
      requestAnimationFrame(() => agenda.current?.scrollIntoView({ block: "nearest" }));
    }
  }
  function move(by: number) {
    if (mode === "Week") return setDay(addDays(day, 7 * by));
    const target = shiftMonth(month, by);
    const last = fromISO(addDays(shiftMonth(target, 1) + "-01", -1)).getDate();
    setDay(target + "-" + String(Math.min(fromISO(day).getDate(), last)).padStart(2, "0"));
  }
  const open = (entry: Entry) => {
    if (entry.item) onOpen(entry.item.id);
    else if (entry.event?.link) window.open(entry.event.link, "_blank", "noopener");
  };

  const actions = { onStatus, onDirections, onStudy };
  const dueList = (groups: typeof due.upcoming) => groups.map(g => (
    <section key={g.date} className="due-group">
      <button className="due-heading" onClick={() => { setDay(g.date); setMode("Week"); }}>
        {g.date === today ? "Today" : g.date === addDays(today, 1) ? "Tomorrow" : longDate(g.date) + (g.date.slice(0,4) === today.slice(0,4) ? "" : ", " + g.date.slice(0,4))} <Icon name="arrow" size={15} />
      </button>
      <ul className="cal-agenda">
        {g.entries.map(e => <AgendaRow key={e.key} entry={e} selected={selectedId === e.item?.id} onOpen={open} {...actions} />)}
      </ul>
    </section>
  ));
  const unit = mode === "Month" ? "month" : "week";
  return (
    <div className="view calendar">
      <header className="view-head compact cal-head">
        <div className="cal-period">
          <h1 className="display"><Sticker page="calendar" />{mode === "Deadlines" ? "Deadlines" : <>{title} <span className="year">{year}</span></>}</h1>
        </div>
        {mode !== "Deadlines" && <div className="cal-arrows">
          <button className="icon-btn" onClick={() => move(-1)} aria-label={`Previous ${unit}`}><Icon name="chevronLeft" size={20}/></button>
          <button className="icon-btn" onClick={() => move(1)} aria-label={`Next ${unit}`}><Icon name="chevronRight" size={20}/></button>
        </div>}
        <div className="cal-mode" role="group" aria-label="Calendar view">
          {MODES.map(m => <button key={m} aria-pressed={mode === m} onClick={() => {
            setMode(m);
            try { localStorage.setItem("axiom:calendar-view", m); } catch { /* private mode */ }
          }}>{m}</button>)}
        </div>
        <div className="cal-nav">
          {mode !== "Deadlines" && <button className="cal-filter" aria-expanded={filtersOpen} aria-controls="calendar-sources" onClick={() => setFiltersOpen(!filtersOpen)}>
            <Icon name="filter" size={18}/>Calendars{hidden.size > 0 && <span role="img" aria-label="Some calendars hidden" />}
          </button>}
          <button className="icon-btn" onClick={onReminders} title="Reminders" aria-label="Reminders"><Icon name="bell" size={20}/></button>
          {mode !== "Deadlines" && <button className="btn btn-ghost" onClick={() => setDay(today)}>Today</button>}
          <button className="btn btn-primary cal-add" onClick={() => onAdd(mode === "Deadlines" ? today : day)}><Icon name="plus" size={17} />Add</button>
        </div>
      </header>

      {mode === "Deadlines" ? <div className="cal-tracker">
        {hidden.has(AXIOM) ? <button className="btn" onClick={() => toggle(AXIOM)}>{LOCAL ? "Show your plans" : "Show classes & your plans"}</button> : <>
          {!!due.past.length && <details className="cal-late">
            <summary>Past deadlines · {due.past.reduce((n,g) => n + g.entries.length, 0)} unchecked</summary>
            {dueList(due.past)}
          </details>}
          {due.upcoming.length ? dueList(due.upcoming) : <p className="cal-free">No upcoming deadlines. Use Add to track a new task.</p>}
        </>}
      </div> : <>
      <div id="calendar-sources" hidden={!filtersOpen} className="cal-sources" role="group" aria-label="Calendars to show">
        <button className={cx("cal-source", !hidden.has(AXIOM) && "is-on")} aria-pressed={!hidden.has(AXIOM)} onClick={() => toggle(AXIOM)}>
          <span className="cal-swatch is-axiom" />{LOCAL ? "Your plans" : "Classes & your plans"}
        </button>
        {school && (
          <button className={cx("cal-source", !hidden.has(SCHOOL_CAL) && "is-on")} aria-pressed={!hidden.has(SCHOOL_CAL)} onClick={() => toggle(SCHOOL_CAL)}
            title="Trudeau's and YRDSB's public calendars: days off are green, exams red">
            <span className="cal-swatch is-school" />Trudeau &amp; YRDSB
          </button>
        )}
        {google?.status === "ok" && google.calendars.map((c) => (
          <button key={c.id} className={cx("cal-source", !hidden.has(c.id) && "is-on")} aria-pressed={!hidden.has(c.id)} onClick={() => toggle(c.id)}>
            <span className="cal-swatch" style={{ background: c.color ?? "var(--jade)" }} />{c.name ?? "Calendar"}
          </button>
        ))}
      </div>
      <div className="cal-feedback">
        {LOCAL && <span className="cal-note">Personal plans only · School and Google calendars are off.</span>}
        {missing && <span className="cal-note">School dates may be missing or out of date.</span>}
        {googleMissing && <span className="cal-note">Google Calendar couldn’t load.</span>}
        {loading && <span className="cal-note" role="status">Checking calendars…</span>}
        <GoogleStatus status={google?.status} />
      </div>

      {mode === "Week" && <div className="cal-week" role="group" aria-label="Choose a day">
        {week.map((date, index) => {
          const list = byDay.get(date) ?? [];
          const left = list.filter(e => !e.done);
          return <button key={date} aria-pressed={date === day} aria-current={date === today ? "date" : undefined}
            aria-label={`${WEEKDAYS[index]} ${fromISO(date).getDate()}, ${longDate(date)}, ${left.length} planned`} onClick={() => setDay(date)}>
            <span>{WEEKDAYS[index]}</span>{" "}
            <b>{fromISO(date).getDate()}</b>
            <span className="cal-marks">{left.slice(0, 4).map(e => <i key={e.key} style={{ background: e.color ?? (e.kind === "deadline" ? "var(--amber)" : "var(--iris)") }} />)}
              {!left.length && !!list.length && <Icon name="check" size={14} />}</span>
          </button>;
        })}
      </div>}
      <div className={cx("cal-layout", mode === "Week" && "is-week")}>
        {mode === "Month" && (
        <div className="cal-grid" role="group" aria-label={`${title} ${year}`}>
          {WEEKDAYS.map((w) => <div key={w} className="cal-dow">{w}</div>)}
          {cells.map((date) => {
            const entries = byDay.get(date) ?? [];
            const outside = !date.startsWith(month);
            return (
              <div
                key={date}
                role="group"
                tabIndex={0}
                aria-current={day === date ? "date" : undefined}
                aria-label={`${longDate(date)}, ${entries.length} ${entries.length === 1 ? "entry" : "entries"}`}
                className={cx("cal-cell", outside && "is-outside", date === today && "is-today", day === date && "is-selected", date < today && "is-past")}
                onClick={() => pickDate(date)}
                onDoubleClick={() => onAdd(date)}
                onKeyDown={(e) => { if (e.target === e.currentTarget && e.key === "Enter") pickDate(date); }}
              >
                <div className="cal-cell-top">
                  <span className="cal-num mono">{fromISO(date).getDate()}</span>
                  <button className="cal-cell-add" onClick={(e) => { e.stopPropagation(); onAdd(date); }}
                    aria-label={`Add something on ${longDate(date)}`} title="Add on this day"><Icon name="plus" size={13} /></button>
                </div>
                {entries.slice(0, SHOWN_PER_DAY).map((entry) => (
                  <button
                    key={entry.key}
                    className={cx("cal-pill", `is-${entry.kind}`, entry.done && "is-done")}
                    style={entry.color ? { ["--pill" as string]: entry.color } : undefined}
                    onClick={(e) => { e.stopPropagation(); setDay(date); if (entry.item) open(entry); }}
                    aria-label={[entry.when, entry.title].filter(Boolean).join(" ")}
                    title={entry.item ? presentTitle(entry.item).title : `${entry.title} · ${entry.event?.calendar}`}
                  >
                    {entry.when && <><span className="cal-pill-when">{entry.when}</span>{" "}</>}
                    <span className="cal-pill-title">{entry.title}</span>
                  </button>
                ))}
                {entries.length > SHOWN_PER_DAY && <span className="cal-more">+{entries.length - SHOWN_PER_DAY} more</span>}
              </div>
            );
          })}
        </div>)}

        <aside className="cal-day card" ref={agenda} aria-live="polite">
          <div className="cal-day-head">
            <div>
              <div className="card-label">{day === today ? "Today" : fromISO(day).toLocaleDateString("en-US", { weekday: "long" })}</div>
              <h2 className="cal-day-title">{fromISO(day).toLocaleDateString("en-US", { month: "long", day: "numeric" })}</h2>
            </div>
            {mode === "Month" && <button className="btn cal-day-add" onClick={() => onAdd(day)}><Icon name="plus" size={14} />Add to this day</button>}
          </div>

          {dayEntries.length === 0 ? (
            <p className="cal-free">{loading ? "Loading this day…" : "No entries on the calendars shown."}</p>
          ) : (
            <ul className="cal-agenda">
              {dayEntries.map((entry) => <AgendaRow {...actions} key={entry.key} entry={entry} selected={entry.item?.id === selectedId} onOpen={open} />)}
            </ul>
          )}

          {mode === "Week" && !!weekDue.length && <div className="cal-progress">
            <button onClick={() => setMode("Deadlines")}>This week’s deadlines <Icon name="arrow" size={15} /></button>
            <span>{done} of {weekDue.length} done</span>
            <progress aria-label="Weekly deadlines completed" value={done} max={weekDue.length} />
          </div>}
        </aside>

        {mode === "Week" && <section className="cal-next card">
          <h2>Coming up</h2>
          {upcoming.length === 0 && !loading && <p className="cal-free">No more plans in view.</p>}
          {upcoming.length > 0 && (
              <ul className="cal-agenda is-compact">
                {upcoming.map(({ day: when, entry }) => (
                  <AgendaRow key={`next-${entry.key}`} entry={entry} day={when} today={today}
                    selected={entry.item?.id === selectedId} onOpen={() => pickDate(when)} jump />
                ))}
              </ul>
          )}
        </section>}
      </div>
      </>}
    </div>
  );
}

function AgendaRow({ entry, day, today, selected, onOpen, onStatus, onDirections, onStudy, jump }: Partial<Pick<Props, "onStatus" | "onDirections" | "onStudy">> & {
  jump?: boolean;
  entry: Entry; day?: string; today?: string; selected: boolean; onOpen: (entry: Entry) => void;
}) {
  const label = entry.kind === "deadline" ? "Due" : entry.when ?? "All day";
  const dateLabel = day && today
    ? (day === addDays(today, 1) ? "Tomorrow" : fromISO(day).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }))
    : null;
  const clickable = Boolean(jump || entry.item || entry.event?.link);
  const item = entry.item;
  const room = findPlace(item?.location ?? (entry.source === SCHOOL_CAL ? entry.event?.location : null));
  const plan = item?.source === "classroom" && item.course && !entry.done && (item.category === "test" || item.category === "assignment");
  return (
    <li className="cal-line">
      <button className={cx("cal-agenda-item", `is-${entry.kind}`, entry.done && "is-done", selected && "is-selected")}
        style={entry.color ? { ["--pill" as string]: entry.color } : undefined}
        onClick={() => onOpen(entry)} disabled={!clickable}>
        <span className="cal-agenda-bar" aria-hidden="true" />
        <span className="cal-agenda-body">
          <span className="cal-agenda-meta">{dateLabel ? `${dateLabel} · ` : ""}{label}</span>
          <span className="cal-agenda-title">{entry.title}</span>
          <span className="cal-agenda-sub">
            {entry.kind === "google"
              ? [entry.event?.calendar, entry.event?.location].filter(Boolean).join(" · ")
              : [(item?.course && conciseCourse(item.course)) ?? item?.club ?? (item?.source === "me" && !LOCAL ? "Your plan" : null), item?.location].filter(Boolean).join(" · ")}
          </span>
        </span>
        {!jump && entry.kind === "google" && entry.event?.link && <Icon name="external" size={13} />}
      </button>
      {room && onDirections && <button className="cal-action" aria-label={`Directions to ${room.name}`} onClick={() => onDirections(room)}><Icon name="map" size={18} />Map</button>}
      {plan && onStudy && <button className="cal-action" onClick={() => onStudy(item.course!)}><Icon name="book" size={18} />Study</button>}
      {entry.kind === "deadline" && item && onStatus && <button className="cal-check" aria-pressed={!!entry.done}
        aria-label={`Mark ${entry.title} as ${entry.done ? "unfinished" : "done"}`} onClick={() => onStatus(item.id, entry.done ? "open" : "done")}>
        <Icon name="check" size={18} />
      </button>}
    </li>
  );
}

/** Why Google Calendar events aren't showing, and what to do about it. */
function GoogleStatus({ status }: { status: GoogleCalendarResult["status"] | undefined }) {
  if (status === "needs_permission") {
    return (
      // This is only needed for an account that was connected before Calendar
      // was added, or that declined the Calendar permission once.
      <a className="cal-connect" href={LOGIN_URL} title="Allow Calendar once to connect it to PETHS Bulletin">
        <Icon name="calendar" size={14} />Connect Google Calendar
      </a>
    );
  }
  if (status === "api_disabled") {
    return <span className="cal-note">Google Calendar is switched off for this copy of PETHS Bulletin. Whoever runs it needs to enable the Calendar API.</span>;
  }
  return null;
}
