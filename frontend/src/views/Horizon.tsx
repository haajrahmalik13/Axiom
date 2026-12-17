import { useMemo, useState } from "react";
import type { Item } from "../types";
import { Icon } from "../components/Icon";
import { ItemLine, cx } from "../components/ui";
import { Axi } from "../components/Axi";
import { KINDS, buildHorizon, type Opportunity } from "../lib/horizon";
import { daysBetween, shortDate } from "../lib/time";

interface Props {
  items: Item[];
  today: string;
  selectedId: string | null;
  onOpen: (id: string) => void;
}

function stateChip(o: Opportunity, today: string) {
  if (o.state === "undated") return <span className="chip tone-muted">No date found</span>;
  const days = daysBetween(today, o.deadline!);
  if (o.state === "closed") return <span className="chip tone-muted">Closed {shortDate(o.deadline!)}</span>;
  if (days === 0) return <span className="chip tone-rose">Closes today</span>;
  return <span className={cx("chip", days <= 7 ? "tone-amber" : "tone-jade")}>{days === 1 ? "Closes tomorrow" : `Closes in ${days} days`}</span>;
}

export function Horizon({ items, today, selectedId, onOpen }: Props) {
  const all = useMemo(() => buildHorizon(items, today), [items, today]);
  const current = all.filter((o) => o.state !== "closed");
  const closed = all.filter((o) => o.state === "closed");

  return (
    <div className="view horizon">
      <header className="view-head compact">
        <div className="stamp">OPPORTUNITIES · {all.length} FOUND</div>
        <h1 className="display">Opportunity radar</h1>
        <p className="briefing">
          Scholarships, auditions, tryouts, jobs, volunteering, competitions and more, found in your messages and grouped by who sent them.
        </p>
      </header>

      {current.length === 0 && <Radar all={all} />}

      {current.length > 0 && (
        <section className="opp-list">
          {current.map((o) => <OpportunityCard key={o.key} o={o} today={today} selectedId={selectedId} onOpen={onOpen} />)}
        </section>
      )}

      {closed.length > 0 && (
        <section className="opp-list is-closed">
          <h3 className="group-label">Closed</h3>
          {closed.map((o) => <OpportunityCard key={o.key} o={o} today={today} selectedId={selectedId} onOpen={onOpen} />)}
        </section>
      )}

      {all.length > 0 && (
        <p className="tab-note">
          <Icon name="shield" size={14} />
          Axiom only lists what your messages say. It can't tell whether you're eligible, so check the organizer's site before you apply.
        </p>
      )}
    </div>
  );
}

/** Nothing open: say so kindly, and show what Axiom is watching for. */
function Radar({ all }: { all: Opportunity[] }) {
  const watched = KINDS.filter((k) => k.kind !== "program");
  return (
    <section className="radar">
      <div className="radar-head">
        <Axi mood="curious" size={72} />
        <div>
          <b>Nothing open right now.</b>
          <p>Axiom checks every message you get for these. When one shows up, it lands here with its closing date.</p>
        </div>
      </div>
      <div className="radar-grid">
        {watched.map((k) => {
          const found = all.filter((o) => o.kind === k.kind).length;
          return (
            <div key={k.kind} className={cx("radar-tile", found > 0 && "has-found")}>
              <span className="radar-icon"><Icon name={k.icon} size={18} /></span>
              <b>{k.label}</b>
              <span>{found ? `${found} found, closed` : "None yet"}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function OpportunityCard({ o, today, selectedId, onOpen }: {
  o: Opportunity; today: string; selectedId: string | null; onOpen: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const count = o.messages.length;
  return (
    <article className="opp-card">
      <span className="opp-tile is-large"><Icon name={o.icon} size={22} /></span>
      <div className="opp-body">
        <div className="opp-top">
          <h2>{o.name}</h2>
          {stateChip(o, today)}
        </div>
        <div className="opp-meta">
          {o.label} · {count} {count === 1 ? "message" : "messages"} · latest {shortDate(o.messages[0].date_posted)}
        </div>
        {o.evidence.length > 0 && (
          <p className="opp-why">
            Listed because the {count === 1 ? "message mentions" : "messages mention"} {o.evidence.map((w) => `“${w}”`).join(", ")}.
          </p>
        )}
        <div className="opp-actions">
          <button className="btn btn-ghost" onClick={() => onOpen(o.messages[0].id)}>Open latest</button>
          {count > 1 && (
            <button className="text-btn" onClick={() => setExpanded(!expanded)}>
              {expanded ? "Hide messages" : `All ${count} messages`}
              <Icon name="chevron" size={14} className={expanded ? "flip" : undefined} />
            </button>
          )}
        </div>
        {expanded && (
          <div className="opp-messages">
            {o.messages.map((m) => (
              <ItemLine key={m.id} item={m} today={today} selected={selectedId === m.id} onOpen={onOpen} showSnippet={false} />
            ))}
          </div>
        )}
      </div>
    </article>
  );
}
