import { useEffect } from "react";
import type { Item } from "../types";
import { Icon, Logo, type IconName } from "./Icon";
import { presentTitle, snippet, whenLabel } from "../lib/present";

export const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(" ");

const GLYPH: Record<string, IconName> = { classroom: "classroom", announcements: "announcements", gmail: "gmail", me: "me" };

export function SourceGlyph({ source, size = 30 }: { source: string; size?: number }) {
  return (
    <span className={`glyph glyph-${source}`} style={{ width: size, height: size }}>
      <Icon name={GLYPH[source] ?? "inbox"} size={Math.round(size * 0.5)} />
    </span>
  );
}

const TONE = { urgent: "rose", soon: "amber", calm: "iris", past: "muted" } as const;

export function WhenChip({ item, today }: { item: Item; today: string }) {
  const when = whenLabel(item, today);
  if (!when) return null;
  return <span className={`chip tone-${TONE[when.tone]}`}>{when.label}</span>;
}

/** A compact row used in lists across the app. */
export function ItemLine({
  item, today, selected, onOpen, aside, showSnippet = true,
}: {
  item: Item; today: string; selected?: boolean; onOpen: (id: string) => void;
  aside?: React.ReactNode; showSnippet?: boolean;
}) {
  const { title, context } = presentTitle(item);
  const preview = showSnippet ? snippet(item, 140) : "";
  return (
    <button
      id={`item-${item.id}`}
      className={cx("line", selected && "is-selected", item.status === "done" && "is-done")}
      onClick={() => onOpen(item.id)}
    >
      <SourceGlyph source={item.source} />
      <span className="line-body">
        <span className="line-context">{context}</span>
        <span className="line-title">{title}</span>
        {preview && <span className="line-snippet">{preview}</span>}
      </span>
      <span className="line-aside">{aside ?? <WhenChip item={item} today={today} />}</span>
    </button>
  );
}

export function Empty({ icon, title, children }: { icon: IconName; title: string; children?: React.ReactNode }) {
  return (
    <div className="empty">
      <span className="empty-icon"><Icon name={icon} size={20} /></span>
      <h3>{title}</h3>
      {children && <p>{children}</p>}
    </div>
  );
}

export interface ToastState {
  message: string;
  action?: { label: string; run: () => void };
}

export function Toast({ toast, onDone }: { toast: ToastState | null; onDone: () => void }) {
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onDone, 5000);
    return () => window.clearTimeout(timer);
  }, [toast, onDone]);
  if (!toast) return null;
  return (
    <div className="toast" role="status">
      <span>{toast.message}</span>
      {toast.action && (
        <button onClick={() => { toast.action!.run(); onDone(); }}>{toast.action.label}</button>
      )}
    </div>
  );
}

export function Splash() {
  return (
    <div className="splash" role="status" aria-label="Loading your planner">
      <Logo size={44} />
    </div>
  );
}

export function ServerDown() {
  return (
    <div className="splash">
      <div className="server-down">
        <Logo size={40} />
        <h2>PETHS Bulletin's server isn't running</h2>
        <p>Start it from the project folder, then reload this page.</p>
        <code>.venv/bin/uvicorn backend.main:app --reload</code>
        <button className="btn btn-primary" onClick={() => window.location.reload()}>Reload</button>
      </div>
    </div>
  );
}
