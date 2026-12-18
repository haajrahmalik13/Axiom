import { useEffect, useState } from "react";
import { findPlace, type Place } from "../lib/school";
import type { HistoryEntry, Item, Status } from "../types";
import { Icon, type IconName } from "./Icon";
import { SourceGlyph, WhenChip, cx } from "./ui";
import {
  SOURCE_LABEL, bodyText, cleanCourse, deadlineOf, eventOf, isNoise, presentTitle, senderName, timeRange,
} from "../lib/present";
import { priorityRule, reasonsFor } from "../lib/reasons";
import { dayName, longDate, postedAgo } from "../lib/time";
import { FIELD_LABEL, formatValue } from "../lib/reconcile";
import { spaceOf } from "../lib/spaces";
import { STATUS_TONE, statusText, workStatus } from "../lib/marks";

interface Props {
  item: Item | null;
  today: string;
  onDirections: (place: Place) => void;
  onClose: () => void;
  onStatus: (id: string, status: Status) => void;
  items: Item[];
  onOpen: (id: string) => void;
  onUndoDecision: (decisionId: string) => void;
  onEdit: (item: Item) => void;
  onDelete: (item: Item) => void;
  onFocus: (id: string) => void;
  onSpace: (id: string) => void;
}

/** Ticked to-dos are kept in this browser, per item. */
function useChecklist(id: string | undefined) {
  const key = `axiom:checked:${id}`;
  const [checked, setChecked] = useState<number[]>([]);
  useEffect(() => {
    if (!id) return;
    try {
      setChecked(JSON.parse(localStorage.getItem(key) ?? "[]"));
    } catch {
      setChecked([]);
    }
  }, [id, key]);
  const toggle = (index: number) => {
    const next = checked.includes(index) ? checked.filter((i) => i !== index) : [...checked, index];
    setChecked(next);
    localStorage.setItem(key, JSON.stringify(next));
  };
  return { checked, toggle };
}

/** "Tomorrow · Thursday, December 17", or just "Monday, December 21" when the day name would repeat. */
function fullDay(iso: string, today: string): string {
  const name = dayName(iso, today);
  const long = longDate(iso);
  return long.startsWith(name) ? long : `${name} · ${long}`;
}

function Fact({ icon, label, children }: { icon: IconName; label: string; children: React.ReactNode }) {
  return (
    <div className="fact">
      <span className="fact-label"><Icon name={icon} size={14} />{label}</span>
      <span className="fact-value">{children}</span>
    </div>
  );
}

export function Inspector({ item, ...rest }: Props) {
  const open = item !== null;
  // Keep the last item drawn while the panel slides away.
  const [shown, setShown] = useState<Item | null>(item);
  useEffect(() => {
    if (item) setShown(item);
  }, [item]);
  const current = item ?? shown;

  return (
    <>
      <div className={cx("scrim", open && "is-open")} onClick={rest.onClose} />
      <aside className={cx("inspector", open && "is-open")} aria-hidden={!open} role="dialog" aria-label="Item details">
        {current && <Body key={current.id} item={current} {...rest} />}
      </aside>
    </>
  );
}

function Body({ onDirections, item, today, onClose, onStatus, items, onOpen, onUndoDecision, onEdit, onDelete, onFocus, onSpace }: Omit<Props, "item"> & { item: Item }) {
  const place = findPlace(item.location);
  const { checked, toggle } = useChecklist(item.id);
  const [showFull, setShowFull] = useState(false);
  const { title, context } = presentTitle(item);
  const space = spaceOf(item);
  const work = workStatus(item, today);
  const body = bodyText(item, title);
  const event = eventOf(item);
  const deadline = deadlineOf(item);
  const time = timeRange(item);
  const link = item.url ?? item.gmail_url;
  const mine = item.source === "me";
  const linkLabel = item.source === "classroom" ? "Open in Classroom" : item.source === "gmail" ? "Open in Gmail" : "Open original";
  const closed = item.status === "done" || item.status === "dismissed";
  const reasons = reasonsFor(item, today, false);
  const rule = priorityRule(item);
  const actions = item.actions ?? [];
  const mergedInto = item.merged_into ? items.find((i) => i.id === item.merged_into) : null;

  return (
    <div className="inspector-inner">
      <header className="inspector-top">
        <div className="inspector-source">
          <SourceGlyph source={item.source} size={26} />
          <span>{SOURCE_LABEL[item.source] ?? item.source}</span>
          <span className="mono muted">· {postedAgo(item.date_posted, today)}</span>
        </div>
        <button className="icon-btn" onClick={onClose} title="Close (Esc)"><Icon name="x" size={18} /></button>
      </header>

      {space
        ? <button className="eyebrow eyebrow-link" onClick={() => onSpace(space.id)} title={`Open the ${space.name} space`}>
            {context}<Icon name="arrow" size={12} />
          </button>
        : <div className="eyebrow">{context}</div>}
      <h2 className="inspector-title">{title}</h2>
      <div className="inspector-chips">
        {/* Handed-in or marked work: its past due date isn't news. */}
        {!(work && (work.kind === "marked" || work.kind === "handed-in")) && <WhenChip item={item} today={today} />}
        {work && (
          <span className={cx("chip", STATUS_TONE[work.kind])}>
            {statusText(work)}
          </span>
        )}
        {item.status === "done" && <span className="chip tone-jade">Done</span>}
        {item.status === "dismissed" && <span className="chip tone-muted">Dismissed</span>}
      </div>

      {mergedInto && (
        <p className="merged-note">
          <Icon name="merge" size={14} />
          <span>Folded into <button className="inline-link" onClick={() => onOpen(mergedInto.id)}>{presentTitle(mergedInto).title}</button> when you reviewed the update.</span>
        </p>
      )}

      <div className="facts">
        {event && <Fact icon="calendar" label="When">{fullDay(event, today)}</Fact>}
        {time && <Fact icon="clock" label="Time">{time}</Fact>}
        {item.location && <Fact icon="pin" label="Where">
          {place ? <button className="text-btn" onClick={() => onDirections(place)}>{item.location} · Directions <Icon name="map" /></button> : item.location}
        </Fact>}
        {deadline && (
          <Fact icon="flag" label={item.deadline_label ?? "Deadline"}>{fullDay(deadline, today)}</Fact>
        )}
        {item.course && <Fact icon="classroom" label="Class">{cleanCourse(item.course)}</Fact>}
        {item.teacher && <Fact icon="person" label="Teacher">{item.teacher}</Fact>}
        {item.source === "gmail" && item.sender && <Fact icon="gmail" label="From">{senderName(item.sender)}</Fact>}
        {item.source === "announcements" && item.school && <Fact icon="announcements" label="From">{item.school}</Fact>}
      </div>

      {(reasons.length > 0 || rule) && (
        <section className="why">
          <h4>Why it's here</h4>
          {reasons.length > 0 && (
            <ul className="reasons">
              {reasons.map((r) => <li key={r.text} className={`tone-${r.tone}`}>{r.text}</li>)}
            </ul>
          )}
          {isNoise(item) && item.noise_reasons?.length ? (
            <p className="why-rule"><Icon name="shield" size={14} />Filtered because: {item.noise_reasons.join(", ")}</p>
          ) : rule ? (
            <p className="why-rule"><span className={`prio prio-${item.priority}`} />{rule}</p>
          ) : null}
        </section>
      )}

      {item.history?.length ? <History entries={item.history} onOpen={onOpen} onUndo={onUndoDecision} /> : null}

      {item.summary && <p className="inspector-summary"><Icon name="sparkle" size={14} />{item.summary}</p>}
      {item.skit && (
        <p className="inspector-note">
          This slide was a skit by the announcers. Axiom skipped the jokes and kept the part with a date or place.
        </p>
      )}

      {actions.length > 0 && (
        <section className="todo">
          <h4>To do</h4>
          {actions.map((action, i) => (
            <label key={action} className={cx("todo-item", checked.includes(i) && "is-checked")}>
              <input type="checkbox" checked={checked.includes(i)} onChange={() => toggle(i)} />
              <span className="todo-box"><Icon name="check" size={11} /></span>
              <span>{action}</span>
            </label>
          ))}
        </section>
      )}

      {mine ? (item.content && (
        <section className="source-text">
          <h4>Notes</h4>
          <div className="inspector-content">{item.content}</div>
        </section>
      )) : (
      <section className="source-text">
        <h4>Original message</h4>
        <div className={cx("inspector-content", showFull && "is-full")}>{body}</div>
        {body.length > 600 && (
          <button className="text-btn" onClick={() => setShowFull(!showFull)}>
            {showFull ? "Show less" : "Show the full message"}
          </button>
        )}
      </section>
      )}

      <footer className="inspector-actions">
        {mine && (
          <>
            <button className="btn btn-ghost" onClick={() => onEdit(item)}><Icon name="pencil" size={15} />Edit</button>
            <button className="icon-btn" onClick={() => onDelete(item)} title="Delete" aria-label={`Delete ${item.title}`}><Icon name="trash" size={16} /></button>
          </>
        )}
        {link && (
          <a className="btn btn-ghost" href={link} target="_blank" rel="noreferrer">
            <Icon name="external" size={15} />{linkLabel}
          </a>
        )}
        <div className="spacer" />
        {closed ? (
          <button className="btn" onClick={() => onStatus(item.id, "open")}><Icon name="undo" size={15} />Restore</button>
        ) : (
          <>
            <button className="btn btn-ghost" onClick={() => onFocus(item.id)} title="Start a focus session on this"><Icon name="timer" size={15} />Focus</button>
            <button className="btn btn-ghost" onClick={() => onStatus(item.id, "dismissed")} title="Dismiss (x)">Dismiss</button>
            <button className="btn btn-primary" onClick={() => onStatus(item.id, "done")} title="Mark done (e)">
              <Icon name="check" size={15} />Done
            </button>
          </>
        )}
      </footer>
    </div>
  );
}

/** Changes the student confirmed in Updates, newest first, each undoable. */
function History({ entries, onOpen, onUndo }: { entries: HistoryEntry[]; onOpen: (id: string) => void; onUndo: (decision: string) => void }) {
  const decisions = [...new Set(entries.map((e) => e.decision))].reverse();
  return (
    <section className="history">
      <h4>Changes</h4>
      {decisions.map((decision) => {
        const group = entries.filter((e) => e.decision === decision);
        const fields = group.filter((e) => e.field);
        const source = group[0];
        return (
          <div className="history-group" key={decision}>
            {fields.length > 0 && (
              <ul>
                {fields.map((e) => (
                  <li key={`${e.field}-${e.how}`}>
                    <span className="history-field">{FIELD_LABEL[e.field!]}</span>
                    {e.how === "changed" ? (
                      <><s>{formatValue(e.field!, e.from)}</s><Icon name="arrow" size={12} /><b>{formatValue(e.field!, e.to)}</b></>
                    ) : (
                      <><span className="muted">added</span><b>{formatValue(e.field!, e.to)}</b></>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <p className="history-source">
              {fields.length ? "From" : "Merged with"}{" "}
              <button className="inline-link" onClick={() => onOpen(source.source_id)}>{source.source_title}</button>
              <span className="mono muted"> · {new Date(source.at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
              <button className="text-btn" onClick={() => onUndo(decision)}><Icon name="undo" size={12} />Undo</button>
            </p>
          </div>
        );
      })}
    </section>
  );
}
