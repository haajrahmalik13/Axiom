import type { GoogleCalendarResult } from "./lib/gcal";
import type { Card, StudyDay } from "./lib/study";
import type { ClubList, SchoolEvents } from "./lib/trudeau";
import type { Attachment, CardDraft, ExplainResult, FoundResult, QuizResult, SolveResult } from "./lib/studyAI";
import { LOCAL } from "./lib/mode";
import { createLocalServer } from "./lib/localServer";
import { todayISO } from "./lib/time";
import type { FocusSummary, Item, MyData, Proposal, ReconcileAction, Status, StudyBlock, SyncResult, TaskInput, FocusWeek, FocusSessionLog } from "./types";

/** Requests go to /api/*, which Vite forwards to the FastAPI server. */
const BASE = "/api";

export const LOGIN_URL = `${BASE}/auth/google/login`;
/** Sign in again and also allow PETHS Bulletin to read school email (off by default). */
export const GMAIL_LOGIN_URL = `${LOGIN_URL}?gmail=1`;

export class ServerUnreachable extends Error {}

export interface Account { name: string | null; email: string; picture: string | null }
export interface AIChoices { study: boolean; sync: boolean; moderation: boolean }
export interface AIStatus {
  choices?: AIChoices;
  configured: boolean;
  paused: boolean;
  message_analysis: boolean;
  remaining: Record<"quiz" | "challenge" | "cards" | "resources" | "analysis" | "solve" | "explain", number>;
}
export interface AuthStatus { signed_in: boolean; google_connected: boolean; gmail?: boolean; user?: Account }

/** The no-sign-in version answers from this browser's storage instead of the server. */
const local = LOCAL ? createLocalServer({
  getItem: key => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
  removeItem: key => localStorage.removeItem(key),
}, todayISO) : null;
export const eraseThisDevice = () => local?.erase();

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (local) return local.handle(path, init) as Promise<T>;
  let response: Response;
  try {
    response = await fetch(BASE + path, {
      ...init,
      headers: { "Content-Type": "application/json", ...init?.headers },
    });
  } catch {
    throw new ServerUnreachable("Can't reach the PETHS Bulletin server.");
  }
  // Vite answers 502/504 itself when the backend is down.
  if (response.status === 502 || response.status === 504) {
    throw new ServerUnreachable("Can't reach the PETHS Bulletin server.");
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const detail = Array.isArray(body.detail) ? body.detail[0]?.msg?.replace(/^Value error, /, "") : body.detail;
    throw new Error(detail ?? `Request failed (${response.status})`);
  }
  return response.json() as Promise<T>;
}

export const api = {
  deviceCode: () => request<{ code: string }>("/auth/device/code", { method: "POST", headers: { "X-Axiom-Device": "pair" } }),
  pair: (code: string) => request("/auth/device/connect", {
    method: "POST", headers: { "X-Axiom-Device": "pair" }, body: JSON.stringify({ code }),
  }),
  items: () => request<Item[]>("/announcements?include_noise=true"),
  authStatus: () => request<AuthStatus>("/auth/status"),
  setAIChoices: (choices: AIChoices) => request<AIChoices>("/ai/preferences", { method: "PUT", body: JSON.stringify(choices) }),
  aiStatus: () => request<AIStatus>("/ai/status", { cache: "no-store" }),
  signOut: () => request<{ message: string }>("/auth/signout", { method: "POST" }),
  deleteAccount: () => request<{ message: string }>("/account", { method: "DELETE" }),
  myData: () => request<MyData>("/me/data", { cache: "no-store" }),
  googleCalendar: (start: string, end: string, offset: number) =>
    request<GoogleCalendarResult>(`/google-calendar?start=${start}&end=${end}&offset=${offset}`),
  profile: () => request<{ name?: string }>("/profile"),
  sync: () => request<SyncResult>("/sync", { method: "POST" }),
  setStatus: (id: string, status: Status, day: string) =>
    request<Item>(`/announcements/${encodeURIComponent(id)}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status, day }),
    }),
  saveStudyPlan: (blocks: StudyBlock[]) =>
    request<Item[]>("/study/plan", { method: "POST", body: JSON.stringify({ blocks }) }),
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
  studyQuiz: (body: { topic: string; course: string | null; item_id: string | null; notes?: string; count: number; challenge: boolean }) =>
    request<QuizResult>("/study/quiz", { method: "POST", body: JSON.stringify(body) }),
  solve: (body: { text: string | null; image: Attachment | null; course: string | null }) =>
    request<SolveResult>("/study/solve", { method: "POST", body: JSON.stringify(body) }),
  explainCard: (body: { front: string; back: string; given: string | null; course: string | null }) =>
    request<ExplainResult>("/study/explain", { method: "POST", body: JSON.stringify(body) }),
  draftCards: (body: { topic: string; course: string | null; item_id: string | null; notes?: string; count: number; files?: Attachment[] }) =>
    request<CardDraft>("/study/cards/draft", { method: "POST", body: JSON.stringify(body) }),
  findResources: (body: { topic: string | null; course: string | null; item_id: string | null }) =>
    request<FoundResult>("/study/resources", { method: "POST", body: JSON.stringify(body) }),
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
  voiceFeed: (today: string) => request<VoiceFeed>(`/voice?today=${today}`, { cache: "no-store" }),
  voicePost,
  voiceLike: (id: string) => request<{ liked: boolean }>(`/voice/${encodeURIComponent(id)}/like`, { method: "POST" }),
  voiceReport: (id: string) => request<{ reported: boolean }>(`/voice/${encodeURIComponent(id)}/report`, { method: "POST" }),
  voiceDelete: (id: string) => request<{ deleted: boolean }>(`/voice/${encodeURIComponent(id)}`, { method: "DELETE" }),
  voiceAnswer: (postId: string, text: string, day: string) => checkedPost(`/voice/${encodeURIComponent(postId)}/answers`, { text, day }),
  voiceAnswerReport: (id: string) => request<{ reported: boolean }>(`/voice/answers/${encodeURIComponent(id)}/report`, { method: "POST" }),
  voiceAnswerDelete: (id: string) => request<{ deleted: boolean }>(`/voice/answers/${encodeURIComponent(id)}`, { method: "DELETE" }),
};

// Student Voice ------------------------------------------------------------------

export type VoiceKind = "idea" | "fix" | "question";
export type VoiceAudience = "everyone" | "teachers" | "office" | "guidance" | "library" | "clubs";
export interface VoiceAnswer { id: string; text: string; day: string; mine: boolean }
export interface VoicePost {
  id: string; kind: VoiceKind; audience: VoiceAudience; text: string; day: string; created_at: string;
  likes: number; liked: boolean; mine: boolean; answers: VoiceAnswer[];
}
export interface VoiceFeed { posts: VoicePost[]; left_today: number; per_day: number; max_chars: number }
/** A post that wasn't allowed: a friendly tip, and whether to show support resources. */
export class VoiceBlocked extends Error {
  constructor(public tip: string, public support: boolean) { super(tip); }
}

/** Every post is checked before it appears. A block is an answer (422), not a failure. */
function voicePost(text: string, kind: VoiceKind, day: string, audience: VoiceAudience = "everyone"): Promise<{ id: string }> {
  return checkedPost("/voice", { text, kind, audience, day });
}

async function checkedPost(path: string, payload: object): Promise<{ id: string }> {
  if (LOCAL) throw new Error("Student Voice is unavailable in the public preview.");
  let response: Response;
  try {
    response = await fetch(BASE + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  } catch {
    throw new ServerUnreachable("Can't reach the PETHS Bulletin server.");
  }
  if (response.status === 502 || response.status === 504) throw new ServerUnreachable("Can't reach the PETHS Bulletin server.");
  const body = await response.json().catch(() => ({}));
  if (response.status === 422 && body.posted === false) throw new VoiceBlocked(body.tip || "Try rewording your post.", !!body.support);
  if (!response.ok) {
    const detail = Array.isArray(body.detail) ? body.detail[0]?.msg : body.detail;
    throw new Error(detail ?? `Request failed (${response.status})`);
  }
  return body;
}

/** Totals across sources from a /sync response. */
export function summarizeSync(result: SyncResult) {
  let added = 0;
  let notSaved = 0;
  const failed: string[] = [];
  const blocked: string[] = [];
  for (const [source, value] of Object.entries(result)) {
    if (typeof value !== "object") continue;
    if ("error" in value) (value.blocked ? blocked : failed).push(source);
    else {
      // Personal and junk email is kept only as a marker: not a new item.
      notSaved += value.not_saved ?? 0;
      added += value.added - (value.not_saved ?? 0);
    }
  }
  return { added, failed, blocked, notSaved };
}
