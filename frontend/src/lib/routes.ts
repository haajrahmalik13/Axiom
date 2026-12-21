import type { IconName } from "../components/Icon";
import { LOCAL } from "./mode";

export type View = "today" | "inbox" | "spaces" | "calendar" | "map" | "focus" | "recap" | "horizon" | "reconcile" | "study" | "voice" | "school";

export type NavGroup = "Home" | "School" | "Study";

/** In sidebar order: three short groups, so nothing feels like a wall of links. */
const ALL_VIEWS: { id: View; label: string; short?: string; icon: IconName; key: string; blurb: string; group: NavGroup }[] = [
  { id: "today", label: "Today", icon: "today", key: "1", blurb: "What needs you now", group: "Home" },
  { id: "inbox", label: "Inbox", icon: "inbox", key: "2", blurb: "Everything PETHS Bulletin read", group: "Home" },
  { id: "calendar", label: "Calendar", icon: "calendar", key: "4", blurb: "Every date in one place: classes, school days off, exams and Google Calendar", group: "Home" },
  { id: "reconcile", label: "Updates", icon: "merge", key: "8", blurb: "When two messages disagree", group: "Home" },
  { id: "spaces", label: "Classes & clubs", icon: "spaces", key: "3", blurb: "A page for each class, club and team", group: "School" },
  { id: "horizon", label: "At Trudeau", short: "Trudeau", icon: "horizon", key: "7", blurb: "Clubs, school events and opportunities", group: "School" },
  { id: "voice", label: "Student Voice", short: "Voice", icon: "heart", key: "v", blurb: "Anonymous suggestions for the school, and questions other students can answer", group: "School" },
  { id: "school", label: "School info", short: "Info", icon: "building", key: "i", blurb: "Address, phone, bell times, staff and office contacts", group: "School" },
  { id: "map", label: "School map", short: "Map", icon: "map", key: "9", blurb: "Find a room and get walking directions", group: "School" },
  { id: "study", label: "Study Hub", short: "Study", icon: "book", key: "0", blurb: "Flashcards, practice and a study plan for each class", group: "Study" },
  { id: "focus", label: "Focus", icon: "timer", key: "5", blurb: "A study timer, your focus time and streak", group: "Study" },
  { id: "recap", label: "Recap", icon: "award", key: "6", blurb: "Your week: what you finished, focus time, streaks", group: "Study" },
];

/** Read from Classroom and Gmail (classes come from there too), or shared through the server: not in the no-sign-in version. */
const NEEDS_SERVER: View[] = ["inbox", "reconcile", "voice", "spaces"];
export const VIEWS = LOCAL ? ALL_VIEWS.filter((v) => !NEEDS_SERVER.includes(v.id)) : ALL_VIEWS;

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
