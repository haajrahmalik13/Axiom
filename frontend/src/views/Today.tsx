import { useMemo, useState } from "react";
import type { Item } from "../types";
import { Icon } from "../components/Icon";
import { ScheduleConflicts } from "../components/ScheduleConflicts";
import { Empty, ItemLine, SourceGlyph, WhenChip } from "../components/ui";
import { daysBetween, fromISO, greeting, longDate, shortDate } from "../lib/time";
import { deadlineOf, isNoise, noiseBucket, presentTitle, timeRange } from "../lib/present";
import { isActive, nextUp, reasonsFor, workload, type DayLoad } from "../lib/reasons";
import { buildHorizon } from "../lib/horizon";
import type { View } from "../lib/routes";

const SPAN = 14;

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

function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

export function Today({ items, today, name, selectedId, welcome, onDismissWelcome, onOpen, onNavigate, onReviewFiltered }: Props) {
  const days = useMemo(() => workload(items, today, SPAN), [items, today]);
  const [selectedDay, setSelectedDay] = useState(today);
  const [week, setWeek] = useState(0);
  const visibleDays = days.slice(week * 7, week * 7 + 7);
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

  const selected = days.find((d) => d.date === selectedDay) ?? days[0];

  return (
    <div className="view today">
      <header className="view-head">
        <div className="stamp"><Icon name="today" size={15} /> {longDate(today)}</div>
        <h1 className="display">{greeting()}{name ? `, ${name}` : ""}.</h1>
        <p className="briefing">{todayCount ? `${plural(todayCount, "item")} scheduled today` : "Your schedule is clear today"}{weekIds.size ? ` · ${plural(weekIds.size, "item")} in the following six days.` : "."}</p>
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

      <section className="focus-cover" aria-label="Next up">
        <div className="focus-content">
          <div className="focus-label"><Icon name="compass" size={16} />Next up</div>
          <h2>{next ? presentTitle(next).title : "A clear schedule."}</h2>
          {next ? <>
            <p>{[presentTitle(next).context, reasonsFor(next, today, false)[0]?.text].filter(Boolean).join(" · ")}</p>
            <button className="focus-action" onClick={() => onOpen(next.id)}>Open item <Icon name="arrow" size={16} /></button>
          </> : <>
            <p>No upcoming deadlines or events in your imported messages.</p>
            <button className="focus-action" onClick={() => onNavigate("inbox")}>Open inbox <Icon name="arrow" size={16} /></button>
          </>}
        </div>
      </section>

      <div className="today-grid">
        <div className="today-main">
          <section className="card schedule-card">
            <div className="card-head">
              <h2 className="section-title">Your schedule</h2>
              <button className="text-btn" onClick={() => onNavigate("calendar")}>Calendar <Icon name="arrow" size={14} /></button>
            </div>
            <div className="week-nav">
              <b>{shortDate(visibleDays[0].date)} – {shortDate(visibleDays[6].date)}</b>
              <div>{[0, 1].map(n => <button key={n} className="icon-btn" disabled={n === week}
                aria-label={n ? "Next seven days" : "Previous seven days"} onClick={() => { setWeek(n); setSelectedDay(days[n * 7].date); }}>
                <Icon name={n ? "chevronRight" : "chevronLeft"} size={15} />
              </button>)}</div>
            </div>
            <LoadStrip days={visibleDays} today={today} selected={selected.date} onSelect={setSelectedDay} />
            <ScheduleConflicts items={items} date={selected.date} onOpen={onOpen} />
            <DayAgenda day={selected} today={today} selectedId={selectedId} onOpen={onOpen} />
          </section>
        </div>

        <aside className="today-side">
          <section className="card">
            <div className="card-head">
              <h2 className="section-title">Opportunities</h2>
              <button className="text-btn" onClick={() => onNavigate("horizon")}>Horizon <Icon name="arrow" size={13} /></button>
            </div>
            {opportunities.length ? opportunities.slice(0, 3).map((o) => (
              <button key={o.key} className="mini-opp" onClick={() => onOpen(o.messages[0].id)}>
                <span className="opp-tile"><Icon name={o.icon} size={16} /></span>
                <span className="mini-opp-text"><b>{o.name}</b><span>{o.label}{o.deadline ? ` · ${shortDate(o.deadline)}` : ""}</span></span>
              </button>
            )) : <p className="muted small">No open opportunities in your imports.</p>}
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
            <div className="big-figure"><span className="mono">{filtered.length}</span> {filtered.length === 1 ? "message" : "messages"} filtered from your workspace.</div>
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

function LoadStrip({ days, today, selected, onSelect }: {
  days: DayLoad[]; today: string; selected: string; onSelect: (date: string) => void;
}) {
  return (
    <div className="week-strip" role="group" aria-label="Choose a day">
      {days.map(day => {
        const date = fromISO(day.date);
        const count = day.deadlines.length + day.events.length;
        return (
          <button key={day.date} aria-pressed={selected === day.date} aria-current={day.date === today ? "date" : undefined}
            aria-label={`${longDate(day.date)}, ${plural(count, "item")}`}
            onClick={() => onSelect(day.date)}>
            <span>{date.toLocaleDateString("en-US", { weekday: "short" })}</span>
            <b>{date.getDate()}</b>
            <small>{count || "–"}</small>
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
        <Empty icon="today" title="Nothing scheduled">No imported deadlines or events for this day.</Empty>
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
