import { Sticker } from "../components/Sticker";
import { useState } from "react";
import type { Proposal, ReconcileAction } from "../types";
import { Icon, type IconName } from "../components/Icon";
import { ConflictCard } from "../components/ConflictCard";
import { EXAMPLE, outcome } from "../lib/reconcile";

interface Props {
  today: string;
  proposals: Proposal[];
  busyId: string | null;
  onDecide: (proposal: Proposal, action: ReconcileAction) => void;
  onOpen: (id: string) => void;
}

const STEPS: { icon: IconName; title: string; text: string }[] = [
  { icon: "search", title: "Pair", text: "Every message is compared with every other. Shared rare words, similar wording and the same course or sender make a match score." },
  { icon: "filter", title: "Compare", text: "For a matching pair, PETHS Bulletin lines up the facts it found: deadline, date, time and place. Different facts are a conflict; the same date twice is a duplicate." },
  { icon: "flag", title: "Recommend, carefully", text: "Newer isn't always right. PETHS Bulletin only suggests the newer version when that message itself says something changed, like “extended” or “moved to”." },
  { icon: "shield", title: "You decide", text: "Nothing changes until you choose. Every change is written into the item's history, and you can undo it from there." },
];

export function Reconcile({ today, proposals, busyId, onDecide, onOpen }: Props) {
  const [showExample, setShowExample] = useState(false);
  const [exampleResult, setExampleResult] = useState<string | null>(null);
  return (
    <div className="view reconcile">
      <header className="view-head compact">
        {!!proposals.length && <div className="stamp">{proposals.length} to check</div>}
        <h1 className="display"><Sticker page="reconcile" />Updates</h1>
        <p className="briefing">Two messages disagree? Pick the details to keep.</p>
      </header>

      {proposals.length > 0 && (
        <section className="conflict-list">
          {proposals.map((p) => (
            <ConflictCard key={p.id} proposal={p} today={today} busy={busyId === p.id}
              onDecide={(action) => onDecide(p, action)} onOpen={onOpen} />
          ))}
        </section>
      )}

      {proposals.length === 0 && (
        <div className="reconcile-clear">
          <span className="empty-icon"><Icon name="check" size={20} /></span>
          <div>
            <h3>Nothing to check</h3>
            <p>If a teacher changes a date in one place, it shows up here before it can confuse your calendar.</p>
          </div>
          {!showExample && (
            <button className="btn" onClick={() => setShowExample(true)}>See an example</button>
          )}
        </div>
      )}

      {proposals.length === 0 && showExample && (
        <section className="conflict-list">
          <ConflictCard
            proposal={EXAMPLE}
            today={today}
            example
            onDecide={(action) => setExampleResult(outcome(EXAMPLE, action))}
          />
          {exampleResult && (
            <div className="example-result">
              <p><b>In real use:</b> {exampleResult} This was an example, so nothing was saved.</p>
              <button className="text-btn" onClick={() => setExampleResult(null)}>Clear</button>
            </div>
          )}
        </section>
      )}

      <details className="how-it-works">
        <summary>How are updates found?</summary>
        <ol className="steps-grid">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <span className="step-num mono">0{i + 1}</span>
              <span className="step-icon"><Icon name={s.icon} size={16} /></span>
              <h4>{s.title}</h4>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
      </details>
    </div>
  );
}
