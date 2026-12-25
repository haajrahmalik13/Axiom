import { StudyPlanner } from "../components/StudyPlanner";
import { Sticker } from "../components/Sticker";
import { daylight, nextSky, type SkyLight } from "../lib/daylight";
import { bellCountdown, nextSchoolDay } from "../lib/schoolInfo";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Item, Proposal, ReconcileAction, Status, StudyBlock } from "../types";
import { Icon, type IconName } from "../components/Icon";
import { DayScene } from "../components/DayScene";

import "../styles/today.css";
import type { Progress } from "../lib/xp";
import { PlayerCard } from "../components/PlayerCard";
import { ConflictCard } from "../components/ConflictCard";
import { ScheduleConflicts } from "../components/ScheduleConflicts";
import { ApplicationsBanner, AtSchool, useSchoolDates } from "../components/SchoolLife";
import { applications, happenings } from "../lib/schoolLife";
import { cx } from "../components/ui";
import { api } from "../api";
import { entriesByDay, loadHidden, type GoogleEvent, type Entry as CalendarEntry } from "../lib/gcal";
import { addDays, daysBetween, formatTime, fromISO, longDate, shortDate } from "../lib/time";
import { conciseCourse, endMinutes, isNoise, kindOf, presentTitle } from "../lib/present";
import { colorFor, week, type Load, type Slot, type WeekDay } from "../lib/day";
import { calendarBlocks, nextToday, unfinishedWork, dayEntries, duration, ideasFor, schoolHours, type Gap, type Idea } from "../lib/dayview";
import { buddyLine } from "../lib/buddy";
import { oncePerTest } from "../lib/sessions";
import { useHoliday } from "../lib/holidays";
import { HolidayGreeting } from "../components/HolidayDecor";
import { byId, findPlace, type Place } from "../lib/school";
import type { View } from "../lib/routes";
import type { ComposerStart } from "../components/Composer";
import { LOCAL } from "../lib/mode";

interface Props {
  sky?: SkyLight;
  previewSky: (sky?: SkyLight) => void;
  progress: Progress;
  syncNotice: string;
  lastSynced: number | null;
  items: Item[];
  today: string;
  name: string;
  selectedId: string | null;
  welcome: { read: number; filtered: number } | null;
  onDismissWelcome: () => void;
  onOpen: (id: string) => void;
  onStatus: (id: string, status: Status) => void;
  onSavePlan: (blocks: StudyBlock[]) => Promise<void>;
  onAdd: (start: ComposerStart) => void;
  onFocus: (id: string) => void;
  onStudy: (course: string) => void;
  onCalendar: (date: string) => void;
  onDirections: (place?: Place) => void;
  onNavigate: (view: View) => void;
  onSpace: (id: string) => void;
  onReviewFiltered: () => void;
  proposals: Proposal[];
  deciding: string | null;
  onDecide: (proposal: Proposal, action: ReconcileAction) => void;
}

const LOAD_LABEL: Record<Load, string> = { free: "Free", light: "Light", busy: "Busy", heavy: "Heavy" };
const firstDayStops: [string, string, IconName][] = [
  ["Office", "Check in", "building"],
  ["Guidance", "Ask about classes", "heart"],
  ["Library", "Find a study spot", "map"],
  ["Cafeteria", "Meet for lunch", "clock"],
];


function useNowMinutes() {
  const read = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  const [now, setNow] = useState(read);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(read()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

function dayWord(date: string, today: string): string {
  const diff = daysBetween(today, date);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  return fromISO(date).toLocaleDateString("en-US", { weekday: "long" });
}

export function Today({
  onSavePlan, sky, previewSky, progress, lastSynced, syncNotice, items, today, name, selectedId, welcome, onDismissWelcome, onOpen, onStatus, onAdd, onFocus, onNavigate, onSpace, onDirections, onReviewFiltered,
  proposals, deciding, onDecide, onStudy, onCalendar,
}: Props) {
  const [planning, setPlanning] = useState(false);
  const days = useMemo(() => week(items, today), [items, today]);
  const [events, setEvents] = useState<GoogleEvent[]>([]);
  const [calendarState, setCalendarState] = useState<"loading" | "ready" | "unavailable">("loading");
  useEffect(() => {
    let active = true;
    if (LOCAL) { setCalendarState("ready"); return; }
    setCalendarState("loading");
    api.googleCalendar(today, addDays(today, 6), -new Date().getTimezoneOffset()).then(result => {
      if (!active) return;
      setEvents(result.status === "ok" ? result.events : []);
      setCalendarState(result.status === "ok" ? "ready" : "unavailable");
    }).catch(() => {
      if (!active) return;
      setCalendarState("unavailable");
      setEvents([]);
    });
    return () => { active = false; };
  }, [today, lastSynced]);
  const meetings = useMemo(() => entriesByDay([], events, loadHidden()), [events]);
  const late = useMemo(() => unfinishedWork(items, today), [items, today]);
  const overdue = useRef<HTMLDetailsElement>(null);
  const [picked, setSelected] = useState(today);
  const [review, setReview] = useState(false);
  useLayoutEffect(() => {
    if (!review) return;
    const section = overdue.current;
    if (section) {
      section.open = true;
      section.querySelector("summary")?.focus({ preventScroll: true });
      section.scrollIntoView({ block: "nearest" });
    }
    setReview(false);
  }, [review]);
  const now = useNowMinutes();
  const { holiday, also } = useHoliday();
  // Fireworks and lanterns look best after dark.
  const light = holiday?.night ? "evening" : daylight(now);
  const [showGaps, setShowGaps] = useState(false);
  const day = days.find((d) => d.date === picked) ?? days[0];
  const selected = day.date;
  const todaySlots = days[0].slots;
  const update = proposals[0];

  const doneToday = todaySlots.filter((s) => s.done).length;
  const buddy = buddyLine({ today, openToday: todaySlots.length - doneToday, doneToday, updates: proposals.length, nextDeadline: null });
  const appointments = meetings.get(selected) ?? [];
  const firstTask = todaySlots.find(s => !s.done && s.kind === "deadline");

  const doneHere = day.slots.filter(s => s.done).length;
  const filtered = items.filter(isNoise).length;
  const isToday = selected === today;
  const word = dayWord(selected, today);
  const dayLabel = word === "Today" || word === "Tomorrow" ? word.toLowerCase() : word;

  const ideas = useMemo(() => ideasFor(items, selected), [items, selected]);
  const { dates: schoolDates, notice } = useSchoolDates(today, lastSynced);
  const entries = dayEntries(day.slots, ideas, isToday ? now : null, schoolHours(selected, schoolDates),
    appointments, calendarBlocks(selected, appointments));
  const hasGaps = entries.some(e => e.kind === "free");
  const shown = (e: (typeof entries)[number]) => e.kind === "slot" || e.kind === "calendar" ||
    (e.kind === "free" && showGaps && calendarState !== "loading");
  // The "now" line only helps between timed rows.
  const timed = entries.some(e => (e.kind === "slot" && e.slot.minutes !== null) || (e.kind === "calendar" && e.entry.sort >= 0));
  // Finished work with no time sinks to the bottom, so what's still open leads.
  const finished = (e: (typeof entries)[number]) => e.kind === "slot" && e.slot.done && e.slot.minutes === null;
  const kept = entries.filter(e => shown(e) || (e.kind === "now" && timed));
  const visible = [...kept.filter(e => !finished(e)), ...kept.filter(finished)];
  const agendaIds = new Set(day.slots.map(s => s.item.id));
  for (const e of visible) if (e.kind === "free" && e.idea) agendaIds.add(e.idea.item.id);
  const nextRoom = todaySlots.filter(s => s.kind === "event" && !s.done && (s.minutes === null || s.minutes >= now))
    .map(s => findPlace(s.item.location)).find(Boolean);
  const upcoming = oncePerTest(days.filter(d => d.date > day.date)
    .flatMap(d => d.slots.filter(s => !s.done && !agendaIds.has(s.item.id)).map(slot => ({ slot, date: d.date }))), ({ slot }) => slot.item).slice(0, 3);
  const recent = useMemo(() => {
    const scheduled = new Set(days.flatMap(d => d.slots.map(slot => slot.item.id)));
    for (const { item } of late) scheduled.add(item.id);
    return items.filter(item => !isNoise(item) && !item.merged_into && item.status !== "dismissed"
      && item.source !== "me" && !scheduled.has(item.id))
      .sort((a, b) => b.date_posted.localeCompare(a.date_posted)).slice(0, 3);
  }, [items, days, late]);
  const quietWeek = days.every(d => !d.slots.length && !meetings.get(d.date)?.length) && !late.length;
  // School life: leadership applications go on top; spirit days and events in the side column.
  const openApplications = useMemo(() => applications(items, today), [items, today]);
  for (const { slot } of upcoming) agendaIds.add(slot.item.id);
  const atSchool = useMemo(() => happenings(items, today), [items, today]).filter(h => !agendaIds.has(h.itemId));
  const count = todaySlots.filter(s => !s.done && s.kind === "deadline").length;
  const todayEvents = todaySlots.filter(s => !s.done && s.kind === "event");
  const todayMeetings = meetings.get(today) ?? [];
  const eventCount = todayEvents.length + todayMeetings.length;
  const next = nextToday(todayEvents, todayMeetings, now);
  const priority = next ? next.item : firstTask?.item;
  const headline = priority ? presentTitle(priority).title : next?.title;
  const bell = bellCountdown(today, now);
  const back = useMemo(() => nextSchoolDay(today), [today]);
  const summary = [
    count && `${count} due${eventCount ? "" : " today"}`,
    eventCount && `${eventCount} event${eventCount === 1 ? "" : "s"} today`,
    late.length && `${late.length} overdue`,
  ].filter(Boolean).join(" · ");
  return (
    <div className="view today-v">
      {welcome && (
        <div className="welcome">
          <div className="welcome-flow">
            <div><b className="mono">{welcome.read}</b><span>messages read</span></div>
            <Icon name="arrow" size={16} />
            <div><b className="mono">{welcome.filtered}</b><span>filtered out</span></div>
            <Icon name="arrow" size={16} />
            <div className="is-hero"><b className="mono">{welcome.read - welcome.filtered}</b><span>kept for you</span></div>
          </div>
          <p>You're connected. Press Sync any time to check for new posts and email.</p>
          <button className="icon-btn" onClick={onDismissWelcome} title="Close"><Icon name="x" size={16} /></button>
        </div>
      )}

      <header className="day-header">
        <DayScene holiday={holiday} light={sky ?? light} onFly={() => previewSky(nextSky(light, sky))} destination={nextRoom?.name} onMap={() => onDirections(nextRoom)} />
        <div className="day-intro">
          <div className="day-dateline">
            <button className="day-date" onClick={() => onCalendar(today)} title="Open calendar">
              {longDate(today)}
            </button>
            {bell && <button className="day-bell" onClick={() => onNavigate("school")} title="School bell schedule">
              <Icon name="bell" size={15}/>{bell}
            </button>}
          </div>
          {holiday && <HolidayGreeting holiday={holiday} also={also} />}
          <h1 style={{ "--letters": Array.from(name || "there").length + 5 } as React.CSSProperties}>
            Hey, <span>{name.trim() || "there"}!</span>
          </h1>
          <p aria-live="polite">{update ? buddy.text : summary || (back && back !== today ? `Back to class ${back === addDays(today, 1) ? "tomorrow" : shortDate(back)}.` : late.length ? "Nothing scheduled today." : quietWeek ? "A clear week ahead." : buddy.text)}</p>
          <div className="day-choices">
            {headline ? <button className="day-headline" onClick={() => priority ? onOpen(priority.id) : onCalendar(today)}>
              <b>{next ? formatTime(next.minutes) : "Due today"}</b>
              <span>{headline}</span><Icon name="arrow" size={17}/>
            </button> : late.length ? <button className="day-headline" onClick={() => {
              setSelected(today);
              setReview(true);
            }}><Icon name="clock" size={18}/>Review overdue work<Icon name="arrow" size={16}/></button>
            : <button className="day-headline" onClick={() => onAdd({date:today})}><Icon name="plus" size={18}/>Plan my day</button>}
            {firstTask?.item.course
              ? <button className="day-quick" onClick={() => onStudy(firstTask.item.course!)}><Icon name="book" size={18}/>Study</button>
              : <button className="day-quick" onClick={() => firstTask ? onFocus(firstTask.item.id) : onNavigate("focus")}><Icon name="timer" size={18}/>Focus</button>}
          </div>
        </div>
      </header>

      <div className="today-layout">
        <div className="day-plan">
          <ApplicationsBanner list={openApplications} today={today} onOpen={onOpen} />
          {update && (
            <div className="today-update">
              <ConflictCard proposal={update} today={today} busy={deciding === update.id}
                onDecide={(action) => onDecide(update, action)} onOpen={onOpen} />
              {proposals.length > 1 && (
                <button className="text-btn" onClick={() => onNavigate("reconcile")}>
                  {proposals.length - 1} more {proposals.length === 2 ? "update" : "updates"} to check <Icon name="arrow" size={13} />
                </button>
              )}
            </div>
          )}

          <section className="day-agenda" aria-label="Schedule">
            <div className="tl-head">
              <h2><Sticker page="calendar" />My week</h2>
              <button className="plan-launch" aria-haspopup="dialog" onClick={() => setPlanning(true)}>
                <Icon name="book" size={17} /><span>Plan study time</span>
              </button>
              {planning && <StudyPlanner items={items} today={today} now={now} events={events}
                school={schoolDates} calendarState={calendarState} onSave={onSavePlan}
                onClose={() => setPlanning(false)} onFocus={onFocus}
                onAdd={() => onAdd({ date: addDays(today, 1) })} />}
              {visible.length > 0 && <button className="add-btn" onClick={() => onAdd({ date: selected })} title="Add your own (n)">
                <Icon name="plus" size={16} />Add
              </button>}
            </div>
            <div className="week-strip" role="group" aria-label="Next seven days">
              {days.map(d => <WeekCard key={d.date} day={d} events={meetings.get(d.date) ?? []} selected={day === d} onPick={() => setSelected(d.date)} />)}
            </div>
            <div className="agenda-date">
              <b>{word}</b>
              {day.slots.length > 0 && <span className="day-tally" aria-live="polite">
                <progress max={day.slots.length} value={doneHere} aria-label="Day progress" />
                {doneHere === day.slots.length ? "All done!" : `${doneHere}/${day.slots.length} done`}
              </span>}
              {hasGaps && calendarState !== "loading" && <button aria-pressed={showGaps} onClick={() => setShowGaps(!showGaps)}>
                {showGaps ? "Hide free time" : "Show free time"}
              </button>}
            </div>
            {isToday && !!late.length && <details className="day-late" ref={overdue} open={late.length <= 3}>
              <summary><Icon name="clock" size={16} />Overdue<span>{late.length}</span></summary>
              {late.map(({ item, date }) => <div key={item.id}>
                <button onClick={() => onOpen(item.id)}><small>{lateBy(date, today)}</small>{presentTitle(item).title}</button>
                <button aria-label={`Mark ${presentTitle(item).title} as done`} onClick={() => onStatus(item.id, "done")}><Icon name="check"/></button>
              </div>)}
            </details>}
            {showGaps && calendarState === "unavailable" && <button className="calendar-warning" onClick={() => onCalendar(selected)}>Google Calendar unavailable. Check your calendar <Icon name="arrow" size={14}/></button>}

            <ScheduleConflicts items={items} date={selected} onOpen={onOpen} />

            {visible.length ? <ol className="timeline">
              {visible.map((entry, i) => {
                if (entry.kind === "now") return <li key="now" className="tl-now" aria-label={`Now, ${formatTime(now)}`}>
                  <span className="tl-time mono">{formatTime(now)}</span>
                  <span className="tl-now-line"><b>Now</b></span>
                </li>;
                if (entry.kind === "calendar") {
                  const { key, event, title, when, color } = entry.entry;
                  return <li key={key} className="tl-row" style={{ "--c": color ?? "var(--iris)" } as React.CSSProperties}>
                    <span className="tl-time mono">{entry.entry.sort >= 0 ? formatTime(entry.entry.sort) : when ?? "All day"}</span>
                    <span className="tl-dot" aria-hidden="true"/>
                    <div className="tl-card">
                      <button className="tl-open" onClick={() => onCalendar(selected)}>
                        <span className="tl-bar" aria-hidden="true"/>
                        <span className="tl-text"><span className="tl-title">{title}</span>
                          <span className="tl-sub">
                            <span className="tl-tag tag-event">{event?.calendar || "Calendar"}</span>
                            {when?.includes(" – ") && <span className="tl-fact"><Icon name="clock" size={13}/>Until {when.split(" – ")[1]}</span>}
                            {event?.location && <span className="tl-fact"><Icon name="pin" size={13}/>{event.location}</span>}
                          </span>
                        </span>
                        <Icon name="calendar" size={18}/>
                      </button>
                    </div>
                  </li>;
                }
                if (entry.kind === "free") {
                  return <FreeRow key={`free-${entry.gap.start}`} gap={entry.gap} idea={entry.idea} today={today}
                    onOpen={onOpen} onFocus={onFocus}
                    onPlan={() => onAdd({ date: selected, start: hhmm(entry.gap.start) })} />;
                }
                const prev = visible[i - 1];
                return (
                  <Row key={`${entry.slot.item.id}-${entry.slot.kind}`} slot={entry.slot}
                    sameAsAbove={prev?.kind === "slot" && slotLabel(prev.slot) === slotLabel(entry.slot)}
                    selected={selectedId === entry.slot.item.id} onOpen={onOpen} onStatus={onStatus} />
                );
              })}
            </ol> : <div className="blank-day">
              <svg className="free-books" viewBox="0 0 120 81" aria-hidden="true">
                <ellipse cx="60" cy="72" rx="56" ry="7" fill="#0c0b19"/>
                <g transform="rotate(-5 60 62)">
                  <path d="M105 53H22Q8 53 9 64Q10 73 22 73H105" fill="#a496ff" stroke="#7464d2" strokeWidth="2"/>
                  <path d="M101 57H34Q25 57 25 64Q25 69 34 69H101Q97 64 101 57" fill="#ffe6c6"/>
                  <path d="M34 63H99M46 66H98" stroke="#c4967f"/>
                  <path d="M39 60L40 78L46 74L51 78L50 60" fill="#ff8478"/>
                </g>
                <path d="M20 35H93Q107 35 107 44T95 54H19Z" fill="#60c6ba"/>
                <path d="M24 39H88Q94 39 94 45T87 51H25Q29 45 24 39" fill="#ffefd5"/>
                <path d="M25 42H83M28 46H77" stroke="#dcb49a"/>
                <g transform="rotate(-12 28 27)">
                  <path d="M8 26L25 21H104Q111 21 111 26Q111 31 104 31H25Z" fill="#ffc269"/>
                  <path d="M8 26L25 21V31Z" fill="#ffebd3"/>
                  <path d="M8 26L14 24V28Z" fill="#8d7799"/>
                  <path d="M96 21H106A5 5 0 0 1 106 31H96Z" fill="#fa7787"/>
                  <path d="M25 27H94" stroke="#dd8838" strokeWidth="2"/>
                  <path d="M92 20H98V32H92Z" fill="#cbc6dc"/>
                </g>
              </svg>
              <div>
                <b>No plans for {dayLabel}</b>
                <button onClick={() => onAdd({ date: selected })}>Add a task or event <Icon name="arrow" size={14} /></button>
              </div>
            </div>}
          </section>

          {upcoming.length > 0 && <section className="next-days">
            <h3>Coming up</h3>
            {upcoming.map(({ slot, date }) => (
              <button key={slot.item.id + slot.kind + date} onClick={() => onOpen(slot.item.id)}>
                <span>{dayWord(date, today)}</span>
                <i style={{ background: colorFor(slot.item) }} />
                <b>{presentTitle(slot.item).title}</b>
                <span>{slotLabel(slot)}</span>
                <Icon name="chevronRight" size={15} />
              </button>
            ))}
          </section>}
          {!upcoming.length && recent.length > 0 && <section className="day-recent">
            <div><h3>Latest messages</h3><button className="text-btn" onClick={() => onNavigate("inbox")}>Inbox <Icon name="arrow" size={14} /></button></div>
            {recent.map(item => <button key={item.id} onClick={() => onOpen(item.id)}>
              <i style={{ background: colorFor(item) }} />
              <span><b>{presentTitle(item).title}</b><small>{presentTitle(item).context}</small></span>
              <Icon name="chevronRight" size={15} />
            </button>)}
          </section>}
        </div>

        <aside className="day-tools" aria-label="Student tools">
          <AtSchool notice={notice} syncNotice={syncNotice} minutes={now} list={atSchool} dates={schoolDates} today={today} onOpen={onOpen} onAll={() => LOCAL ? onNavigate("horizon") : onSpace("school")} onCalendar={onCalendar} />
          <PlayerCard progress={progress} onRecap={() => onNavigate("recap")} />
          <section className="campus">
            <details className="campus-guide" open={quietWeek || undefined}>
              <summary>New to PETHS? Start here</summary>
              <p>Rooms in the 100s are on floor 1. For the 200s, head upstairs. Pick a stop for directions from the main entrance.</p>
              <div className="first-day">
              {firstDayStops.map(([id, hint, icon]) => (
                <button key={id} title={hint + " · From the main entrance"} onClick={() => onDirections(byId.get(id))}>
                  <Icon name={icon} size={16} />{id}
                </button>
              ))}
              </div>
            </details>
          </section>

          <p className="today-foot">
            <button className="quiet-link" onClick={() => onNavigate("horizon")}>
              <Icon name="horizon" size={16} />{LOCAL ? "Explore opportunities" : "Clubs and opportunities at Trudeau"}
            </button>
            {filtered > 0 && (
              <button className="quiet-link" onClick={onReviewFiltered}>
                <Icon name="shield" size={14} />{filtered} messages filtered out
              </button>
            )}
          </p>
        </aside>
      </div>
    </div>
  );
}

/** The time column: a clock time, "Due", or "Any time". */
function slotLabel(slot: Slot): string {
  return slot.minutes !== null ? formatTime(slot.minutes) : slot.kind === "deadline" ? "Due" : "Any time";
}

function Row({ slot, selected, sameAsAbove, onOpen, onStatus }: {
  slot: Slot; selected: boolean; sameAsAbove: boolean;
  onOpen: (id: string) => void; onStatus: (id: string, status: Status) => void;
}) {
  const { item, kind, done } = slot;
  const { title, context } = presentTitle(item);
  const end = kind === "event" ? endMinutes(item) : null;
  const label = sameAsAbove ? "" : slotLabel(slot);
  const kind_ = kindOf(item);
  const from = kind_.tone === "mine" ? "" : item.source === "classroom" ? conciseCourse(context) : context;
  return (
    <>
      <li className={cx("tl-row", done && "is-done", selected && "is-selected")} style={{ "--c": colorFor(item) } as React.CSSProperties}>
        <span className="tl-time mono">{label}</span>
        <span className="tl-dot" aria-hidden="true" />
        <div className="tl-card">
          <button className="tl-open" onClick={() => onOpen(item.id)}>
            <span className="tl-bar" aria-hidden="true" />
            <span className="tl-text">
              <span className="tl-title">{title}</span>
              <span className="tl-sub">
                {!(LOCAL && kind_.tone === "mine") && <span className={`tl-tag tag-${kind_.tone}`}>{kind_.label}</span>}
                {from && <span className="tl-fact">{from}</span>}
                {end !== null && <span className="tl-fact"><Icon name="clock" size={13} />Until {formatTime(end)}</span>}
                {item.location && <span className="tl-fact"><Icon name="pin" size={13} />{item.location}</span>}
              </span>
            </span>
          </button>
          <button className="tl-check" aria-pressed={done} aria-label={done ? `Mark ${title} as not done` : `Mark ${title} as done`}
            onClick={() => onStatus(item.id, done ? "open" : "done")}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
          </button>
        </div>
      </li>
    </>
  );
}


/** "Due yesterday", "Due Mon", "Due Dec 2". */
function lateBy(date: string, today: string): string {
  const diff = daysBetween(date, today);
  if (diff === 1) return "Due yesterday";
  if (diff < 7) return `Due ${fromISO(date).toLocaleDateString("en-US", { weekday: "short" })}`;
  return `Due ${shortDate(date)}`;
}

function dueWord(date: string, today: string): string {
  const diff = daysBetween(today, date);
  if (diff === 1) return "tomorrow";
  if (diff < 7) return fromISO(date).toLocaleDateString("en-US", { weekday: "long" });
  return fromISO(date).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** A stretch with nothing on it, and (if there is one) something worth starting early. */
function hhmm(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

function FreeRow({ gap, idea, today, onOpen, onFocus, onPlan }: {
  gap: Gap; idea: Idea | null; today: string;
  onOpen: (id: string) => void; onFocus: (id: string) => void; onPlan: () => void;
}) {
  return (
    <li className="tl-row tl-free">
      <span className="tl-time mono">{formatTime(gap.start)}</span>
      <span className="tl-dot" aria-hidden="true" />
      <div className="free-card">
        <div className="free-head">
          <b>Free · {duration(gap.end - gap.start)}</b>
          <span className="mono">until {formatTime(gap.end)}</span>
          <button className="free-plan" onClick={onPlan} aria-label={`Plan something at ${formatTime(gap.start)}`}><Icon name="plus" size={13} />Plan</button>
        </div>
        {idea && (
          <div className="free-idea-row">
            <button className="free-idea" onClick={() => onOpen(idea.item.id)}>
              <Icon name="sparkle" size={14} />
              <span>Get ahead on <b>{presentTitle(idea.item).title}</b>, due {dueWord(idea.due, today)}</span>
              <Icon name="arrow" size={14} />
            </button>
            <button className="free-focus" onClick={() => onFocus(idea.item.id)} title="Start a focus session on this">
              <Icon name="timer" size={15} />Focus
            </button>
          </div>
        )}
      </div>
    </li>
  );
}

function WeekCard({ day, events, selected, onPick }: { day: WeekDay; events: CalendarEntry[]; selected: boolean; onPick: () => void }) {
  const date = fromISO(day.date);
  const summary = [...day.slots.map(s => presentTitle(s.item).title), ...events.map(e => e.title)].join(", ");
  return (
    <button aria-pressed={selected} onClick={onPick} title={summary || "Free"}
      aria-label={`${date.toLocaleDateString("en-US", { weekday: "short" })} ${date.getDate()}, ${longDate(day.date)}, ${events.length ? "Calendar" : LOAD_LABEL[day.load]}, ${day.slots.length + events.length} scheduled`}>
      {date.toLocaleDateString("en-US", { weekday: "short" })}{" "}
      <b>{date.getDate()}</b>
      <span>{day.slots.slice(0, 3).map(s => (
        <i key={s.item.id + s.kind} style={{ background: s.done ? "var(--jade)" : colorFor(s.item) }} />
      ))}{events.slice(0, Math.max(0, 3 - day.slots.length)).map(e => <i key={e.key} style={{background: e.color ?? "var(--iris)"}}/>)}</span>
    </button>
  );
}
