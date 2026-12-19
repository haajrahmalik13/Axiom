import { Icon, type IconName } from "./Icon";
import { cx } from "./ui";
import { dayName, daysBetween } from "../lib/time";
import type { Application, Happening, HappeningKind } from "../lib/schoolLife";

const KIND: Record<HappeningKind, { icon: IconName; label: string }> = {
  spirit: { icon: "shirt", label: "Spirit" },
  food: { icon: "food", label: "Food" },
  show: { icon: "sparkle", label: "Show" },
  sports: { icon: "trophy", label: "Game" },
  event: { icon: "flag", label: "Event" },
};

function dueText(deadline: string | null, today: string): string {
  if (!deadline) return "No deadline found · check the post";
  const days = daysBetween(today, deadline);
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  return `Due ${dayName(deadline, today)}`;
}

/** Leadership applications, shown at the top of Today so they aren't missed. */
export function ApplicationsBanner({ list, today, onOpen }: {
  list: Application[]; today: string; onOpen: (id: string) => void;
}) {
  if (!list.length) return null;
  return (
    <section className="apps-banner" aria-label="Leadership applications">
      <div className="apps-head">
        <span className="apps-icon"><Icon name="award" size={18} /></span>
        <b>{list.length === 1 ? "Applications open" : `${list.length} applications open`}</b>
      </div>
      {list.slice(0, 3).map((a) => {
        const soon = a.deadline !== null && daysBetween(today, a.deadline) <= 3;
        return (
          <button key={a.itemId} onClick={() => onOpen(a.itemId)}>
            <span className="apps-role">{a.role}</span>
            <span className="apps-title">{a.title}</span>
            <span className={cx("apps-due", soon && "is-soon")}>{dueText(a.deadline, today)}</span>
            <Icon name="chevronRight" size={15} />
          </button>
        );
      })}
    </section>
  );
}

/** Spirit days, food sales, shows and games this week. */
export function AtSchool({ list, today, onOpen, onAll }: {
  list: Happening[]; today: string; onOpen: (id: string) => void; onAll: () => void;
}) {
  const days = [...new Set(list.map((h) => h.date))].slice(0, 4);
  return (
    <section className="at-school" aria-label="Happening at school">
      <div className="at-school-head">
        <h3>At PETHS</h3>
        <button className="text-btn" onClick={onAll}>School news <Icon name="arrow" size={13} /></button>
      </div>
      {days.length ? days.map((date) => (
        <div key={date} className="at-school-day">
          <small>{dayName(date, today)}</small>
          {list.filter((h) => h.date === date).map((h) => (
            <button key={h.key} className={`is-${h.kind}`} onClick={() => onOpen(h.itemId)}>
              <span className="at-school-icon" title={KIND[h.kind].label}><Icon name={KIND[h.kind].icon} size={15} /></span>
              <span className="at-school-text">
                <b>{h.title}</b>
                {(h.detail || h.time || h.place) && (
                  <small>{[h.kind === "spirit" ? h.detail : null, h.time, h.place].filter(Boolean).join(" · ") || h.detail}</small>
                )}
              </span>
            </button>
          ))}
        </div>
      )) : (
        <p className="at-school-empty">
          Nothing announced for this week yet. Spirit days, food sales and events from the morning slides show up here.
        </p>
      )}
    </section>
  );
}
