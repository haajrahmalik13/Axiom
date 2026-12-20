import { useState } from "react";
import type { Proposal, ProposalSide, ReconcileAction } from "../types";
import { Icon } from "./Icon";
import { SourceGlyph, cx } from "./ui";
import { FIELD_LABEL, formatValue, headline, outcome } from "../lib/reconcile";
import { senderName } from "../lib/present";
import { postedAgo } from "../lib/time";

interface Props {
  proposal: Proposal;
  today: string;
  busy?: boolean;
  /** Example cards are labelled, can't open messages, and save nothing. */
  example?: boolean;
  onDecide: (action: ReconcileAction) => void;
  onOpen?: (id: string) => void;
}

function topic(side: ProposalSide): string {
  const prefix = side.origin ? `${side.origin}:` : "";
  return prefix && side.title.startsWith(prefix) ? side.title.slice(prefix.length).trim() : side.title;
}

function origin(side: ProposalSide): string | null {
  if (!side.origin) return null;
  return side.source === "gmail" ? senderName(side.origin) : side.origin;
}

function Side({ side, isNew, today, onOpen }: { side: ProposalSide; isNew: boolean; today: string; onOpen?: (id: string) => void }) {
  const inner = (
    <>
      <span className="side-top">
        <SourceGlyph source={side.source} size={28} />
        <span className="side-source">
          <b>{side.source_label}</b>
          {origin(side) && <span>{origin(side)}</span>}
        </span>
        {isNew && <span className="chip tone-jade">Newer source</span>}
      </span>
      <q className="side-quote">{side.evidence}</q>
      <span className="side-foot">
        <span className="mono side-posted">Posted {postedAgo(side.posted.slice(0, 10), today)}</span>
        {onOpen && <span className="side-open">Open message <Icon name="arrow" size={12} /></span>}
      </span>
    </>
  );
  return onOpen ? (
    <button className={cx("conflict-side", isNew && "is-new")} onClick={() => onOpen(side.item_id)}>{inner}</button>
  ) : (
    <div className={cx("conflict-side", isNew && "is-new")}>{inner}</div>
  );
}

/** One plain sentence on why PETHS Bulletin suggests what it suggests. */
function verdict(p: Proposal): string {
  if (p.kind === "duplicate") return "Both messages give the same date, so they're probably one task.";
  if (!p.recommended) return "Neither message says it's a correction, so PETHS Bulletin won't guess. Check with the sender if you're unsure.";
  const signal = p.reasons.find((r) => r.startsWith("Newer message says"));
  const word = signal?.match(/“(.+)”/)?.[1];
  return word ? `The newer message says it was ${word}.` : "The newer message says the details changed.";
}

export function ConflictCard({ proposal: p, today, busy, example, onDecide, onOpen }: Props) {
  const [preview, setPreview] = useState<ReconcileAction | null>(null);
  const [whyOpen, setWhyOpen] = useState(false);
  const conflict = p.kind === "conflict";
  const single = p.changes.length === 1 ? p.changes[0] : null;
  const noun = single ? FIELD_LABEL[single.field].toLowerCase() : "details";

  const choice = (action: ReconcileAction, label: string, style: string) => (
    <button
      className={`btn ${style}`}
      disabled={busy}
      onClick={() => onDecide(action)}
      onMouseEnter={() => setPreview(action)}
      onMouseLeave={() => setPreview(null)}
      onFocus={() => setPreview(action)}
      onBlur={() => setPreview(null)}
    >
      {label}
    </button>
  );

  return (
    <article className={cx("card conflict", !conflict && "is-duplicate", example && "is-example")} aria-label={headline(p)}>
      <header className="conflict-head">
        <span className="conflict-icon"><Icon name={conflict ? "flag" : "merge"} size={16} /></span>
        <div className="conflict-heading">
          <div className="card-label">{headline(p)}</div>
          <h3>{topic(p.older)}</h3>
        </div>
        {example && <span className="chip tone-iris">Example · not your data</span>}
      </header>

      <div className="conflict-sources">
        <Side side={p.older} isNew={false} today={today} onOpen={onOpen} />
        <span className="conflict-arrow" aria-hidden="true"><Icon name="arrow" size={16} /></span>
        <Side side={p.newer} isNew today={today} onOpen={onOpen} />
      </div>

      <div className={cx("resolution", !p.recommended && conflict && "is-open-question")}>
        {conflict && p.changes.map((c) => (
          <div className="resolution-row" key={c.field}>
            <span className="resolution-field">{FIELD_LABEL[c.field]}</span>
            {p.recommended ? (
              <>
                <s className="was">{formatValue(c.field, c.older)}</s>
                <Icon name="arrow" size={14} />
                <b className="now">{formatValue(c.field, c.newer)}</b>
              </>
            ) : (
              <>
                <b className="maybe">{formatValue(c.field, c.older)}</b>
                <span className="muted">or</span>
                <b className="maybe">{formatValue(c.field, c.newer)}</b>
              </>
            )}
          </div>
        ))}
        <p className="resolution-rule">{verdict(p)}</p>
      </div>

      <footer className="conflict-actions">
        <div className="conflict-buttons">
          {conflict && choice("apply", single ? `Use ${formatValue(single.field, single.newer)}` : "Use the new details", p.recommended ? "btn-primary" : "")}
          {conflict && choice("keep", single ? `Keep ${formatValue(single.field, single.older)}` : "Keep the old details", "")}
          {!conflict && choice("keep", "Merge into one", "btn-primary")}
          {choice("separate", "Not the same thing", "btn-ghost")}
        </div>
        <p className="confirm-note">
          {preview ? outcome(p, preview) : `Your calendar keeps the current ${noun} until you choose.`}
        </p>
      </footer>

      <button className="conflict-why-toggle" onClick={() => setWhyOpen(!whyOpen)} aria-expanded={whyOpen}>
        <Icon name="chevron" size={14} className={whyOpen ? "flip" : undefined} />
        Why PETHS Bulletin matched these
      </button>
      {whyOpen && (
        <div className="conflict-why">
          <ul className="reasons">{p.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
          <div className="signal-bars">
            <Signal label="Title words" value={p.signals.title} weight="×0.5" />
            <Signal label="Message wording" value={p.signals.text} weight="×0.3" />
            <Signal label="Same course or sender" value={p.signals.origin ? 1 : 0} weight="×0.2" />
          </div>
          <p className="muted small">
            Match score {Math.round(p.score * 100)}%. PETHS Bulletin only pairs messages above 45%.
            Rare words count more than common ones, so “physics” says more than “report”.
          </p>
        </div>
      )}
    </article>
  );
}

function Signal({ label, value, weight }: { label: string; value: number; weight: string }) {
  return (
    <div className="signal">
      <span>{label}</span>
      <span className="signal-track"><span style={{ width: `${Math.round(value * 100)}%` }} /></span>
      <span className="mono">{Math.round(value * 100)}% <span className="muted">{weight}</span></span>
    </div>
  );
}
