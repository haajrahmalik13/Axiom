import { Icon } from "./Icon";
import { cx } from "./ui";
import type { Item } from "../types";
import { presentTitle } from "../lib/present";
import { dayName } from "../lib/time";
import { hoursText, timeCheck } from "../lib/timecheck";

const HEADLINE = {
  ok: "You have time this week",
  tight: "This week is tight",
  over: "Start today",
} as const;

/** "Enough time?": the week's tests and assignments against the hours you usually have. */
export function TimeCheck({ items, today, daysOff, onOpen, onFocus }: {
  onFocus: (id: string) => void;
  items: Item[]; today: string; daysOff: Set<string>; onOpen: (id: string) => void;
}) {
  const check = timeCheck(items, today, daysOff);
  if (check.verdict === "clear") return null;
  const start = check.startWith;
  return (
    <section className={cx("study-card timecheck", `is-${check.verdict}`)} aria-label="Enough time this week">
      <div className="timecheck-head">
        <Icon name="clock" size={18} />
        <div>
          <span className="st-label">Workload estimate</span>
          <h3>{HEADLINE[check.verdict]}</h3>
        </div>
        <span className="timecheck-sum mono">{hoursText(check.needed)} <small>of ~{hoursText(Math.round(check.free))} free</small></span>
      </div>
      {start && check.verdict !== "ok" && <div className="timecheck-start">
        <button onClick={() => onOpen(start.id)}>{presentTitle(start).title}</button>
        <button onClick={() => onFocus(start.id)}><Icon name="timer" size={16} />Focus</button>
      </div>}
      <details>
        <summary>See the breakdown ({check.work.length})</summary>
        <p>
          {check.crunch
            ? <>About {hoursText(check.crunch.needed)} of work is due by {dayName(check.crunch.due, today).toLowerCase()}, with roughly {hoursText(Math.round(check.crunch.free * 2) / 2)} free before then. Try a short session today.</>
            : check.verdict === "tight"
              ? <>It fits, but only if you do a little each day.</>
              : <>Spread it over the week and you won’t need a late night.</>}
        </p>
        <ul className="timecheck-list">
          {check.work.map((w) => (
            <li key={w.item.id}>
              <button onClick={() => onOpen(w.item.id)}>
                <span>{presentTitle(w.item).title}</span>
                <small>{dayName(w.due, today)} · ~{hoursText(w.hours)}</small>
              </button>
            </li>
          ))}
        </ul>
        <p className="study-fine">We estimate 3 h per test, 4 h per project and 2 free hours per school night. Days off count as more.</p>
      </details>
    </section>
  );
}
