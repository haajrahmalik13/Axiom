/**
 * The focus timer as plain data, so it survives page changes and reloads.
 *
 * The timer never counts down by itself: it stores *when* the phase ends
 * (endsAt) and works out what's left from the clock. A closed laptop or a
 * reload can't make it drift, and a session that finished while the tab was
 * closed still counts when you come back.
 */

export type Phase = "focus" | "short" | "long";
export type PresetId = "classic" | "deep" | "quick";

export const PRESETS: Record<PresetId, { label: string; focus: number; short: number; long: number; every: number }> = {
  quick: { label: "15 / 3", focus: 15, short: 3, long: 10, every: 4 },
  classic: { label: "25 / 5", focus: 25, short: 5, long: 15, every: 4 },
  deep: { label: "50 / 10", focus: 50, short: 10, long: 20, every: 3 },
};

export interface Timer {
  preset: PresetId;
  phase: Phase;
  length: number;          // seconds in this phase
  left: number;            // seconds left while paused
  endsAt: number | null;   // ms timestamp while running
  rounds: number;          // focus sessions finished in this sitting
  itemId: string | null;   // what you're focusing on
}

/** A finished focus session, ready to save. */
export interface Finished { minutes: number; itemId: string | null }

export function fresh(preset: PresetId = "classic", itemId: string | null = null, rounds = 0): Timer {
  const length = PRESETS[preset].focus * 60;
  return { preset, phase: "focus", length, left: length, endsAt: null, rounds, itemId };
}

export function remaining(t: Timer, now: number): number {
  return t.endsAt === null ? t.left : Math.max(0, Math.ceil((t.endsAt - now) / 1000));
}

export const running = (t: Timer) => t.endsAt !== null;

export function start(t: Timer, now: number): Timer {
  return running(t) ? t : { ...t, endsAt: now + t.left * 1000 };
}

export function pause(t: Timer, now: number): Timer {
  return running(t) ? { ...t, left: remaining(t, now), endsAt: null } : t;
}

/**
 * Move on once a phase is over. A finished focus phase is reported (to be
 * saved) and the break starts by itself; a finished break waits for you.
 */
export function tick(t: Timer, now: number): { timer: Timer; finished: Finished | null } {
  if (!running(t) || remaining(t, now) > 0) return { timer: t, finished: null };
  return t.phase === "focus" ? toBreak(t, t.endsAt!, t.length / 60) : { timer: fresh(t.preset, t.itemId, t.rounds), finished: null };
}

/** Stop a focus phase early. Time already spent counts if it's at least a minute. */
export function finishEarly(t: Timer, now: number): { timer: Timer; finished: Finished | null } {
  if (t.phase !== "focus") return { timer: fresh(t.preset, t.itemId, t.rounds), finished: null };
  const spent = Math.floor((t.length - remaining(t, now)) / 60);
  if (spent < 1) return { timer: fresh(t.preset, t.itemId, t.rounds), finished: null };
  return toBreak(t, now, spent);
}

function toBreak(t: Timer, at: number, minutes: number): { timer: Timer; finished: Finished } {
  const rounds = t.rounds + 1;
  const phase: Phase = rounds % PRESETS[t.preset].every === 0 ? "long" : "short";
  const length = PRESETS[t.preset][phase] * 60;
  return {
    timer: { ...t, phase, length, left: length, endsAt: at + length * 1000, rounds },
    finished: { minutes, itemId: t.itemId },
  };
}

/** "25:00", "4:05". */
export function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

const KEY = "axiom:focus";

export function load(): Timer | null {
  try {
    const raw = localStorage.getItem(KEY);
    const t = raw ? (JSON.parse(raw) as Timer) : null;
    return t && PRESETS[t.preset] ? t : null;
  } catch {
    return null;
  }
}

export function save(t: Timer | null) {
  if (t) localStorage.setItem(KEY, JSON.stringify(t));
  else localStorage.removeItem(KEY);
}
