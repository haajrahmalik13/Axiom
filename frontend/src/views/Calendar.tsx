import { useMemo, useState } from "react";
import type { Item } from "../types";
import { ScheduleConflicts } from "../components/ScheduleConflicts";
import { Icon } from "../components/Icon";
import { Empty, ItemLine, cx } from "../components/ui";
import { addDays, fromISO, longDate, shortDate, toISO } from "../lib/time";
import { isNoise, presentTitle, startMinutes, timeRange } from "../lib/present";
import { mondayOf } from "../lib/atlas";
import { datesOf } from "../lib/reasons";

interface Entry { item: Item; kind: "deadline" | "event" }

interface Props {
  items: Item[];
  today: string;
  selectedId: string | null;
  onOpen: (id: string) => void;
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const SHOWN_PER_DAY = 3;

/** The Monday on or before the first of the month, then six full weeks. */
function monthGrid(month: string): string[] {
  const first = fromISO(`${month}-01`);
  const offset = (first.getDay() + 6) % 7;
  const start = addDays(`${month}-01`, -offset);
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

function shiftMonth(month: string, by: number): string {
  const d = fromISO(`${month}-01`);
  d.setMonth(d.getMonth() + by);
  return toISO(d).slice(0, 7);
}

export function Calendar({ items, today, selectedId, onOpen }: Props) {
  const [mode, setMode] = useState<"month" | "week">(() => window.matchMedia("(max-width: 600px)").matches ? "week" : "month");
  const [day, setDay] = useState(today);

  const byDate = useMemo(() => {
    const map = new Map<string, Entry[]>();
    for (const item of items) {
      if (isNoise(item) || item.status === "dismissed") continue;
      for (const { date, kind } of datesOf(item)) map.set(date, [...(map.get(date) ?? []), { item, kind }]);
    }
    for (const entries of map.values()) entries.sort((a, b) =>
      Number(a.kind === "event") - Number(b.kind === "event")
      || (startMinutes(a.item) ?? 1440) - (startMinutes(b.item) ?? 1440));
    return map;
  }, [items]);

  const month = day.slice(0, 7);
  const week = Array.from({ length: 7 }, (_, i) => addDays(mondayOf(day), i));
  const cells = monthGrid(month);
  const title = fromISO(`${month}-01`).toLocaleDateString("en-US", { month: "long" });
  const year = month.slice(0, 4);
  const inMonth = [...byDate.entries()].filter(([date]) => date.startsWith(month)).reduce((n, [, e]) => n + e.length, 0);
  const dayEntries = byDate.get(day) ?? [];

  const move = (step: number) => setDay(mode === "week" ? addDays(day, step * 7) : shiftMonth(month, step) + "-01");

  return (
    <div className="view calendar">
      <header className="view-head compact cal-head">
        <div>
          <div className="stamp">{mode === "month" ? `${inMonth} dated ${inMonth === 1 ? "item" : "items"} this month` : `Week of ${shortDate(week[0])}, ${week[0].slice(0, 4)}`}</div>
          <h1 className="display">{mode === "month" ? <>{title} <span className="year">{year}</span></> : "Weekly agenda"}</h1>
        </div>
        <div className="cal-nav">
          <div className="segmented" role="group" aria-label="Calendar view">
            {(["month", "week"] as const).map(value => <button key={value} aria-pressed={mode === value}
              className={cx(mode === value && "is-active")} onClick={() => setMode(value)}>{value === "month" ? "Month" : "Week"}</button>)}
          </div>
          <button className="icon-btn" onClick={() => move(-1)} title={`Previous ${mode}`}><Icon name="chevronLeft" size={18} /></button>
          <button className="btn btn-ghost" onClick={() => setDay(today)}>Today</button>
          <button className="icon-btn" onClick={() => move(1)} title={`Next ${mode}`}><Icon name="chevronRight" size={18} /></button>
        </div>
      </header>

      {mode === "week" ? (
        <section className="card weekly-agenda" aria-label="Weekly agenda">
          {week.map(date => (
            <article key={date} className="weekly-day" aria-label={longDate(date)}>
              <header><span>{date === today ? "Today" : fromISO(date).toLocaleDateString("en-US", { weekday: "long" })}</span><h2>{shortDate(date)}</h2></header>
              <div>
                <ScheduleConflicts items={items} date={date} onOpen={onOpen} />
                {(byDate.get(date) ?? []).map(entry => <CalendarEntry key={entry.kind + entry.item.id} entry={entry} today={today} selectedId={selectedId} onOpen={onOpen} />)}
                {!byDate.has(date) && <p className="small muted">Nothing scheduled</p>}
              </div>
            </article>
          ))}
        </section>
      ) : <div className="cal-layout">
        <div className="cal-grid" role="group" aria-label="Choose a date">
          {WEEKDAYS.map((w) => <div key={w} className="cal-dow">{w}</div>)}
          {cells.map((date) => {
            const entries = byDate.get(date) ?? [];
            const outside = !date.startsWith(month);
            return (
              <div key={date} className={cx("cal-cell", outside && "is-outside", date === today && "is-today", day === date && "is-selected")}>
                <button className="cal-select" onClick={() => setDay(date)} aria-pressed={day === date}
                  aria-current={date === today ? "date" : undefined} aria-label={`${longDate(date)}, ${entries.length} items`}>
                  <span className="cal-num mono">{fromISO(date).getDate()}</span>
                </button>
                {entries.length > 0 && <span aria-hidden="true" className="cal-count">{entries.length}</span>}
                {entries.slice(0, SHOWN_PER_DAY).map(({ item, kind }) => (
                  <button
                    key={`${kind}-${item.id}`}
                    className={cx("cal-pill", `is-${kind}`, item.status === "done" && "is-done")}
                    onClick={() => { setDay(date); onOpen(item.id); }}
                    title={presentTitle(item).title}
                  >
                    {kind === "deadline" ? "Due · " : timeRange(item) ? `${timeRange(item)} · ` : ""}{presentTitle(item).title}
                  </button>
                ))}
                {entries.length > SHOWN_PER_DAY && <span className="cal-more">+{entries.length - SHOWN_PER_DAY} more</span>}
              </div>
            );
          })}
        </div>

        <aside className="cal-day card">
          <div className="card-label">{day === today ? "Today" : fromISO(day).toLocaleDateString("en-US", { weekday: "long" })}</div>
          <h3 className="cal-day-title">{fromISO(day).toLocaleDateString("en-US", { month: "long", day: "numeric" })}</h3>
          <ScheduleConflicts items={items} date={day} onOpen={onOpen} />
          {dayEntries.length === 0 ? (
            <Empty icon="calendar" title="Nothing on this day" />
          ) : dayEntries.map(entry => <CalendarEntry key={entry.kind + entry.item.id} entry={entry} today={today} selectedId={selectedId} onOpen={onOpen} />)}
        </aside>
      </div>}
    </div>
  );
}

function CalendarEntry({ entry: { item, kind }, today, selectedId, onOpen }: Omit<Props, "items"> & { entry: Entry }) {
  return (
    <div className="cal-day-row">
      <span className={cx("agenda-time", kind === "deadline" ? "tone-amber" : "tone-iris")}>
        {kind === "deadline" ? "DUE" : timeRange(item) ?? "ALL DAY"}
      </span>
      <ItemLine item={item} today={today} selected={selectedId === item.id} onOpen={onOpen} aside={<span />} showSnippet={false} />
    </div>
  );
}
