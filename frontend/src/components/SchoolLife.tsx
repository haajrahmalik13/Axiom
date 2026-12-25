import { BELLS, bellNow, isSchoolDay } from "../lib/schoolInfo";
import { LOCAL } from "../lib/mode";
import { useEffect, useState } from "react";
import { api } from "../api";
import { Icon, type IconName } from "./Icon";
import { cx } from "./ui";
import { addDays, dayName, daysBetween, shortDate, parseTime, formatTime } from "../lib/time";
import { eventKind, joinRuns, type SchoolEvent } from "../lib/trudeau";
import type { Application, Happening, HappeningKind } from "../lib/schoolLife";

const KIND: Record<HappeningKind, { icon: IconName; label: string }> = {
  spirit: { icon: "shirt", label: "Spirit" },
  food: { icon: "food", label: "Food" },
  show: { icon: "sparkle", label: "Show" },
  sports: { icon: "trophy", label: "Game" },
  event: { icon: "flag", label: "Event" },
};

function dueText(deadline: string | null, today: string): string {
  if (!deadline) return "No deadline found · check the post";
  const days = daysBetween(today, deadline);
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  return `Due ${dayName(deadline, today)}`;
}

/** Leadership applications, shown at the top of Today so they aren't missed. */
export function ApplicationsBanner({ list, today, onOpen }: {
  list: Application[]; today: string; onOpen: (id: string) => void;
}) {
  if (!list.length) return null;
  return (
    <section className="apps-banner" aria-label="Leadership applications">
      <div className="apps-head">
        <span className="apps-icon"><Icon name="award" size={18} /></span>
        <b>{list.length === 1 ? "Applications open" : `${list.length} applications open`}</b>
      </div>
      {list.slice(0, 3).map((a) => {
        const soon = a.deadline !== null && daysBetween(today, a.deadline) <= 3;
        return (
          <button key={a.itemId} onClick={() => onOpen(a.itemId)}>
            <span className="apps-role">{a.role}</span>
            <span className="apps-title">{a.title}</span>
            <span className={cx("apps-due", soon && "is-soon")}>{dueText(a.deadline, today)}</span>
            <Icon name="chevronRight" size={15} />
          </button>
        );
      })}
    </section>
  );
}

/** The next two weeks on Trudeau's and the board's public calendars. */
export function useSchoolDates(today: string, lastSynced: number | null) {
  const [notice, setNotice] = useState("Loading school dates…");
  const [dates, setDates] = useState<SchoolEvent[]>([]);
  useEffect(() => {
    if (LOCAL) return;
    let live = true;
    setNotice("Loading school dates…");
    setDates([]);
    api.schoolEvents(today, addDays(today, 14))
      .then((found) => {
        if (!live) return;
        setNotice(found.stale ? "Saved dates may be out of date." : found.missing.length ? "Some calendars are unavailable." : "");
        setDates(joinRuns(found.events).filter((e) => e.end >= today && eventKind(e) !== "faith"));
      })
      .catch(() => { if (live) setNotice("Couldn’t load school dates."); });
    return () => { live = false; };
  }, [today, lastSynced]);
  return { dates, notice: LOCAL ? "" : notice };
}

function clock(value?: string | null) {
  const minutes = parseTime(value);
  return minutes === null ? value : formatTime(minutes);
}

function when(e: SchoolEvent, today: string): string {
  if (e.start <= today && e.end >= today) return e.end > today ? `Now · until ${shortDate(e.end)}` : "Today";
  return e.end > e.start ? `${shortDate(e.start)} – ${shortDate(e.end)}` : dayName(e.start, today);
}

/** Spirit days, food sales, shows and games this week, then the school calendar. */
export function AtSchool({ syncNotice, notice, list, today, minutes, dates, onOpen, onAll, onCalendar }: {
  syncNotice: string; notice: string; dates: SchoolEvent[];
  minutes: number;
  list: Happening[]; today: string; onOpen: (id: string) => void; onAll: () => void; onCalendar: (date: string) => void;
}) {
  const [bells, setBells] = useState(false);
  const current = isSchoolDay(today) ? bellNow(minutes).now : null;
  const days = [...new Set(list.map((h) => h.date))].slice(0, 4);
  return (
    <section className={cx("at-school", bells && "on-reverse")} aria-label={bells ? "Bell schedule" : "Happening at school"}>
      <button className="note-pin" onClick={() => setBells(!bells)}
        aria-label={bells ? "News: flip to campus news" : "Bells: flip to bell times"}>
        <span>{bells ? "News" : "Bells"}</span>
      </button>
      {bells ? <div className="note-bells">
        <h3>Bell times</h3>
        <ol>
          {BELLS.map((b, i) => <li key={b.name} aria-current={current === i ? "time" : undefined}>
            <b>{b.name}</b><span>{formatTime(b.start)} – {formatTime(b.end)}</span>
          </li>)}
        </ol>
      </div> : <>
        <div className="at-school-head">
          <h3>On campus</h3>
          {!LOCAL && <button className="text-btn" onClick={onAll}>All news <Icon name="arrow" size={13} /></button>}
        </div>
        {days.map((date) => (
          <div key={date} className="at-school-day">
            <small>{dayName(date, today)}</small>
            {list.filter((h) => h.date === date).map((h) => (
              <button key={h.key} className={`is-${h.kind}`} onClick={() => onOpen(h.itemId)}>
                <span className="at-school-icon" title={KIND[h.kind].label}><Icon name={KIND[h.kind].icon} size={15} /></span>
                <span className="at-school-text">
                  <b>{h.title}</b>
                  {(h.detail || h.time || h.place) && (
                    <small>{[h.kind === "spirit" ? h.detail : null, clock(h.time), h.place].filter(Boolean).join(" · ") || h.detail}</small>
                  )}
                </span>
              </button>
            ))}
          </div>
        ))}
        {dates.length > 0 && (
          <div className="at-school-day at-school-dates">
            <small>School calendar</small>
            {dates.slice(0, 3).map((e) => {
              const kind = eventKind(e);
              return (
                <button key={e.id} className={`is-cal-${kind}`} onClick={() => onCalendar(e.start < today ? today : e.start)}>
                  <span className="at-school-icon"><Icon name={kind === "noschool" ? "sun" : kind === "exam" ? "pencil" : "calendar"} size={15} /></span>
                  <span className="at-school-text">
                    <b>{e.title.replace(/\s*-\s*(no school|school holiday)/i, "")}</b>
                    <small>{when(e, today)}{e.time && " · " + clock(e.time)}{kind === "noschool" ? " · no school" : ""}</small>
                  </span>
                </button>
              );
            })}
          </div>
        )}
        <div role="status" className="at-school-empty">
          {LOCAL ? <>Live announcements and school dates are off in this preview. <button className="text-btn" onClick={onAll}>Explore opportunities →</button></> :
            <>{syncNotice || (!days.length ? "No announcements this week." : "")} {notice}</>}
        </div>
      </>}
    </section>
  );
}
