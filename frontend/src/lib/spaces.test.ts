import { describe, expect, it } from "vitest";
import type { Item } from "../types";
import { filterSpacePosts, buildSpaces, courseDetail, spaceOf } from "./spaces";

const today = "2026-12-16";
const item = (extra: Partial<Item>): Item =>
  ({ id: "x", title: "t", content: "", source: "announcements", date_posted: "2026-12-10", priority: "medium", ...extra } as Item);

describe("spaces", () => {
  it("searches within the selected feed including hidden post text", () => {
    const posts = [item({ title: "Photos", content: "Meet at the library" }), item({ sender: "Council" })];
    expect(filterSpacePosts(posts, "  LIBRARY ")).toEqual([posts[0]]);
    expect(filterSpacePosts(posts, "council")).toEqual([posts[1]]);
    expect(filterSpacePosts(posts, "photos")).toEqual([posts[0]]);
    expect(filterSpacePosts(posts, " ")).toEqual(posts);
  });
  it("puts each item in its class, club or the school space", () => {
    expect(spaceOf(item({ source: "classroom", course: "P1 - Grade 10 Computer Technology TEJ2O1-1 (26/27-S1)" })))
      .toEqual({ id: "class-p1-grade-10-computer-technology-tej2o1-1-26-27-s1", kind: "class", name: "Grade 10 Computer Technology" });
    expect(spaceOf(item({ club: "Crochet Club" }))?.id).toBe("club-crochet-club");
    expect(spaceOf(item({}))?.kind).toBe("school");
    expect(spaceOf(item({ source: "gmail", relevance: "school" }))?.kind).toBe("school");
  });

  it("leaves out junk, duplicates, your own items and unrelated mail", () => {
    expect(spaceOf(item({ club: "DECA", relevance: "noise" }))).toBeNull();
    expect(spaceOf(item({ club: "DECA", merged_into: "y" }))).toBeNull();
    expect(spaceOf(item({ source: "me" }))).toBeNull();
    expect(spaceOf(item({ source: "gmail" }))).toBeNull();
  });

  it("collects posts newest first and open dates soonest first", () => {
    const [space] = buildSpaces([
      item({ id: "old", club: "Swim Team", date_posted: "2026-12-01", event_date: "2026-12-20" }),
      item({ id: "new", club: "Swim Team", date_posted: "2026-12-12", deadline: "2026-12-18" }),
      item({ id: "past", club: "Swim Team", date_posted: "2026-12-05", event_date: "2026-12-10" }),
      item({ id: "done", club: "Swim Team", date_posted: "2026-12-06", event_date: "2026-12-17", status: "done" }),
    ], today);
    expect(space.posts.map((p) => p.id)).toEqual(["new", "done", "past", "old"]);
    expect(space.upcoming.map((u) => [u.item.id, u.kind])).toEqual([["new", "deadline"], ["old", "event"]]);
    expect(space.lastPosted).toBe("2026-12-12");
  });

  it("orders classes, then clubs, then school, by name", () => {
    const spaces = buildSpaces([
      item({ id: "a" }),
      item({ id: "b", club: "Swim Team" }),
      item({ id: "c", club: "Crochet Club" }),
      item({ id: "d", source: "classroom", course: "English" }),
    ], today);
    expect(spaces.map((s) => s.name)).toEqual(["English", "Crochet Club", "Swim Team", "School news"]);
  });

  it("reads the code, teacher and period from a course name", () => {
    expect(courseDetail("Mr. Smith's Grade 10 Academic English ENG2D1-3 (period 2)")).toBe("ENG2D · Mr. Smith · Period 2");
    expect(courseDetail("P1 - Grade 10 Computer Technology TEJ2O1-1 (26/27-S1)")).toBe("TEJ2O · Period 1");
    expect(courseDetail("National Lifeguard May 2026")).toBeNull();
    expect(courseDetail("Chemistry", "Ms. Lee")).toBe("Ms. Lee");
  });
});
