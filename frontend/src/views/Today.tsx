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
import { colorFor, week, type Load, type Slot } from "../lib/day";
import { buddyLine } from "../lib/buddy";
import type { View } from "../lib/routes";

interface Props {
  items: Item[];
  today: string;
  name: string;
  selectedId: string | null;
  welcome: { read: number; filtered: number } | null;
  onDismissWelcome: () => void;
  onOpen: (id: string) => void;
  onStatus: (id: string, status: Status) => void;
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
  items, today, name, selectedId, welcome, onDismissWelcome, onOpen, onStatus, onNavigate, onReviewFiltered,
  proposals, deciding, onDecide,
}: Props) {
  const days = useMemo(() => week(items, today), [items, today]);
  const [selected, setSelected] = useState(today);
  const now = useNowMinutes();
  const day = days.find((d) => d.date === selected) ?? days[0];
  const todaySlots = days[0].slots;
  const update = proposals[0];

  const comingUp = useMemo(
    () => days.slice(1).flatMap((d) => d.slots.filter((s) => !s.done).map((s) => ({ ...s, date: d.date }))).slice(0, 3),
    [days],
  );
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

  // Where the "now" line goes: before the first timed slot that hasn't started.
  const nowIndex = isToday ? day.slots.findIndex((s) => s.minutes !== null && s.minutes > now) : -1;
  const anyTimed = day.slots.some((s) => s.minutes !== null);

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

          {comingUp.length > 0 && (
            <section className="side-block">
              <h3 className="side-label">Coming up</h3>
              {comingUp.map((s) => {
                const diff = daysBetween(today, s.date);
                const range = s.kind === "event" ? timeRange(s.item) : null;
                return (
                  <button key={`${s.item.id}-${s.kind}`} className="soon" onClick={() => onOpen(s.item.id)}>
                    <span className="soon-dot" style={{ background: colorFor(s.item) }} />
                    <span className="soon-text">
                      <b>{presentTitle(s.item).title}</b>
                      <span>{s.kind === "deadline" ? "Due " : ""}{fromISO(s.date).toLocaleDateString("en-US", { weekday: "long" })}{range ? `, ${range}` : ""}</span>
                    </span>
                    <span className="soon-chip" style={{ background: colorFor(s.item) }}>{diff === 1 ? "Tomorrow" : `${diff} days`}</span>
                  </button>
                );
              })}
            </section>
          )}

          <section className="side-block">
            <h3 className="side-label">This week</h3>
            <div className="week-grid" role="listbox" aria-label="Pick a day">
              {days.map((d) => (
                <button key={d.date} role="option" aria-selected={selected === d.date}
                  aria-label={`${longDate(d.date)}: ${LOAD_LABEL[d.load]}`}
                  className={cx("wk", selected === d.date && "is-selected", d.date === today && "is-today")}
                  onClick={() => setSelected(d.date)}>
                  <span className="wk-dow">{fromISO(d.date).toLocaleDateString("en-US", { weekday: "short" })}</span>
                  <span className="wk-n mono">{fromISO(d.date).getDate()}</span>
                  <span className={`wk-load load-${d.load}`} />
                </button>
              ))}
            </div>
            <div className="wk-key">
              <span><i className="load-light" />Light</span>
              <span><i className="load-busy" />Busy</span>
              <span><i className="load-heavy" />Heavy</span>
            </div>
          </section>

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
            {isToday ? <span className="mono">Now · {formatTime(now)}</span>
              : <button className="text-btn" onClick={() => setSelected(today)}>Back to today</button>}
          </div>

          <ScheduleConflicts items={items} date={selected} onOpen={onOpen} />

          {total === 0 ? (
            <div className="tl-empty">
              <Axi mood="happy" size={64} />
              <div>
                <b>Nothing on {isToday ? "today" : word}.</b>
                <p>Free time! Nothing Axiom has read lands on this day.</p>
              </div>
            </div>
          ) : (
            <ol className="timeline">
              {day.slots.map((slot, i) => (
                <Row key={`${slot.item.id}-${slot.kind}`} slot={slot} showNow={i === nowIndex} now={now}
                  sameAsAbove={i > 0 && slotLabel(day.slots[i - 1]) === slotLabel(slot) && i !== nowIndex}
                  selected={selectedId === slot.item.id} onOpen={onOpen} onStatus={onStatus} />
              ))}
              {isToday && anyTimed && nowIndex === -1 && <li className="tl-now" aria-hidden="true"><span>{formatTime(now)}</span></li>}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}

/** The time column: a clock time, "Due", or "Any time". */
function slotLabel(slot: Slot): string {
  return slot.minutes !== null ? formatTime(slot.minutes) : slot.kind === "deadline" ? "Due" : "Any time";
}

function Row({ slot, showNow, now, selected, sameAsAbove, onOpen, onStatus }: {
  slot: Slot; showNow: boolean; now: number; selected: boolean; sameAsAbove: boolean;
  onOpen: (id: string) => void; onStatus: (id: string, status: Status) => void;
}) {
  const { item, kind, done } = slot;
  const { title, context } = presentTitle(item);
  const range = kind === "event" ? timeRange(item) : null;
  const label = sameAsAbove ? "" : slotLabel(slot);
  const sub = kind === "deadline" ? `Due · ${context}` : range ? `${context} · ${range}` : context;
  return (
    <>
      {showNow && <li className="tl-now" aria-hidden="true"><span>{formatTime(now)}</span></li>}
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
