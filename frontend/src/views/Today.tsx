import { useEffect, useMemo, useState } from "react";
import type { Item, Proposal, ReconcileAction, Status } from "../types";
import { Icon, type IconName } from "../components/Icon";
import { DayScene } from "../components/DayScene";
import { SchoolModel } from "../components/SchoolModel";
import "../styles/today.css";
import { ConflictCard } from "../components/ConflictCard";
import { ScheduleConflicts } from "../components/ScheduleConflicts";
import { ApplicationsBanner, AtSchool } from "../components/SchoolLife";
import { applications, happenings } from "../lib/schoolLife";
import { cx } from "../components/ui";
import { daysBetween, formatTime, fromISO, longDate } from "../lib/time";
import { endMinutes, isNoise, presentTitle } from "../lib/present";
import { buildRecap, weekStart } from "../lib/recap";
import { colorFor, week, type Load, type Slot, type WeekDay } from "../lib/day";
import { dayEntries, duration, ideasFor, type Gap, type Idea } from "../lib/dayview";
import { buddyLine } from "../lib/buddy";
import { byId, findPlace, type Place } from "../lib/school";
import type { View } from "../lib/routes";
import type { ComposerStart } from "../components/Composer";

interface Props {
  items: Item[];
  today: string;
  name: string;
  selectedId: string | null;
  welcome: { read: number; filtered: number } | null;
  onDismissWelcome: () => void;
  onOpen: (id: string) => void;
  onStatus: (id: string, status: Status) => void;
  onAdd: (start: ComposerStart) => void;
  onFocus: (id: string) => void;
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
  items, today, name, selectedId, welcome, onDismissWelcome, onOpen, onStatus, onAdd, onFocus, onNavigate, onSpace, onDirections, onReviewFiltered,
  proposals, deciding, onDecide,
}: Props) {
  const days = useMemo(() => week(items, today), [items, today]);
  const [picked, setSelected] = useState(today);
  const now = useNowMinutes();
  const [showGaps, setShowGaps] = useState(false);
  const day = days.find((d) => d.date === picked) ?? days[0];
  const selected = day.date;
  const todaySlots = days[0].slots;
  const update = proposals[0];

  const nextDeadline = useMemo(() => {
    for (const d of days.slice(1)) {
      const slot = d.slots.find((s) => s.kind === "deadline" && !s.done);
      if (slot) return { item: slot.item, date: d.date };
    }
    return null;
  }, [days]);

  const doneToday = todaySlots.filter((s) => s.done).length;
  const buddy = buddyLine({ today, openToday: todaySlots.length - doneToday, doneToday, updates: proposals.length, nextDeadline });

  const doneHere = day.slots.filter((s) => s.done).length;
  const total = day.slots.length;
  const filtered = items.filter(isNoise).length;
  const isToday = selected === today;
  const word = dayWord(selected, today);
  const dayLabel = word === "Today" || word === "Tomorrow" ? word.toLowerCase() : word;

  const ideas = useMemo(() => ideasFor(items, selected), [items, selected]);
  const entries = useMemo(() => dayEntries(day.slots, ideas, isToday ? now : null),
    [day.slots, ideas, isToday, now]);
  const hasGaps = day.slots.some(s => s.minutes !== null) && entries.some(e => e.kind === "free" && !e.idea);
  const visible = entries.filter(e => e.kind === "slot" || (e.kind === "free" && (e.idea || (hasGaps && showGaps))));
  const nextRoom = day.slots.filter(s => s.kind === "event" && !s.done && (!isToday || s.minutes === null || s.minutes >= now))
    .map(s => findPlace(s.item.location)).find(Boolean);
  const upcoming = days.filter(d => d.date > day.date)
    .flatMap(d => d.slots.filter(s => !s.done).map(slot => ({ slot, date: d.date })))
    .slice(0, 3);
  const recent = useMemo(() => {
    const scheduled = new Set(days.flatMap(d => d.slots.map(slot => slot.item.id)));
    return items.filter(item => !isNoise(item) && !item.merged_into && item.status !== "dismissed"
      && item.source !== "me" && !scheduled.has(item.id))
      .sort((a, b) => b.date_posted.localeCompare(a.date_posted)).slice(0, 3);
  }, [items, days]);
  const quietWeek = days.every(d => !d.slots.length);
  const soFar = useMemo(() => buildRecap(items, null, weekStart(today), today), [items, today]);
  // School life: leadership applications go on top; spirit days and events in the side column.
  const openApplications = useMemo(() => applications(items, today), [items, today]);
  const atSchool = useMemo(() => happenings(items, today), [items, today]);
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
        <DayScene mood={buddy.mood} />
        <div className="day-intro">
          <div className="stamp">{longDate(today)}</div>
          <h1>Hi{name ? ` ${name}` : " there"}!</h1>
          <p aria-live="polite">{quietWeek && !update ? "Pick a day to add a plan, or find your next classroom." : buddy.text}</p>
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
              <h2>My schedule</h2>
              {visible.length > 0 && <button className="add-btn" onClick={() => onAdd({ date: selected })} title="Add your own (n)">
                <Icon name="plus" size={16} />Add
              </button>}
            </div>
            <div className="week-strip" role="group" aria-label="Next seven days">
              {days.map(d => <WeekCard key={d.date} day={d} selected={day === d} onPick={() => setSelected(d.date)} />)}
            </div>
            {visible.length > 0 && <div className="agenda-date">
              <b>{word}</b>
              {total > 0 && <span>{doneHere} of {total} done</span>}
              {hasGaps && <button aria-pressed={showGaps} onClick={() => setShowGaps(!showGaps)}>
                {showGaps ? "Hide free time" : "Show free time"}
              </button>}
            </div>}

            <ScheduleConflicts items={items} date={selected} onOpen={onOpen} />

            {visible.length ? <ol className="timeline">
              {visible.map((entry, i) => {
                if (entry.kind === "now") return null;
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
              <span><Icon name="calendar" size={24} /></span>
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
          <AtSchool list={atSchool} today={today} onOpen={onOpen} onAll={() => onSpace("school")} onCalendar={() => onNavigate("calendar")} />
          <section className="campus">
            <button className="map-link" onClick={() => onDirections(nextRoom)}>
              <span className="campus-art">
                <SchoolModel preview floor={nextRoom?.floor ?? 1} angle={-27} to={nextRoom} />
              </span>
              <span className="campus-text">
                <span><b>School map</b><small>{nextRoom ? `Directions to ${nextRoom.name}` : "Find a room or plan a route"}</small></span>
                <Icon name="arrow" size={20} />
              </span>
            </button>
            {quietWeek && <div className="first-day">
              {firstDayStops.map(([id, hint, icon]) => (
                <button key={id} title={hint + " · From the main entrance"} onClick={() => onDirections(byId.get(id))}>
                  <Icon name={icon} size={16} />{id}
                </button>
              ))}
            </div>}
          </section>
          <button className="week-link study-link" onClick={() => onNavigate("focus")}>
            <span className="week-link-icon"><Icon name="timer" size={19}/></span>
            <span><b>Focus timer</b><span>Set up a study session</span></span>
            <Icon name="arrow" size={16}/>
          </button>
          {(!quietWeek || soFar.finished.length > 0) && <button className="week-link" onClick={() => onNavigate("recap")}>
            <span className="week-link-icon"><Icon name="sparkle" size={16} /></span>
            <span>
              <b>Your week so far</b>
              <span>
                {soFar.finished.length} finished
                {soFar.doneStreak > 1 ? ` · ${soFar.doneStreak} days in a row` : " · see your recap"}
              </span>
            </span>
            <Icon name="arrow" size={14} />
          </button>}

          <p className="today-foot">
            <button className="quiet-link" onClick={() => onNavigate("horizon")}>
              <Icon name="horizon" size={16} />Clubs and opportunities at Trudeau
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
  const sub = [context, end !== null && "Until " + formatTime(end), item.location].filter(Boolean).join(" · ");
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
              <span className="tl-sub">{sub}</span>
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

function WeekCard({ day, selected, onPick }: { day: WeekDay; selected: boolean; onPick: () => void }) {
  const date = fromISO(day.date);
  const summary = day.slots.map(s => presentTitle(s.item).title).join(", ");
  return (
    <button aria-pressed={selected} onClick={onPick} title={summary || "Free"}
      aria-label={`${longDate(day.date)}, ${LOAD_LABEL[day.load]}, ${day.slots.length} scheduled`}>
      {date.toLocaleDateString("en-US", { weekday: "short" })}
      <b>{date.getDate()}</b>
      <span>{day.slots.slice(0, 3).map(s => (
        <i key={s.item.id + s.kind} style={{ background: s.done ? "var(--jade)" : colorFor(s.item) }} />
      ))}</span>
    </button>
  );
}
