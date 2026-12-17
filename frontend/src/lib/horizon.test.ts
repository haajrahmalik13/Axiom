import { describe, expect, it } from "vitest";
import type { Item } from "../types";
import { buildHorizon } from "./horizon";

const TODAY = "2026-12-17";

function opp(id: string, title: string, content: string): Item {
  return { id, title, content, source: "announcements", club: title, date_posted: "2026-12-15",
    priority: "medium", category: "opportunity", deadline: "2027-01-08" };
}

function kindOf(title: string, content: string) {
  return buildHorizon([opp("x", title, content)], TODAY)[0].kind;
}

describe("opportunity kinds cover every kind of student", () => {
  it.each([
    ["Musical", "Auditions for the spring musical are next week.", "arts"],
    ["Art Show", "Submit your work to the winter art contest.", "arts"],          // not "competition"
    ["Basketball", "Junior girls basketball tryouts start Monday.", "sports"],
    ["Euclid", "Register for the Euclid math contest.", "competition"],
    ["TSAC", "Student council executive positions are open.", "leadership"],
    ["Food bank", "Volunteers needed this Saturday.", "volunteer"],
    ["City of Markham", "Now hiring for summer jobs.", "jobs"],
    ["Waterloo", "Come to our open house in January.", "university"],
    ["Rotary", "Apply for the Rotary bursary.", "scholarship"],
    ["Hack Club", "Join our hackathon this winter.", "stem"],
  ])("%s → %s", (title, content, kind) => {
    expect(kindOf(title, content)).toBe(kind);
  });
});
