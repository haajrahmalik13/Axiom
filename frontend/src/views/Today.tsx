import { useMemo, useState } from "react";
import type { Item } from "../types";
import { Icon } from "../components/Icon";
import { Empty, ItemLine, SourceGlyph, WhenChip, cx } from "../components/ui";
import { daysBetween, fromISO, greeting, longDate, shortDate } from "../lib/time";
import { deadlineOf, isNoise, noiseBucket, presentTitle, snippet, timeRange } from "../lib/present";
import { isActive, nextUp, reasonsFor, workload, type DayLoad } from "../lib/reasons";
import { buildHorizon } from "../lib/horizon";
import type { View } from "../lib/routes";

const SPAN = 14;
const MAX_BLOCKS = 6;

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
}

function weekNumber(iso: string): number {
  const date = fromISO(iso);
  const thursday = new Date(date);
  thursday.setDate(date.getDate() + 3 - ((date.getDay() + 6) % 7));
  const firstThursday = new Date(thursday.getFullYear(), 0, 4);
  return 1 + Math.round(((thursday.getTime() - firstThursday.getTime()) / 86_400_000 - 3 + ((firstThursday.getDay() + 6) % 7)) / 7);
}

function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

export function Today({ items, today, name, selectedId, welcome, onDismissWelcome, onOpen, onNavigate, onReviewFiltered }: Props) {
  const days = useMemo(() => workload(items, today, SPAN), [items, today]);
  const [selectedDay, setSelectedDay] = useState(today);
  const next = useMemo(() => nextUp(items, today), [items, today]);
  const opportunities = useMemo(() => buildHorizon(items, today).filter((o) => o.state !== "closed"), [items, today]);

  const countOn = (day: DayLoad) => new Set([...day.deadlines, ...day.events].map((i) => i.id)).size;
  const todayCount = countOn(days[0]);
  const weekIds = new Set(days.slice(1, 7).flatMap((d) => [...d.deadlines, ...d.events]).map((i) => i.id));
  const filtered = items.filter(isNoise);
  const justPassed = items
    .filter((item) => isActive(item) && item.priority === "expired")
    .filter((item) => { const d = deadlineOf(item); return d && daysBetween(d, today) <= 14; })
    .slice(0, 3);

  const stamp = fromISO(today).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }).toUpperCase();
  const selected = days.find((d) => d.date === selectedDay) ?? days[0];

  return (
    <div className="view today">
      <header className="view-head">
        <div className="stamp">{stamp} · WEEK {weekNumber(today)}</div>
        <h1 className="display">{greeting()}{name ? `, ${name}` : ""}.</h1>
        <p className="briefing">
          {todayCount ? <><b>{plural(todayCount, "thing")}</b> {todayCount === 1 ? "lands" : "land"} today</> : <>Nothing lands today</>}
          {weekIds.size ? <> and <b>{weekIds.size} more</b> this week.</> : <>, and the rest of the week is clear.</>}
          {next && <> Start with <button className="inline-link" onClick={() => onOpen(next.id)}>{presentTitle(next).title}</button>.</>}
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

      <div className="today-grid">
        <div className="today-main">
          {next ? <NextUp item={next} today={today} onOpen={onOpen} /> : (
            <div className="card next-up is-clear">
              <div className="card-label">Next up</div>
              <h2>Nothing's waiting on you.</h2>
              <p className="muted">No upcoming deadlines or events in what Axiom has read.</p>
            </div>
          )}

          <section className="card">
            <div className="card-head">
              <div className="card-label">The next two weeks</div>
              <div className="legend">
                <span><i className="key key-deadline" />Deadline</span>
                <span><i className="key key-event" />Event</span>
                <span><i className="key key-free" />Free day</span>
              </div>
            </div>
            <LoadStrip days={days} today={today} selected={selected.date} onSelect={setSelectedDay} />
            <DayAgenda day={selected} today={today} selectedId={selectedId} onOpen={onOpen} />
          </section>
        </div>

        <aside className="today-side">
          <section className="card">
            <div className="card-head">
              <div className="card-label">On the horizon</div>
              <button className="text-btn" onClick={() => onNavigate("horizon")}>Horizon <Icon name="arrow" size={13} /></button>
            </div>
            {opportunities.length ? opportunities.slice(0, 3).map((o) => (
              <button key={o.key} className="mini-opp" onClick={() => onOpen(o.messages[0].id)}>
                <span className="opp-tile"><Icon name={o.icon} size={16} /></span>
                <span className="mini-opp-text"><b>{o.name}</b><span>{o.label}{o.deadline ? ` · ${shortDate(o.deadline)}` : ""}</span></span>
              </button>
            )) : <p className="muted small">No open opportunities right now. Closed ones are on the Horizon page.</p>}
          </section>

          {justPassed.length > 0 && (
            <section className="card">
              <div className="card-label">Recently passed</div>
              {justPassed.map((item) => (
                <button key={item.id} className="mini-line" onClick={() => onOpen(item.id)}>
                  <SourceGlyph source={item.source} size={24} />
                  <span>{presentTitle(item).title}</span>
                  <WhenChip item={item} today={today} />
                </button>
              ))}
            </section>
          )}

          <section className="card">
            <div className="card-label">Filtered out</div>
            <div className="big-figure"><span className="mono">{filtered.length}</span> messages Axiom decided you don't need.</div>
            <Buckets items={filtered} />
            <button className="btn btn-ghost btn-block" onClick={onReviewFiltered}>
              <Icon name="shield" size={15} />Review what was filtered
            </button>
          </section>
        </aside>
      </div>
    </div>
  );
}

function NextUp({ item, today, onOpen }: { item: Item; today: string; onOpen: (id: string) => void }) {
  const { title, context } = presentTitle(item);
  const reasons = reasonsFor(item, today);
  const preview = snippet(item, 180);
  return (
    <div
      className="card next-up"
      role="button"
      tabIndex={0}
      onClick={() => onOpen(item.id)}
      onKeyDown={(e) => { if (e.key === "Enter") onOpen(item.id); }}
    >
      <div className="card-head">
        <div className="card-label">Next up</div>
        <SourceGlyph source={item.source} size={28} />
      </div>
      <div className="eyebrow">{context}</div>
      <h2>{title}</h2>
      {preview && <p className="next-preview">{preview}</p>}
      <ul className="reasons">
        {reasons.map((r) => <li key={r.text} className={`tone-${r.tone}`}>{r.text}</li>)}
      </ul>
    </div>
  );
}

/** One column per day; each block is one deadline or event on that day. */
function LoadStrip({ days, today, selected, onSelect }: {
  days: DayLoad[]; today: string; selected: string; onSelect: (date: string) => void;
}) {
  return (
    <div className="load-strip" role="listbox" aria-label="Next two weeks">
      {days.map((day) => {
        const date = fromISO(day.date);
        const weekend = date.getDay() === 0 || date.getDay() === 6;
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
            aria-label={`${longDate(day.date)}: ${blocks.length ? `${blocks.length} items` : "free"}`}
            className={cx("load-day", selected === day.date && "is-selected", weekend && "is-weekend", day.date === today && "is-today")}
            onClick={() => onSelect(day.date)}
          >
            <span className="load-stack">
              {blocks.length === 0 && <span className="block block-free" />}
              {blocks.slice(0, MAX_BLOCKS).map((b) => <span key={b.id} className={`block block-${b.kind}`} />)}
              {extra > 0 && <span className="load-more">+{extra}</span>}
            </span>
            <span className="load-dow">{date.toLocaleDateString("en-US", { weekday: "narrow" })}</span>
            <span className="load-date mono">{date.getDate()}</span>
          </button>
        );
      })}
    </div>
  );
}

function DayAgenda({ day, today, selectedId, onOpen }: {
  day: DayLoad; today: string; selectedId: string | null; onOpen: (id: string) => void;
}) {
  const diff = daysBetween(today, day.date);
  const heading = diff === 0 ? "Today" : diff === 1 ? "Tomorrow" : fromISO(day.date).toLocaleDateString("en-US", { weekday: "long" });
  const entries = [
    ...day.deadlines.map((item) => ({ item, label: "DUE", tone: "amber" })),
    ...day.events.map((item) => ({ item, label: timeRange(item) ?? "ALL DAY", tone: "iris" })),
  ];
  return (
    <div className="agenda">
      <div className="agenda-head">
        <h3>{heading} <span className="muted">· {shortDate(day.date)}</span></h3>
        <span className="mono muted">{entries.length ? plural(entries.length, "item") : ""}</span>
      </div>
      {entries.length === 0 ? (
        <Empty icon="today" title="Nothing scheduled">Free time. Nothing Axiom has read lands on this day.</Empty>
      ) : entries.map(({ item, label, tone }) => (
        <div className="agenda-row" key={`${label}-${item.id}`}>
          <span className={`agenda-time tone-${tone}`}>{label}</span>
          <ItemLine item={item} today={today} selected={selectedId === item.id} onOpen={onOpen} aside={<span />} />
        </div>
      ))}
    </div>
  );
}

function Buckets({ items }: { items: Item[] }) {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(noiseBucket(item), (counts.get(noiseBucket(item)) ?? 0) + 1);
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  if (!top.length) return null;
  return (
    <ul className="buckets">
      {top.map(([label, count]) => (
        <li key={label}><span>{label}</span><span className="mono">{count}</span></li>
      ))}
    </ul>
  );
}
