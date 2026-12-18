import { useMemo, useState } from "react";
import type { Item } from "../types";
import { Icon } from "../components/Icon";
import { Empty, ItemLine, cx } from "../components/ui";
import { addDays, fromISO, longDate, toISO } from "../lib/time";
import { isNoise, presentTitle, shortTitle, timeRange } from "../lib/present";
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
  const [month, setMonth] = useState(today.slice(0, 7));
  const [day, setDay] = useState(today);

  const byDate = useMemo(() => {
    const map = new Map<string, Entry[]>();
    for (const item of items) {
      if (isNoise(item) || item.status === "dismissed") continue;
      for (const { date, kind } of datesOf(item)) map.set(date, [...(map.get(date) ?? []), { item, kind }]);
    }
    return map;
  }, [items]);

  const cells = monthGrid(month);
  const title = fromISO(`${month}-01`).toLocaleDateString("en-US", { month: "long" });
  const year = month.slice(0, 4);
  const inMonth = [...byDate.entries()].filter(([date]) => date.startsWith(month)).reduce((n, [, e]) => n + e.length, 0);
  const dayEntries = byDate.get(day) ?? [];

  const go = (target: string) => { setMonth(target.slice(0, 7)); setDay(target); };

  return (
    <div className="view calendar">
      <header className="view-head compact cal-head">
        <div>
          <div className="stamp">CALENDAR · {inMonth} DATED {inMonth === 1 ? "ITEM" : "ITEMS"} THIS MONTH</div>
          <h1 className="display">{title} <span className="year">{year}</span></h1>
        </div>
        <div className="cal-nav">
          <button className="icon-btn" onClick={() => setMonth(shiftMonth(month, -1))} title="Previous month"><Icon name="chevronLeft" size={18} /></button>
          <button className="btn btn-ghost" onClick={() => go(today)}>Today</button>
          <button className="icon-btn" onClick={() => setMonth(shiftMonth(month, 1))} title="Next month"><Icon name="chevronRight" size={18} /></button>
        </div>
      </header>

      <div className="cal-layout">
        <div className="cal-grid" role="grid">
          {WEEKDAYS.map((w) => <div key={w} className="cal-dow">{w}</div>)}
          {cells.map((date) => {
            const entries = byDate.get(date) ?? [];
            const outside = !date.startsWith(month);
            return (
              <div
                key={date}
                role="gridcell"
                tabIndex={0}
                aria-selected={day === date}
                aria-label={`${longDate(date)}, ${entries.length} items`}
                className={cx("cal-cell", outside && "is-outside", date === today && "is-today", day === date && "is-selected")}
                onClick={() => setDay(date)}
                onKeyDown={(e) => { if (e.key === "Enter") setDay(date); }}
              >
                <span className="cal-num mono">{fromISO(date).getDate()}</span>
                {entries.slice(0, SHOWN_PER_DAY).map(({ item, kind }) => (
                  <button
                    key={`${kind}-${item.id}`}
                    className={cx("cal-pill", `is-${kind}`, item.status === "done" && "is-done")}
                    onClick={(e) => { e.stopPropagation(); onOpen(item.id); }}
                    title={presentTitle(item).title}
                  >
                    {(kind === "deadline" || timeRange(item)) && (
                      <span className="cal-pill-when">{kind === "deadline" ? "Due" : timeRange(item)}</span>
                    )}
                    <span className="cal-pill-title">{shortTitle(item)}</span>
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
          {dayEntries.length === 0 ? (
            <Empty icon="calendar" title="Nothing on this day" />
          ) : dayEntries.map(({ item, kind }) => (
            <div key={`${kind}-${item.id}`} className="cal-day-row">
              <span className={cx("agenda-time", kind === "deadline" ? "tone-amber" : "tone-iris")}>
                {kind === "deadline" ? "DUE" : timeRange(item) ?? "ALL DAY"}
              </span>
              <ItemLine item={item} today={today} selected={selectedId === item.id} onOpen={onOpen} aside={<span />} showSnippet={false} />
            </div>
          ))}
        </aside>
      </div>
    </div>
  );
}
