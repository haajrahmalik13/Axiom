import type { IconName } from "../components/Icon";

export type View = "today" | "atlas" | "inbox" | "calendar" | "horizon";

export const VIEWS: { id: View; label: string; icon: IconName; key: string; blurb: string }[] = [
  { id: "today", label: "Today", icon: "today", key: "1", blurb: "What needs you now" },
  { id: "atlas", label: "Atlas", icon: "atlas", key: "2", blurb: "Compare workload across your weeks" },
  { id: "inbox", label: "Inbox", icon: "inbox", key: "3", blurb: "Everything Axiom read" },
  { id: "calendar", label: "Calendar", icon: "calendar", key: "4", blurb: "Every date, by month" },
  { id: "horizon", label: "Horizon", icon: "horizon", key: "5", blurb: "Opportunities you were sent" },
];

export function viewFromPath(path: string): View {
  const name = path.replace(/^\/+|\/+$/g, "");
  return VIEWS.some((v) => v.id === name) ? (name as View) : "today";
}

export function pathFor(view: View): string {
  return view === "today" ? "/" : `/${view}`;
}
