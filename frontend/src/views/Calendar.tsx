import { useEffect, useMemo, useState } from "react";
import type { Item } from "../types";
import { LOGIN_URL, api } from "../api";
import { Icon } from "../components/Icon";
import { cx } from "../components/ui";
import "../styles/calendar.css";
import { addDays, fromISO, longDate, toISO } from "../lib/time";
import { presentTitle } from "../lib/present";
import {
  AXIOM, entriesByDay, loadHidden, monthGrid, nextUp, saveHidden,
  type Entry, type GoogleCalendarResult, type GoogleEvent,
} from "../lib/gcal";
import { SCHOOL_CAL, asCalendarEvent } from "../lib/trudeau";

interface Props {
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
export function Calendar({ items, today, selectedId, onOpen, onAdd }: Props) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const [day, setDay] = useState(today);
  const [hidden, setHidden] = useState(loadHidden);
  const [google, setGoogle] = useState<GoogleCalendarResult | null>(null);
  const [school, setSchool] = useState<GoogleEvent[] | null>(null);
  const cells = useMemo(() => monthGrid(month), [month]);

  // Google events for the six weeks on screen, read live each time.
  useEffect(() => {
    let live = true;
    const offset = -new Date(`${cells[0]}T12:00:00`).getTimezoneOffset();
    api.googleCalendar(cells[0], cells[41], offset)
      .then((found) => { if (live) setGoogle(found); })
      .catch(() => { if (live) setGoogle(null); });
    return () => { live = false; };
  }, [cells]);

  // Trudeau's and the board's public calendars: days off, exams, school events.
  useEffect(() => {
    let live = true;
    api.schoolEvents(cells[0], cells[41])
      .then((found) => { if (live) setSchool(found.events.map(asCalendarEvent)); })
      .catch(() => { if (live) setSchool(null); });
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
  const inMonth = [...byDay.entries()].filter(([d]) => d.startsWith(month)).reduce((n, [, e]) => n + e.length, 0);
  const dayEntries = byDay.get(day) ?? [];
  const upcoming = nextUp(byDay, day);
  const go = (target: string) => { setMonth(target.slice(0, 7)); setDay(target); };
  const open = (entry: Entry) => {
    if (entry.item) onOpen(entry.item.id);
    else if (entry.event?.link) window.open(entry.event.link, "_blank", "noopener");
  };

  return (
    <div className="view calendar">
      <header className="view-head compact cal-head">
        <div>
          <div className="stamp">CALENDAR · {inMonth} {inMonth === 1 ? "THING" : "THINGS"} THIS MONTH</div>
          <h1 className="display">{title} <span className="year">{year}</span></h1>
        </div>
        <div className="cal-nav">
          <button className="icon-btn" onClick={() => setMonth(shiftMonth(month, -1))} title="Previous month" aria-label="Previous month"><Icon name="chevronLeft" size={18} /></button>
          <button className="btn btn-ghost" onClick={() => go(today)}>Today</button>
          <button className="icon-btn" onClick={() => setMonth(shiftMonth(month, 1))} title="Next month" aria-label="Next month"><Icon name="chevronRight" size={18} /></button>
          <button className="btn btn-primary cal-add" onClick={() => onAdd(day)}><Icon name="plus" size={15} />Add</button>
        </div>
      </header>

      <div className="cal-sources" role="group" aria-label="Calendars to show">
        <button className={cx("cal-source", !hidden.has(AXIOM) && "is-on")} aria-pressed={!hidden.has(AXIOM)} onClick={() => toggle(AXIOM)}>
          <span className="cal-swatch is-axiom" />Classes &amp; your plans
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
        <GoogleStatus status={google?.status} />
      </div>

      <div className="cal-layout">
        <div className="cal-grid" role="grid" aria-label={`${title} ${year}`}>
          {WEEKDAYS.map((w) => <div key={w} className="cal-dow" role="columnheader">{w}</div>)}
          {cells.map((date) => {
            const entries = byDay.get(date) ?? [];
            const outside = !date.startsWith(month);
            return (
              <div
                key={date}
                role="gridcell"
                tabIndex={0}
                aria-selected={day === date}
                aria-label={`${longDate(date)}, ${entries.length} ${entries.length === 1 ? "thing" : "things"}`}
                className={cx("cal-cell", outside && "is-outside", date === today && "is-today", day === date && "is-selected", date < today && "is-past")}
                onClick={() => setDay(date)}
                onDoubleClick={() => onAdd(date)}
                onKeyDown={(e) => { if (e.key === "Enter") setDay(date); }}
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
                    title={entry.item ? presentTitle(entry.item).title : `${entry.title} · ${entry.event?.calendar}`}
                  >
                    {entry.when && <span className="cal-pill-when">{entry.when}</span>}
                    <span className="cal-pill-title">{entry.title}</span>
                  </button>
                ))}
                {entries.length > SHOWN_PER_DAY && <span className="cal-more">+{entries.length - SHOWN_PER_DAY} more</span>}
              </div>
            );
          })}
        </div>

        <aside className="cal-day card" aria-live="polite">
          <div className="cal-day-head">
            <div>
              <div className="card-label">{day === today ? "Today" : fromISO(day).toLocaleDateString("en-US", { weekday: "long" })}</div>
              <h3 className="cal-day-title">{fromISO(day).toLocaleDateString("en-US", { month: "long", day: "numeric" })}</h3>
            </div>
            <button className="btn cal-day-add" onClick={() => onAdd(day)}><Icon name="plus" size={14} />Add to this day</button>
          </div>

          {dayEntries.length === 0 ? (
            <p className="cal-free">Nothing planned. {day >= today ? "A free day." : ""}</p>
          ) : (
            <ul className="cal-agenda">
              {dayEntries.map((entry) => <AgendaRow key={entry.key} entry={entry} selected={entry.item?.id === selectedId} onOpen={open} />)}
            </ul>
          )}

          {upcoming.length > 0 && (
            <>
              <div className="card-label cal-next-label">Next up</div>
              <ul className="cal-agenda is-compact">
                {upcoming.map(({ day: when, entry }) => (
                  <AgendaRow key={`next-${entry.key}`} entry={entry} day={when} today={today}
                    selected={entry.item?.id === selectedId} onOpen={(e) => { go(when); open(e); }} />
                ))}
              </ul>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}

function AgendaRow({ entry, day, today, selected, onOpen }: {
  entry: Entry; day?: string; today?: string; selected: boolean; onOpen: (entry: Entry) => void;
}) {
  const label = entry.kind === "deadline" ? "Due" : entry.when ?? "All day";
  const dateLabel = day && today
    ? (day === addDays(today, 1) ? "Tomorrow" : fromISO(day).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }))
    : null;
  const clickable = Boolean(entry.item || entry.event?.link);
  return (
    <li>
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
              : entry.item?.course ?? (entry.item?.source === "me" ? "Your plan" : null)}
          </span>
        </span>
        {entry.kind === "google" && entry.event?.link && <Icon name="external" size={13} />}
      </button>
    </li>
  );
}

/** Why Google Calendar events aren't showing, and what to do about it. */
function GoogleStatus({ status }: { status: GoogleCalendarResult["status"] | undefined }) {
  if (status === "needs_permission") {
    return (
      // New sign-ins include Calendar. This shows for sign-ins from before it
      // was added, or when the Calendar box was unticked on Google's screen.
      <a className="cal-connect" href={LOGIN_URL} title="Sign in with Google again and keep the Calendar box ticked">
        <Icon name="calendar" size={14} />Show Google Calendar · sign in once more
      </a>
    );
  }
  if (status === "api_disabled") {
    return <span className="cal-note">Google Calendar is switched off for this Axiom. Whoever runs it needs to enable the Calendar API.</span>;
  }
  return null;
}
