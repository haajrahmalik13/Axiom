/**
 * Spaces: one page per class, per club or team, and one for school-wide news.
 *
 * Nothing is set up by hand. A Classroom post belongs to its course; a slide
 * or email belongs to the club or team the backend found behind it ("Crochet
 * Club", a slide signed "Nextgen Health", "TSAC here!"); other morning
 * slides and mail from the school go to School. Junk, merged duplicates and
 * the student's own to-dos stay out.
 */
import type { Item } from "../types";
import type { IconName } from "../components/Icon";
import { colorFor } from "./day";
import { presentTitle, cleanCourse, isClosed, isNoise, nextDate } from "./present";

export type SpaceKind = "class" | "club" | "school";

export const KIND_INFO: Record<SpaceKind, { label: string; icon: IconName }> = {
  class: { label: "Classes", icon: "classroom" },
  club: { label: "Clubs & teams", icon: "flag" },
  school: { label: "School", icon: "building" },
};

export interface Space {
  id: string;
  kind: SpaceKind;
  name: string;
  /** "ENG2D · Mr. Campoli · Period 2" for a class. */
  detail: string | null;
  color: string;
  /** Newest first. */
  posts: Item[];
  /** Open items with a date today or later, soonest first. */
  upcoming: { item: Item; date: string; kind: "deadline" | "event" }[];
  lastPosted: string;
}

const SCHOOL_ID = "school";

/** Which space an item belongs to, or null. */
export function spaceOf(item: Item): { id: string; kind: SpaceKind; name: string } | null {
  if (isNoise(item) || item.merged_into || item.source === "me") return null;
  if (item.course) return { id: "class-" + slug(item.course), kind: "class", name: cleanCourse(item.course) };
  if (item.club) return { id: "club-" + slug(item.club), kind: "club", name: item.club };
  if (item.source === "announcements" || item.relevance === "school") {
    return { id: SCHOOL_ID, kind: "school", name: "School news" };
  }
  return null;
}

export function filterSpacePosts(posts: Item[], query: string) {
  const term = query.trim().toLowerCase();
  if (!term) return posts;
  return posts.filter(item => [presentTitle(item).title, item.title, item.sender, item.content]
    .some(value => value?.toLowerCase().includes(term)));
}

export function buildSpaces(items: Item[], today: string): Space[] {
  const spaces = new Map<string, Space>();
  for (const item of items) {
    const where = spaceOf(item);
    if (!where) continue;
    let space = spaces.get(where.id);
    if (!space) {
      space = {
        ...where,
        detail: where.kind === "class" ? courseDetail(item.course!, item.teacher) : null,
        color: where.kind === "school" ? "#A99BFF" : colorFor(item),
        posts: [], upcoming: [], lastPosted: "",
      };
      spaces.set(where.id, space);
    }
    space.posts.push(item);
    if (item.date_posted > space.lastPosted) space.lastPosted = item.date_posted;
    const next = isClosed(item) ? null : nextDate(item, today);
    if (next) space.upcoming.push({ item, ...next });
  }

  const order: SpaceKind[] = ["class", "club", "school"];
  return [...spaces.values()]
    .map((s) => ({
      ...s,
      posts: s.posts.sort((a, b) => b.date_posted.localeCompare(a.date_posted)),
      upcoming: s.upcoming.sort((a, b) => a.date.localeCompare(b.date)),
    }))
    .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.name.localeCompare(b.name));
}

/** "Mr. Campoli's Grade 10 Academic English ENG2D1-3 (period 2)" -> "ENG2D · Mr. Campoli · Period 2". */
export function courseDetail(course: string, teacher?: string | null): string | null {
  const code = course.match(/\b([A-Z]{3}\d[A-Z])[A-Z0-9]?(?:-\d+)?\b/)?.[1];
  const named = course.match(/^((?:Mr|Ms|Mrs|Mx|Dr)\.?\s+[\w-]+)'s\s/i)?.[1];
  const period = course.match(/\(period\s*(\d+)\)/i)?.[1] ?? course.match(/^P(\d+)\s*-/i)?.[1];
  const parts = [code, named ?? teacher ?? undefined, period && `Period ${period}`].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

function slug(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
