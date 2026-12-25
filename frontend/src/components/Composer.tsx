import { LOCAL } from "../lib/mode";
import { useEffect, useRef, useState } from "react";
import type { Item, TaskInput } from "../types";
import { Icon } from "./Icon";
import { cx } from "./ui";

/** What the form starts with: a day (and a time, when opened from a free stretch). */
export interface ComposerStart {
  date: string;
  start?: string; // "HH:MM": opens as an event
  title?: string;
  note?: string;
  editing?: Item; // one of the student's own items
}

interface Props {
  start: ComposerStart | null;
  onClose: () => void;
  onSave: (input: TaskInput, editing?: Item) => Promise<void>;
}

function hhmm(minutes: number): string {
  return `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

function plusHour(time: string): string {
  const [h, m] = time.split(":").map(Number);
  return hhmm(Math.min(h * 60 + m + 60, 23 * 60 + 59));
}

/** Add (or edit) your own to-do or event. Enter saves, Escape closes. */
export function Composer({ start, onClose, onSave }: Props) {
  if (!start) return null;
  return <Form key={start.editing?.id ?? `${start.date}-${start.start ?? ""}`} start={start} onClose={onClose} onSave={onSave} />;
}

function Form({ start, onClose, onSave }: { start: ComposerStart } & Omit<Props, "start">) {
  const editing = start.editing;
  const [title, setTitle] = useState(editing?.title ?? start.title ?? "");
  const [kind, setKind] = useState<TaskInput["kind"]>(editing ? (editing.event_date ? "event" : "task") : start.start ? "event" : "task");
  const [date, setDate] = useState(editing?.event_date ?? editing?.deadline ?? start.date);
  const [from, setFrom] = useState(editing?.event_time ?? start.start ?? "16:00");
  const [to, setTo] = useState(editing?.end_time ?? plusHour(start.start ?? "16:00"));
  const [note, setNote] = useState(editing?.content ?? start.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);

  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    titleRef.current?.focus();
    return () => el.close();
  }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim()) { setError("Give it a name."); return; }
    if (kind === "event" && to && to <= from) { setError("The end time must be after the start time."); return; }
    setSaving(true);
    setError(null);
    try {
      await onSave({
        title: title.trim(), date, kind, note: note.trim() || null,
        ...(kind === "event" ? { start: from, end: to || null } : {}),
      }, editing);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save. Try again.");
      setSaving(false);
    }
  };

  return (
    <dialog ref={dialog} aria-label={editing ? "Edit item" : "New item"} onCancel={onClose} className="composer-dialog" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form className="composer" onSubmit={submit} aria-label={editing ? "Edit your item" : "Add your own"}>
        <div className="composer-top">
          <input ref={titleRef} className="composer-title" placeholder={kind === "task" ? "What do you need to do?" : "What's happening?"}
            value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} aria-label="Name" />
        </div>

        <div className="composer-row">
          <div className="seg" role="group" aria-label="Kind">
            <button type="button" aria-pressed={kind === "task"} className={cx(kind === "task" && "is-on")} onClick={() => setKind("task")}>
              <Icon name="check" size={14} />To-do
            </button>
            <button type="button" aria-pressed={kind === "event"} className={cx(kind === "event" && "is-on")} onClick={() => setKind("event")}>
              <Icon name="clock" size={14} />Event
            </button>
          </div>
          <label className="field">
            <span>{kind === "task" ? "Due" : "On"}</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </label>
          {kind === "event" && (
            <>
              <label className="field"><span>From</span><input type="time" value={from} onChange={(e) => { setFrom(e.target.value); if (to <= e.target.value) setTo(plusHour(e.target.value)); }} required /></label>
              <label className="field"><span>To</span><input type="time" value={to} onChange={(e) => setTo(e.target.value)} /></label>
            </>
          )}
        </div>

        <textarea aria-label="Notes (optional)" className="composer-note" placeholder="Notes (optional)" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} rows={2} />

        <div className="composer-foot">
          {error ? <span className="composer-error" role="alert">{error}</span> : <span className="muted">{LOCAL ? "Saved in this browser." : "Saved to your planner."}</span>}
          <div className="spacer" />
          <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            <Icon name="check" size={15} />{editing ? "Save" : "Add"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
