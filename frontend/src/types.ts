export type Priority = "high" | "medium" | "low" | "expired" | "ignore";
export type Status = "open" | "done" | "dismissed";
export type Source = "classroom" | "announcements" | "gmail";

/** One analyzed item, as served by GET /announcements. */
export interface Item {
  id: string;
  title: string;
  content: string;
  source: Source | string;
  date_posted: string;
  priority: Priority | null;
  status?: Status;

  study_for?: string;

  // analysis
  category?: string | null;
  relevance?: string | null;
  summary?: string | null;
  club?: string | null;
  event_date?: string | null;
  event_time?: string | null;
  end_time?: string | null;
  deadline?: string | null;
  deadline_label?: string | null;
  registration_deadline?: string | null;
  location?: string | null;
  actions?: string[];
  noise_reasons?: string[];
  /** The student's date when they marked it done. */
  done_on?: string;
  /** Asks whether you want something (a shift, a sub): not your plan. */
  offer?: boolean;
  /** A slide acted out as a dialogue; summary holds the real event. */
  skit?: boolean;
  analyzed_by?: "rules" | "ai";

  // source details
  course?: string | null;
  teacher?: string | null;
  school?: string | null;
  sender?: string | null;
  /** Sent through a mailing list (Gmail's bulk headers). */
  bulk?: boolean;
  classroom_type?: string | null;
  due_date?: string | null;
  due_time?: string | null;
  max_points?: number | null;

  // your own Classroom submission
  submission_state?: "NEW" | "CREATED" | "TURNED_IN" | "RETURNED" | "RECLAIMED_BY_STUDENT" | string | null;
  late?: boolean;
  assigned_grade?: number | null;
  /** The day PETHS Bulletin first saw this mark come back. */
  mark_seen_on?: string;
  url?: string | null;
  gmail_url?: string | null;
  email_links?: { label: string; href: string }[];

  // reconciliation
  overrides?: Partial<Record<ReconcileField, string>>;
  history?: HistoryEntry[];
  merged_into?: string | null;
}

/** Study time and streak, from GET /focus/summary. */
export interface FocusSummary {
  today_minutes: number;
  today_sessions: number;
  week_minutes: number;
  streak: number;
  days: { day: string; minutes: number }[];
}

/** One finished focus session, from GET /focus/sessions. */
export interface FocusSessionLog {
  day: string;
  minutes: number;
  item_id: string | null;
  /** UTC timestamp, e.g. "2026-12-16T20:05:00+00:00". */
  finished_at: string;
}

/** Focus time for one Monday-to-Sunday week, from GET /focus/week. */
export interface FocusWeek {
  days: { day: string; minutes: number; sessions: number }[];
  total_minutes: number;
  streak: number;
  best_streak: number;
}

/** A to-do or event the student adds themselves (POST/PUT /tasks). */
export interface TaskInput {
  title: string;
  date: string;
  kind: "task" | "event";
  start?: string | null;
  end?: string | null;
  note?: string | null;
}

export interface StudyBlock extends TaskInput {
  kind: "event";
  start: string;
  end: string;
  study_for: string;
  deadline: string;
  due_time: string | null;
}

/** Facts two messages can disagree on. */
export type ReconcileField = "deadline" | "event_date" | "event_time" | "location";
export type ReconcileAction = "apply" | "keep" | "separate";

export interface ProposalSide {
  item_id: string;
  title: string;
  source: Source | string;
  source_label: string;
  origin: string | null;
  posted: string;
  values: Record<ReconcileField, string | null>;
  evidence: string;
}

/** Two items that look like one responsibility, as served by GET /reconciliations. */
export interface Proposal {
  id: string;
  kind: "conflict" | "duplicate";
  score: number;
  confidence: "high" | "medium";
  signals: { title: number; text: number; origin: boolean };
  older: ProposalSide;
  newer: ProposalSide;
  changes: { field: ReconcileField; older: string; newer: string }[];
  recommended: "newer" | null;
  reasons: string[];
  rule: string;
}

/** One change written into an item when the student confirmed a reconciliation. */
export interface HistoryEntry {
  field: ReconcileField | null;
  from?: string | null;
  to?: string | null;
  how: "changed" | "filled in" | "merged";
  source_id: string;
  source_title: string;
  decision: string;
  at: string;
}

export type SourceResult = { added: number; skipped: number; updated?: number; not_saved?: number } | { error: string; blocked?: boolean };

/** GET /me/data: what PETHS Bulletin keeps for this student, counted. */
export interface MyData {
  profile: { name: string | null; email: string; picture_saved: boolean };
  class_posts: number;
  school_emails: number;
  announcement_slides: number;
  emails_not_saved: number;
  own_tasks: number;
  flashcards: number;
  voice_posts?: number;
  focus_sessions: number;
  sent_to_claude: number;
}

export interface SyncResult {
  [source: string]: SourceResult | string;
}
