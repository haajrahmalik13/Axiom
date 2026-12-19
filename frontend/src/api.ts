import type { GoogleCalendarResult } from "./lib/gcal";
import type { Card, StudyDay } from "./lib/study";
import type { ClubList, SchoolEvents } from "./lib/trudeau";
import type { FocusSummary, Item, Proposal, ReconcileAction, Status, SyncResult, TaskInput, FocusWeek, FocusSessionLog } from "./types";

/** Requests go to /api/*, which Vite forwards to the FastAPI server. */
const BASE = "/api";

export const LOGIN_URL = `${BASE}/auth/google/login`;

export class ServerUnreachable extends Error {}

export interface Account { name: string | null; email: string; picture: string | null }
export interface AuthStatus { signed_in: boolean; google_connected: boolean; user?: Account }

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(BASE + path, {
      ...init,
      headers: { "Content-Type": "application/json", ...init?.headers },
    });
  } catch {
    throw new ServerUnreachable("Can't reach the Axiom server.");
  }
  // Vite answers 502/504 itself when the backend is down.
  if (response.status === 502 || response.status === 504) {
    throw new ServerUnreachable("Can't reach the Axiom server.");
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const detail = Array.isArray(body.detail) ? body.detail[0]?.msg?.replace(/^Value error, /, "") : body.detail;
    throw new Error(detail ?? `Request failed (${response.status})`);
  }
  return response.json() as Promise<T>;
}

export const api = {
  items: () => request<Item[]>("/announcements?include_noise=true"),
  authStatus: () => request<AuthStatus>("/auth/status"),
  signOut: () => request<{ message: string }>("/auth/signout", { method: "POST" }),
  deleteAccount: () => request<{ message: string }>("/account", { method: "DELETE" }),
  googleCalendar: (start: string, end: string, offset: number) =>
    request<GoogleCalendarResult>(`/google-calendar?start=${start}&end=${end}&offset=${offset}`),
  profile: () => request<{ name?: string }>("/profile"),
  sync: () => request<SyncResult>("/sync", { method: "POST" }),
  setStatus: (id: string, status: Status, day: string) =>
    request<Item>(`/announcements/${encodeURIComponent(id)}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status, day }),
    }),
  addTask: (input: TaskInput) => request<Item>("/tasks", { method: "POST", body: JSON.stringify(input) }),
  editTask: (id: string, input: TaskInput) =>
    request<Item>(`/tasks/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(input) }),
  deleteItem: (id: string) =>
    request<{ message: string }>(`/announcements/${encodeURIComponent(id)}`, { method: "DELETE" }),
  finishFocus: (day: string, minutes: number, itemId: string | null) =>
    request<FocusSummary>("/focus", { method: "POST", body: JSON.stringify({ day, minutes, item_id: itemId }) }),
  focusSummary: (day: string) => request<FocusSummary>(`/focus/summary?day=${day}`),
  focusSessions: (since: string) => request<FocusSessionLog[]>(`/focus/sessions?since=${since}`),
  focusWeek: (start: string, today: string) => request<FocusWeek>(`/focus/week?start=${start}&today=${today}`),
  schoolClubs: () => request<ClubList>("/school/clubs"),
  schoolEvents: (start: string, end: string) => request<SchoolEvents>(`/school/events?start=${start}&end=${end}`),
  studyCards: () => request<Card[]>("/study/cards"),
  studyActivity: (since: string) => request<StudyDay[]>(`/study/activity?since=${since}`),
  addCards: (deck: string, day: string, cards: { front: string; back: string }[]) =>
    request<Card[]>("/study/cards", { method: "POST", body: JSON.stringify({ deck, day, cards }) }),
  editCard: (id: string, front: string, back: string) =>
    request<Card>(`/study/cards/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify({ front, back }) }),
  reviewCard: (id: string, result: "right" | "wrong", day: string) =>
    request<Card>(`/study/cards/${encodeURIComponent(id)}/review`, { method: "POST", body: JSON.stringify({ result, day }) }),
  deleteCard: (id: string) => request<{ message: string }>(`/study/cards/${encodeURIComponent(id)}`, { method: "DELETE" }),
  proposals: () => request<Proposal[]>("/reconciliations"),
  decide: (id: string, action: ReconcileAction) =>
    request<{ older: Item; newer: Item }>(`/reconciliations/${encodeURIComponent(id)}`, {
      method: "POST",
      body: JSON.stringify({ action }),
    }),
  undoDecision: (id: string) =>
    request<{ message: string }>(`/reconciliations/${encodeURIComponent(id)}`, { method: "DELETE" }),
};

/** Totals across sources from a /sync response. */
export function summarizeSync(result: SyncResult) {
  let added = 0;
  const failed: string[] = [];
  for (const [source, value] of Object.entries(result)) {
    if (typeof value !== "object") continue;
    if ("error" in value) failed.push(source);
    else added += value.added;
  }
  return { added, failed };
}
