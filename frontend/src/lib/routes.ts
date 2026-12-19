import type { IconName } from "../components/Icon";

export type View = "today" | "inbox" | "spaces" | "calendar" | "map" | "focus" | "recap" | "horizon" | "reconcile" | "study";

export const VIEWS: { id: View; label: string; short?: string; icon: IconName; key: string; blurb: string }[] = [
  { id: "today", label: "Today", icon: "today", key: "1", blurb: "What needs you now" },
  { id: "inbox", label: "Inbox", icon: "inbox", key: "2", blurb: "Everything Axiom read" },
  { id: "spaces", label: "Classes & clubs", icon: "spaces", key: "3", blurb: "A page for each class, club and team" },
  { id: "calendar", label: "Calendar", icon: "calendar", key: "4", blurb: "Every date, by month" },
  { id: "map", label: "School map", short: "Map", icon: "map", key: "9", blurb: "Find a room and get walking directions" },
  { id: "study", label: "Study Hub", short: "Study", icon: "book", key: "0", blurb: "Flashcards, practice and a study plan for each class" },
  { id: "focus", label: "Focus", icon: "timer", key: "5", blurb: "A study timer, your focus time and streak" },
  { id: "recap", label: "Recap", icon: "sparkle", key: "6", blurb: "Your week: what you finished, focus time, streaks" },
  { id: "horizon", label: "Opportunities", short: "Radar", icon: "horizon", key: "7", blurb: "School opportunities, volunteering, co-op and scholarships" },
  { id: "reconcile", label: "Updates", icon: "merge", key: "8", blurb: "When two messages disagree" },
];

export function viewFromPath(path: string): View {
  const name = path.replace(/^\/+|\/+$/g, "").split("/")[0];
  return VIEWS.some((v) => v.id === name) ? (name as View) : "today";
}

/** "/spaces/club-crochet-club" -> "club-crochet-club". */
export function spaceFromPath(path: string): string | null {
  const [name, space] = path.replace(/^\/+|\/+$/g, "").split("/");
  return name === "spaces" && space ? decodeURIComponent(space) : null;
}

export function pathFor(view: View, space: string | null = null): string {
  if (view === "today") return "/";
  return view === "spaces" && space ? `/spaces/${encodeURIComponent(space)}` : `/${view}`;
}
