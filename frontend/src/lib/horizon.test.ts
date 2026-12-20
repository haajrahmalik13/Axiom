import { describe, expect, it } from "vitest";
import type { Item } from "../types";
import { buildHorizon, schoolInvites, schoolSource } from "./horizon";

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

describe("offers", () => {
  it("files a shift offer under jobs", () => {
    const offer = {
      id: "s", title: "Shifts Available During Intersession", content: "We are looking for a LG. Let me know if you are interested.",
      source: "gmail", sender: "Pool <pool@example.com>", date_posted: "2026-12-17", priority: "medium",
      relevance: "opportunity", offer: true, event_date: "2026-12-22",
    } as Item;
    const [card] = buildHorizon([offer], "2026-12-18");
    expect([card.kind, card.state, card.deadline]).toEqual(["jobs", "open", "2026-12-22"]);
  });
});

it("shows recruiting posts separately even when both were tagged as the same club", () => {
  const post = {...opp("a","HOSA","Sign up for a practice round"), category:"club"};
  expect(schoolInvites([post, {...post,id:"b",content:"Applications open",registration_deadline:"2026-12-21"},
    {...post,id:"c",content:"Members meet Wednesday"}, {...post,id:"d",status:"done"},
    {...post,id:"e",content:"Registration is closed"}, {...post,id:"f",registration_deadline:"2026-12-16",event_date:"2027-01-08"},
    {...post,id:"g",date_posted:"2026-10-01",deadline:null}, {...post,id:"h",category:"assignment"},
  ],TODAY).map(o => o.item.id)).toEqual(["b","a"]);
});

it("keeps personal offers separate from school news", () => {
  const mail = {...opp("a","Work","Sign up for shifts at school"),source:"gmail",club:null};
  expect(schoolSource({...mail,sender:"Office <staff@yrdsb.ca>"})).toBe(true);
  expect(schoolSource({...mail,sender:"Office <staff@yrdsb.ca.example.org>"})).toBe(false);
  expect(schoolSource({...mail,sender:"Taylor"})).toBe(false);
});
