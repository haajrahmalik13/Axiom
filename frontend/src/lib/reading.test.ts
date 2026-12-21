import { describe, expect, it } from "vitest";
import type { Item } from "../types";
import { matchesMessage, messageDates, presentTitle, snippet, whenLabel } from "./present";

function mail(title: string, content = ""): Item {
  return { id: "email", source: "gmail", title, content, date_posted: "2026-12-18", priority: "medium" };
}

describe("reading messages", () => {
  it("features one date and keeps a separate signup deadline distinct from the event", () => {
    const item = { ...mail("Club meeting"), event_date: "2026-12-21", registration_deadline: "2026-12-19" };
    expect(messageDates(item, "2026-12-18").featured).toBe(item.registration_deadline);
    expect(whenLabel(item, "2026-12-18")?.label).toBe("Sign up by tomorrow");
    expect(messageDates(item, "2026-12-20").featured).toBe(item.event_date);
    expect(whenLabel(item, "2026-12-20")?.label).toBe("Tomorrow");
  });

  it("uses one due chip for matching dates and no chip for an undated message", () => {
    const message = mail("Assignment");
    const today = "2026-12-18";
    expect(whenLabel(message, today)).toBeNull();
    expect(whenLabel({ ...message, deadline: today, event_date: today }, today)?.label).toBe("Due today");
  });

  it.each([
    ["RE: Fwd: Re: Dec 27 SHIFT SUB NEEDED", "Shift cover needed · Dec 27"],
    ["The Hackathon Starts Tomorrow! - Winter Hacks 2026", "Winter Hacks 2026 starts tomorrow"],
    ["NEW Assignment posted: Unit 4 &amp; 5", "Assignment · Unit 4 & 5"],
    ["REMINDER: YRDSB MEETING POSTPONED!!!", "Reminder: YRDSB meeting postponed!"],
    ["[External] STEM club is NOT cancelled", "[External] STEM club is NOT cancelled"],
    ["iOS workshop at 10 AM", "iOS workshop at 10 AM"],
    ["", "No subject"],
  ])("shows a scannable subject for %s", (title, expected) => {
    expect(presentTitle(mail(title)).title).toBe(expected);
  });

  it("does not infer a job from initials alone", () => {
    expect(presentTitle(mail("LG shift available")).title).toBe("LG shift available");
    expect(presentTitle(mail("LG shift available", "Can a lifeguard cover?")).title).toBe("Lifeguard shift available");
  });

  it("keeps the original and simplified wording searchable without editing the source", () => {
    const message = Object.freeze(mail("Dec 27 SHIFT SUB NEEDED", "Hi all, Can someone cover at the pool?"));
    expect(matchesMessage(message, ["sub", "pool"])).toBe(true);
    expect(matchesMessage(message, ["shift", "cover", "needed"])).toBe(true);
    expect(matchesMessage(message, ["cancelled"])).toBe(false);
    expect(snippet(message)).toBe("Can someone cover at the pool?");
    expect(message.title).toBe("Dec 27 SHIFT SUB NEEDED");
    expect(message.content).toMatch(/^Hi all,/);
  });

  it("uses the post excerpt instead of an engagement count", () => {
    const message = { ...mail("Kai Li - Project lead reacted to this post: Join our design club!", "23 likes"), sender: "LinkedIn" };
    expect(presentTitle(message).title).toBe("Kai Li reacted to a post");
    expect(snippet(message)).toBe("Join our design club!");
    expect(presentTitle({ ...message, sender: "School news" }).title).toBe(message.title);
  });

  it("cleans up links and greetings while preserving times and negation", () => {
    const message = { ...mail("Clubs", "( https://example.org ) Clubhouse Hi Alex Morgan, We are NOT meeting at 3:15 PM. Unsubscribe here."), sender: "Clubhouse" };
    expect(snippet(message)).toBe("We are NOT meeting at 3:15 PM.");
    expect(snippet(mail("No practice", "No practice this week."))).toBe("No practice this week.");
  });

  it("omits repeated subjects and bounds summaries and long tokens", () => {
    expect(snippet(mail("Lab report", "Lab report\nUse the updated rubric."))).toBe("Use the updated rubric.");
    expect(snippet(mail("Lab report", "Lab report"))).toBe("");
    expect(snippet({ ...mail("Lab report"), summary: "Use the updated rubric and fill in your name." }, 20)).toBe("Use the updated…");
    expect(snippet(mail("Lab report", "x".repeat(100)), 25)).toHaveLength(25);
  });

  it("leaves titles written by students and school staff alone", () => {
    for (const source of ["me", "announcements", "classroom"]) {
      expect(presentTitle({ ...mail("Re: SCHOOL MEETING"), source }).title).toBe("Re: SCHOOL MEETING");
    }
  });
});
