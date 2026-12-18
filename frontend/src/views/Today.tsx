import { useEffect, useMemo, useState } from "react";
import type { Item, Proposal, ReconcileAction, Status } from "../types";
import { Icon } from "../components/Icon";
import { Axi } from "../components/Axi";
import { ConflictCard } from "../components/ConflictCard";
import { ScheduleConflicts } from "../components/ScheduleConflicts";
import { cx } from "../components/ui";
import { daysBetween, formatTime, fromISO, longDate } from "../lib/time";
import { isNoise, presentTitle, timeRange } from "../lib/present";
import { buildHorizon } from "../lib/horizon";
import { buildRecap, weekStart } from "../lib/recap";
import { colorFor, week, type Load, type Slot, type WeekDay } from "../lib/day";
import { dayEntries, duration, ideasFor, type Gap, type Idea } from "../lib/dayview";
import { buddyLine } from "../lib/buddy";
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
  onNavigate: (view: View) => void;
  onReviewFiltered: () => void;
  proposals: Proposal[];
  deciding: string | null;
  onDecide: (proposal: Proposal, action: ReconcileAction) => void;
}

const LOAD_LABEL: Record<Load, string> = { free: "Free", light: "Light", busy: "Busy", heavy: "Heavy" };
const RING = 2 * Math.PI * 52;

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

/**
 * Today: Axi and the shape of your week on the left, the selected day's
 * timeline on the right. Tapping the circle on a row marks it done.
 */
export function Today({
  items, today, name, selectedId, welcome, onDismissWelcome, onOpen, onStatus, onAdd, onFocus, onNavigate, onReviewFiltered,
  proposals, deciding, onDecide,
}: Props) {
  const days = useMemo(() => week(items, today), [items, today]);
  const [selected, setSelected] = useState(today);
  const now = useNowMinutes();
  const day = days.find((d) => d.date === selected) ?? days[0];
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
  const openOpportunities = useMemo(() => buildHorizon(items, today).filter((o) => o.state === "open").length, [items, today]);
  const filtered = items.filter(isNoise).length;
  const isToday = selected === today;
  const word = dayWord(selected, today);

  const ideas = useMemo(() => (selected >= today ? ideasFor(items, selected) : []), [items, selected, today]);
  const entries = useMemo(
    () => (selected >= today ? dayEntries(day.slots, ideas, isToday ? now : null) : dayEntries(day.slots, [], null).filter((e) => e.kind === "slot")),
    [day.slots, ideas, isToday, now, selected, today],
  );
  const open = days.flatMap((d) => d.slots.filter((s) => !s.done));
  const soFar = useMemo(() => buildRecap(items, null, weekStart(today), today), [items, today]);
  const glance = {
    deadlines: open.filter((s) => s.kind === "deadline").length,
    events: open.filter((s) => s.kind === "event").length,
    freeDays: days.filter((d) => d.load === "free").length,
  };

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

      <div className="today-layout">
        <aside className="today-left">
          <header>
            <div className="stamp">{longDate(today)}</div>
            <h1 className="today-hello">Hi{name ? ` ${name}` : ""}.<br /><span>Here's your day.</span></h1>
          </header>

          <div className="buddy">
            <Axi mood={buddy.mood} size={84} />
            <p className="bubble" aria-live="polite">{buddy.text}</p>
          </div>

          {total > 0 && (
            <div className="ring-card">
              <svg width="92" height="92" viewBox="0 0 140 140" aria-hidden="true">
                <circle cx="70" cy="70" r="52" className="ring-track" />
                <circle cx="70" cy="70" r="52" className="ring-fill"
                  strokeDasharray={RING} strokeDashoffset={RING * (1 - doneHere / total)} transform="rotate(-90 70 70)" />
              </svg>
              <div>
                <b className="ring-count mono">{doneHere} of {total}</b>
                <span>{isToday ? "done today" : word === "Tomorrow" ? "done tomorrow" : `done on ${word}`}</span>
              </div>
            </div>
          )}

          <section className="glance" aria-label="The next seven days">
            <h3 className="side-label">Next 7 days</h3>
            <div className="glance-row">
              <div><b className="mono" style={{ color: "var(--amber)" }}>{glance.deadlines}</b><span>{glance.deadlines === 1 ? "deadline" : "deadlines"}</span></div>
              <div><b className="mono" style={{ color: "var(--iris)" }}>{glance.events}</b><span>{glance.events === 1 ? "event" : "events"}</span></div>
              <div><b className="mono" style={{ color: "var(--jade)" }}>{glance.freeDays}</b><span>{glance.freeDays === 1 ? "free day" : "free days"}</span></div>
            </div>
          </section>

          <button className="week-link" onClick={() => onNavigate("recap")}>
            <span className="week-link-icon"><Icon name="sparkle" size={16} /></span>
            <span>
              <b>Your week so far</b>
              <span>
                {soFar.finished.length} finished
                {soFar.doneStreak > 1 ? ` · ${soFar.doneStreak} days in a row` : " · see your recap"}
              </span>
            </span>
            <Icon name="arrow" size={14} />
          </button>

          <p className="today-foot">
            {openOpportunities > 0 && (
              <button className="quiet-link" onClick={() => onNavigate("horizon")}>
                <Icon name="horizon" size={14} />{openOpportunities} open {openOpportunities === 1 ? "opportunity" : "opportunities"}
              </button>
            )}
            {filtered > 0 && (
              <button className="quiet-link" onClick={onReviewFiltered}>
                <Icon name="shield" size={14} />{filtered} messages filtered out
              </button>
            )}
          </p>
        </aside>

        <section className="today-right">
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

          <div className="tl-head">
            <h2>{isToday ? "Today's timeline" : `${word}'s timeline`}</h2>
            <div className="tl-head-right">
              {isToday ? <span className="mono">Now · {formatTime(now)}</span>
                : <button className="text-btn" onClick={() => setSelected(today)}>Back to today</button>}
              <button className="add-btn" onClick={() => onAdd({ date: selected })} title="Add your own (n)">
                <Icon name="plus" size={16} />Add
              </button>
            </div>
          </div>

          <ScheduleConflicts items={items} date={selected} onOpen={onOpen} />

          <ol className="timeline">
            {entries.map((entry, i) => {
              if (entry.kind === "now") return <li key="now" className="tl-now" aria-hidden="true"><span>{formatTime(now)}</span></li>;
              if (entry.kind === "free") {
                return <FreeRow key={`free-${entry.gap.start}`} gap={entry.gap} idea={entry.idea} today={today}
                  anyIdeas={ideas.length > 0} onOpen={onOpen} onFocus={onFocus}
                  onPlan={() => onAdd({ date: selected, start: hhmm(entry.gap.start) })} />;
              }
              const prev = entries[i - 1];
              return (
                <Row key={`${entry.slot.item.id}-${entry.slot.kind}`} slot={entry.slot}
                  sameAsAbove={prev?.kind === "slot" && slotLabel(prev.slot) === slotLabel(entry.slot)}
                  selected={selectedId === entry.slot.item.id} onOpen={onOpen} onStatus={onStatus} />
              );
            })}
            {entries.length === 0 && (
              <li className="tl-empty">
                <Axi mood="happy" size={56} />
                <div><b>Nothing happened on {word}.</b><p>Axiom didn't find anything dated this day.</p></div>
              </li>
            )}
          </ol>

          <section className="week-cards" aria-label="The rest of your week">
            <h3 className="side-label">The rest of your week</h3>
            <div className="wc-grid">
              {days.slice(1).map((d) => (
                <WeekCard key={d.date} day={d} selected={selected === d.date} onPick={() => setSelected(selected === d.date ? today : d.date)} />
              ))}
            </div>
          </section>
        </section>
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
  const range = kind === "event" ? timeRange(item) : null;
  const label = sameAsAbove ? "" : slotLabel(slot);
  const sub = kind === "deadline" ? `Due · ${context}` : range ? `${context} · ${range}` : context;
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

function FreeRow({ gap, idea, today, anyIdeas, onOpen, onFocus, onPlan }: {
  gap: Gap; idea: Idea | null; today: string; anyIdeas: boolean;
  onOpen: (id: string) => void; onFocus: (id: string) => void; onPlan: () => void;
}) {
  return (
    <li className="tl-row tl-free">
      <span className="tl-time mono">{formatTime(gap.start)}</span>
      <span className="tl-dot" aria-hidden="true" />
      <div className="free-card">
        <div className="free-head">
          <b>Free · {duration(gap.end - gap.start)}</b>
          <span className="mono">{formatTime(gap.start)} – {formatTime(gap.end)}</span>
          <button className="free-plan" onClick={onPlan}><Icon name="plus" size={13} />Plan something</button>
        </div>
        {idea ? (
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
        ) : (
          <p className="free-none">{anyIdeas ? "Yours to use." : "Nothing due in the next two weeks. This time is yours."}</p>
        )}
      </div>
    </li>
  );
}

const MAX_CHIPS = 3;

/** One upcoming day: how busy it is and what's on it. Tap to see its timeline. */
function WeekCard({ day, selected, onPick }: { day: WeekDay; selected: boolean; onPick: () => void }) {
  const date = fromISO(day.date);
  const shown = day.slots.slice(0, MAX_CHIPS);
  return (
    <button className={cx("wc", selected && "is-selected")} onClick={onPick} aria-pressed={selected}
      aria-label={`${longDate(day.date)}: ${LOAD_LABEL[day.load]}`}>
      <span className="wc-head">
        <span className="wc-dow">{date.toLocaleDateString("en-US", { weekday: "short" })}</span>
        <span className="wc-n mono">{date.getDate()}</span>
        <span className={`wc-load load-${day.load}`}>{LOAD_LABEL[day.load]}</span>
      </span>
      {shown.length ? (
        <span className="wc-chips">
          {shown.map((s) => (
            <span key={`${s.item.id}-${s.kind}`} className={cx("wc-chip", s.done && "is-done")} style={{ "--c": colorFor(s.item) } as React.CSSProperties}>
              {s.kind === "deadline" && <em>Due</em>}{presentTitle(s.item).title}
            </span>
          ))}
          {day.slots.length > MAX_CHIPS && <span className="wc-more">+{day.slots.length - MAX_CHIPS} more</span>}
        </span>
      ) : (
        <span className="wc-empty">Nothing yet</span>
      )}
    </button>
  );
}
