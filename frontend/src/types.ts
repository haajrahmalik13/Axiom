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
  analyzed_by?: "rules" | "ai";

  // source details
  course?: string | null;
  teacher?: string | null;
  school?: string | null;
  sender?: string | null;
  classroom_type?: string | null;
  due_date?: string | null;
  url?: string | null;
  gmail_url?: string | null;
}

export type SourceResult = { added: number; skipped: number; updated?: number } | { error: string };

export interface SyncResult {
  [source: string]: SourceResult | string;
}
