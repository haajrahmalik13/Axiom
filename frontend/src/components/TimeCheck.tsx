import { Icon } from "./Icon";
import { cx } from "./ui";
import type { Item } from "../types";
import { presentTitle } from "../lib/present";
import { dayName } from "../lib/time";
import { hoursText, timeCheck } from "../lib/timecheck";

const HEADLINE = {
  ok: "You have time this week",
  tight: "This week is tight",
  over: "Not enough time if you wait",
} as const;

/** "Enough time?": the week's tests and assignments against the hours you usually have. */
export function TimeCheck({ items, today, daysOff, onOpen }: {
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
          <span className="st-label">Enough time?</span>
          <h3>{HEADLINE[check.verdict]}</h3>
        </div>
        <span className="timecheck-sum mono">{hoursText(check.needed)} <small>of ~{hoursText(Math.round(check.free))} free</small></span>
      </div>
      <p>
        {check.crunch
          ? <>About {hoursText(check.crunch.needed)} of work is due by {dayName(check.crunch.due, today).toLowerCase()}, with roughly {hoursText(Math.round(check.crunch.free * 2) / 2)} free before then. Start today and it fits.</>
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
      {start && check.verdict !== "ok" && <p className="timecheck-start"><Icon name="arrow" size={14} />Start with <b>{presentTitle(start).title}</b></p>}
      <p className="study-fine">Estimates: a test ≈ 3 h of review, a project ≈ 4 h, about 2 free hours a school night. Days off count as more.</p>
    </section>
  );
}
