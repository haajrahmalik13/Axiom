/** Dates are handled as local "YYYY-MM-DD" strings, like the backend sends. */

const DAY_MS = 86_400_000;

export function toISO(d: Date): string {
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
}

export function todayISO(now = new Date()): string {
  return toISO(now);
}

export function fromISO(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function isISODate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function addDays(iso: string, days: number): string {
  const d = fromISO(iso);
  d.setDate(d.getDate() + days);
  return toISO(d);
}

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((fromISO(toIso).getTime() - fromISO(fromIso).getTime()) / DAY_MS);
}

export function longDate(iso: string): string {
  return fromISO(iso).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
}

export function shortDate(iso: string): string {
  return fromISO(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** "Today", "Tomorrow", "Friday", or "Mon, Jan 4". */
export function dayName(iso: string, today: string): string {
  const diff = daysBetween(today, iso);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  if (diff > 1 && diff < 7) return fromISO(iso).toLocaleDateString("en-US", { weekday: "long" });
  return fromISO(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

/** "Today", "Yesterday", "3 days ago", or "Nov 28". */
export function postedAgo(iso: string, today: string): string {
  const diff = daysBetween(iso, today);
  if (diff <= 0) return "Today";
  if (diff === 1) return "Yesterday";
  if (diff < 7) return `${diff} days ago`;
  return shortDate(iso);
}

/** Minutes after midnight from "3 PM", "3:30 pm", "15:30"; null otherwise. */
export function parseTime(raw?: string | null): number | null {
  if (!raw) return null;
  const match = raw.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (!match) return null;

  let hours = Number(match[1]);
  const minutes = Number(match[2] ?? 0);
  const meridiem = match[3]?.toLowerCase();

  if (meridiem) {
    if (hours < 1 || hours > 12) return null;
    if (meridiem === "pm" && hours !== 12) hours += 12;
    if (meridiem === "am" && hours === 12) hours = 0;
  } else if (match[2] === undefined) {
    return null; // a bare number isn't a time
  }
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/** 900 -> "3 PM", 930 -> "3:30 PM". */
export function formatTime(minutes: number): string {
  const h24 = Math.floor(minutes / 60);
  const m = minutes % 60;
  const meridiem = h24 >= 12 ? "PM" : "AM";
  const h = h24 % 12 || 12;
  return m ? `${h}:${String(m).padStart(2, "0")} ${meridiem}` : `${h} ${meridiem}`;
}

export function greeting(now = new Date()): string {
  const hour = now.getHours();
  if (hour < 5) return "Up late";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}
