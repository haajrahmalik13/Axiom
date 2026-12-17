import type { IconName } from "../components/Icon";

export type View = "today" | "inbox" | "calendar" | "focus" | "horizon" | "reconcile";

export const VIEWS: { id: View; label: string; icon: IconName; key: string; blurb: string }[] = [
  { id: "today", label: "Today", icon: "today", key: "1", blurb: "What needs you now" },
  { id: "inbox", label: "Inbox", icon: "inbox", key: "2", blurb: "Everything Axiom read" },
  { id: "calendar", label: "Calendar", icon: "calendar", key: "3", blurb: "Every date, by month" },
  { id: "focus", label: "Focus", icon: "timer", key: "4", blurb: "A study timer, your focus time and streak" },
  { id: "horizon", label: "Opportunities", icon: "horizon", key: "5", blurb: "Programs, contests and scholarships you were sent" },
  { id: "reconcile", label: "Updates", icon: "merge", key: "6", blurb: "When two messages disagree" },
];

export function viewFromPath(path: string): View {
  const name = path.replace(/^\/+|\/+$/g, "");
  return VIEWS.some((v) => v.id === name) ? (name as View) : "today";
}

export function pathFor(view: View): string {
  return view === "today" ? "/" : `/${view}`;
}
