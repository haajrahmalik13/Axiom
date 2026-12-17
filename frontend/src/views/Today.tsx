import { useMemo, useState } from "react";
import type { Item, Proposal, ReconcileAction } from "../types";
import { Icon } from "../components/Icon";
import { ConflictCard } from "../components/ConflictCard";
import { ScheduleConflicts } from "../components/ScheduleConflicts";
import { Empty, ItemLine, SourceGlyph, cx } from "../components/ui";
import { daysBetween, fromISO, greeting, longDate, shortDate } from "../lib/time";
import { isNoise, presentTitle, timeRange } from "../lib/present";
import { nextUp, reasonsFor, workload, type DayLoad } from "../lib/reasons";
import { buildHorizon } from "../lib/horizon";
import type { View } from "../lib/routes";

const SPAN = 7;
const MAX_BLOCKS = 5;

interface Props {
  items: Item[];
  today: string;
  name: string;
  selectedId: string | null;
  welcome: { read: number; filtered: number } | null;
  onDismissWelcome: () => void;
  onOpen: (id: string) => void;
  onNavigate: (view: View) => void;
  onReviewFiltered: () => void;
  proposals: Proposal[];
  deciding: string | null;
  onDecide: (proposal: Proposal, action: ReconcileAction) => void;
}

function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

/**
 * Today answers one question: what do I need to do next?
 * Everything else (every message, every opportunity, every filtered email)
 * has its own page, so it's only linked from here, never repeated.
 */
export function Today({
  items, today, name, selectedId, welcome, onDismissWelcome, onOpen, onNavigate, onReviewFiltered,
  proposals, deciding, onDecide,
}: Props) {
  const days = useMemo(() => workload(items, today, SPAN), [items, today]);
  const [selectedDay, setSelectedDay] = useState(today);
  // An item waiting in an update is already shown in the update card, with
  // the question of its date still open, so Next up moves on to the next task.
  const inReview = useMemo(() => new Set(proposals.flatMap((p) => [p.older.item_id, p.newer.item_id])), [proposals]);
  const next = useMemo(() => nextUp(items.filter((i) => !inReview.has(i.id)), today), [items, today, inReview]);
  const openOpportunities = useMemo(() => buildHorizon(items, today).filter((o) => o.state === "open").length, [items, today]);

  const countOn = (day: DayLoad) => new Set([...day.deadlines, ...day.events].map((i) => i.id)).size;
  const todayCount = countOn(days[0]);
  const weekCount = new Set(days.slice(1).flatMap((d) => [...d.deadlines, ...d.events]).map((i) => i.id)).size;
  const filtered = items.filter(isNoise).length;
  const selected = days.find((d) => d.date === selectedDay) ?? days[0];
  const update = proposals[0];

  const date = fromISO(today).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

  return (
    <div className="view today">
      <header className="view-head">
        <div className="stamp">{date.toUpperCase()}</div>
        <h1 className="display">{greeting()}{name ? `, ${name}` : ""}.</h1>
        <p className="briefing">
          {todayCount ? <><b>{plural(todayCount, "thing")}</b> today</> : <>Nothing due today</>}
          {weekCount ? <>, <b>{weekCount} more</b> this week.</> : <>, and the week is clear.</>}
        </p>
      </header>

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

      <div className="today-flow">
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

        {next ? <NextUp item={next} today={today} onOpen={onOpen} /> : !update && (
          <div className="card next-up is-clear">
            <div className="card-label">Next up</div>
            <h2>Nothing's waiting on you.</h2>
            <p className="muted">No upcoming schoolwork or deadlines in what Axiom has read.</p>
          </div>
        )}

        <section className="card week">
          <div className="card-head">
            <div className="card-label">This week</div>
            <button className="text-btn" onClick={() => onNavigate("calendar")}>Calendar <Icon name="arrow" size={13} /></button>
          </div>
          <WeekStrip days={days} today={today} selected={selected.date} onSelect={setSelectedDay} />
          <ScheduleConflicts items={items} date={selected.date} onOpen={onOpen} />
          <DayAgenda day={selected} today={today} selectedId={selectedId} onOpen={onOpen} skip={next?.id} />
        </section>

        <p className="today-foot">
          {openOpportunities > 0 && (
            <button className="quiet-link" onClick={() => onNavigate("horizon")}>
              <Icon name="horizon" size={14} />{plural(openOpportunities, "open opportunity", "open opportunities")}
            </button>
          )}
          {filtered > 0 && (
            <button className="quiet-link" onClick={onReviewFiltered}>
              <Icon name="shield" size={14} />{filtered} messages filtered out
            </button>
          )}
        </p>
      </div>
    </div>
  );
}

function NextUp({ item, today, onOpen }: { item: Item; today: string; onOpen: (id: string) => void }) {
  const { title, context } = presentTitle(item);
  const reasons = reasonsFor(item, today);
  return (
    <button className="card next-up" onClick={() => onOpen(item.id)}>
      <span className="card-head">
        <span className="card-label">Next up</span>
        <SourceGlyph source={item.source} size={28} />
      </span>
      <span className="eyebrow">{context}</span>
      <span className="next-title">{title}</span>
      <span className="reasons">
        {reasons.map((r) => <span key={r.text} className={`reason tone-${r.tone}`}>{r.text}</span>)}
      </span>
    </button>
  );
}

/** Seven days; each block is one deadline (amber) or event (iris). */
function WeekStrip({ days, today, selected, onSelect }: {
  days: DayLoad[]; today: string; selected: string; onSelect: (date: string) => void;
}) {
  return (
    <div className="week-strip" role="listbox" aria-label="This week">
      {days.map((day) => {
        const date = fromISO(day.date);
        const blocks = [
          ...day.deadlines.map((i) => ({ id: `d-${i.id}`, kind: "deadline" })),
          ...day.events.map((i) => ({ id: `e-${i.id}`, kind: "event" })),
        ];
        const extra = blocks.length - MAX_BLOCKS;
        return (
          <button
            key={day.date}
            role="option"
            aria-selected={selected === day.date}
            aria-label={`${longDate(day.date)}: ${blocks.length ? plural(blocks.length, "item") : "free"}`}
            className={cx("week-day", selected === day.date && "is-selected", day.date === today && "is-today")}
            onClick={() => onSelect(day.date)}
          >
            <span className="week-dow">{day.date === today ? "Today" : date.toLocaleDateString("en-US", { weekday: "short" })}</span>
            <span className="week-date">{date.getDate()}</span>
            <span className="week-dots">
              {blocks.slice(0, MAX_BLOCKS).map((b) => <i key={b.id} className={`dot dot-${b.kind}`} />)}
              {extra > 0 && <span className="mono">+{extra}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function DayAgenda({ day, today, selectedId, onOpen, skip }: {
  day: DayLoad; today: string; selectedId: string | null; onOpen: (id: string) => void; skip?: string;
}) {
  const diff = daysBetween(today, day.date);
  const heading = diff === 0 ? "Today" : diff === 1 ? "Tomorrow" : fromISO(day.date).toLocaleDateString("en-US", { weekday: "long" });
  // The Next up item is already shown above; don't list it twice.
  const entries = [
    ...day.deadlines.map((item) => ({ item, label: "Due", tone: "amber" })),
    ...day.events.map((item) => ({ item, label: timeRange(item) ?? "All day", tone: "iris" })),
  ].filter(({ item }) => item.id !== skip);
  const hidden = day.deadlines.concat(day.events).some((item) => item.id === skip);
  return (
    <div className="agenda">
      <h3 className="agenda-head">{heading} <span className="muted">· {shortDate(day.date)}</span></h3>
      {entries.length === 0 ? (
        hidden
          ? <p className="muted small agenda-only">Only your Next up item lands on this day.</p>
          : <Empty icon="today" title="Nothing on this day">Free time. Nothing Axiom has read lands here.</Empty>
      ) : entries.map(({ item, label, tone }) => (
        <div className="agenda-row" key={`${label}-${item.id}`}>
          <span className={`agenda-time tone-${tone}`}>{label}</span>
          <ItemLine item={item} today={today} selected={selectedId === item.id} onOpen={onOpen} aside={<span />} showSnippet={false} />
        </div>
      ))}
    </div>
  );
}
