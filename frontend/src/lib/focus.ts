/**
 * The focus timer as plain data, so it survives page changes and reloads.
 *
 * The timer never counts down by itself: it stores *when* the phase ends
 * (endsAt) and works out what's left from the clock. A closed laptop or a
 * reload can't make it drift, and a session that finished while the tab was
 * closed still counts when you come back.
 */

export type Phase = "focus" | "short" | "long";
export type PresetId = "quick" | "classic" | "deep" | "hour" | "custom";

/** Minutes for each phase, and how many rounds come before a long break. */
export interface Plan { label: string; focus: number; short: number; long: number; every: number }

export const PRESETS: Record<Exclude<PresetId, "custom">, Plan> = {
  quick: { label: "15 min", focus: 15, short: 3, long: 10, every: 4 },
  classic: { label: "25 min", focus: 25, short: 5, long: 15, every: 4 },
  deep: { label: "45 min", focus: 45, short: 10, long: 20, every: 3 },
  hour: { label: "1 hour", focus: 60, short: 12, long: 25, every: 3 },
};

// Storage on both editions accepts at most three hours per session.
export const SESSION_LIMIT = 180;
export function sessionMinutes(digits: string): number | null {
  const minutes = fromDigits(digits);
  return minutes && minutes <= SESSION_LIMIT ? minutes : null;
}

/** Any focus time from a minute to a whole day. */
export const LIMITS = { focus: [1, 24 * 60], short: [1, 60] } as const;

const clamp = (n: number, [lo, hi]: readonly [number, number]) =>
  Math.min(hi, Math.max(lo, Math.round(Number.isFinite(n) ? n : lo)));

/** "45 min", "1 hour", "1 hr 30 min", "24 hours". */
export function spoken(minutes: number): string {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  if (!h) return `${m} min`;
  if (!m) return h === 1 ? "1 hour" : `${h} hours`;
  return `${h} hr ${m} min`;
}

/** A break that suits the focus length: about a fifth of it, 3 to 20 minutes. */
export const breakFor = (focus: number) => Math.min(20, Math.max(3, Math.round(focus / 5)));

/** Your own focus time, with a break that suits it. The long break is three short ones, at most 30 minutes. */
export function customPlan(focus: number, short = breakFor(focus)): Plan {
  const f = clamp(focus, LIMITS.focus);
  const b = clamp(short, LIMITS.short);
  return { label: spoken(f), focus: f, short: b, long: Math.max(b, Math.min(30, b * 3)), every: 4 };
}

/**
 * Digits typed into the clock, filled in from the right like a phone timer:
 * "45" is 45 minutes, "130" is 1 hr 30 min, "2400" is 24 hours. Minutes past
 * 59 carry over ("90" is 1 hr 30 min). Null if it's nothing, or more than a day.
 */
export function fromDigits(digits: string): number | null {
  const d = digits.replace(/\D/g, "").slice(-4);
  if (!d) return null;
  const minutes = Number(d.slice(0, -2) || 0) * 60 + Number(d.slice(-2));
  return minutes >= 1 && minutes <= LIMITS.focus[1] ? minutes : null;
}

export function planOf(t: Pick<Timer, "preset" | "custom">): Plan {
  if (t.preset === "custom") return t.custom ?? PRESETS.classic;
  return PRESETS[t.preset] ?? PRESETS.classic;
}

export interface Timer {
  preset: PresetId;
  custom?: Plan;           // only for the "custom" preset
  phase: Phase;
  length: number;          // seconds in this phase
  left: number;            // seconds left while paused
  endsAt: number | null;   // ms timestamp while running
  rounds: number;          // focus sessions finished in this sitting
  itemId: string | null;   // what you're focusing on
}

/** A finished focus session, ready to save. */
export interface Finished { minutes: number; itemId: string | null }

export function fresh(preset: PresetId = "classic", itemId: string | null = null, rounds = 0, custom?: Plan): Timer {
  const plan = planOf({ preset, custom });
  const length = plan.focus * 60;
  return { preset, ...(preset === "custom" ? { custom: plan } : {}), phase: "focus", length, left: length, endsAt: null, rounds, itemId };
}

/** The same timer, started over (keeps the preset, task and round count). */
const again = (t: Timer) => fresh(t.preset, t.itemId, t.rounds, t.custom);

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
  return t.phase === "focus" ? toBreak(t, t.endsAt!, t.length / 60) : { timer: again(t), finished: null };
}

/** Stop a focus phase early. Time already spent counts if it's at least a minute. */
export function finishEarly(t: Timer, now: number): { timer: Timer; finished: Finished | null } {
  if (t.phase !== "focus") return { timer: again(t), finished: null };
  const spent = Math.floor((t.length - remaining(t, now)) / 60);
  if (spent < 1) return { timer: again(t), finished: null };
  return toBreak(t, now, spent);
}

function toBreak(t: Timer, at: number, minutes: number): { timer: Timer; finished: Finished } {
  const rounds = t.rounds + 1;
  const plan = planOf(t);
  const phase: Phase = rounds % plan.every === 0 ? "long" : "short";
  const length = plan[phase] * 60;
  return {
    timer: { ...t, phase, length, left: length, endsAt: at + length * 1000, rounds },
    finished: { minutes, itemId: t.itemId },
  };
}

/** "25:00", "4:05", and "1:30:00" once it's an hour or more. */
export function clock(seconds: number): string {
  const h = Math.floor(seconds / 3600), m = Math.floor((seconds % 3600) / 60), s = String(seconds % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

const KEY = "axiom:focus";

function timerKey(account?: string) { return account ? KEY + ":" + account : KEY; }

export function load(account?: string): Timer | null {
  try {
    const raw = localStorage.getItem(timerKey(account));
    const t = raw ? (JSON.parse(raw) as Timer) : null;
    if (!t) return null;
    if (t.preset === "custom") return t.custom ? t : null;
    return t.preset in PRESETS ? t : null;
  } catch {
    return null;
  }
}

export function save(t: Timer | null, account?: string) {
  const key = timerKey(account);
  if (t) localStorage.setItem(key, JSON.stringify(t));
  else localStorage.removeItem(key);
}

const CUSTOM_KEY = "axiom:focus-custom";

/** The lengths you last chose for Custom, so they're there next time. */
export function lastCustom(): Plan {
  try {
    const raw = JSON.parse(localStorage.getItem(CUSTOM_KEY) ?? "null");
    if (raw && typeof raw.focus === "number") return customPlan(raw.focus);
  } catch { /* fall through */ }
  return customPlan(40);
}

export function rememberCustom(plan: Plan) {
  try { localStorage.setItem(CUSTOM_KEY, JSON.stringify({ focus: plan.focus, short: plan.short })); } catch { /* private mode */ }
}
