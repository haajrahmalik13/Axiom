import { describe, expect, it } from "vitest";
import type { Item } from "../types";
import { applications, happenings, kindOf, themeDays } from "./schoolLife";

let n = 0;
const item = (over: Partial<Item>): Item => ({
  id: `i${n++}`, title: "", content: "", source: "announcements", date_posted: "2026-12-16", priority: "medium", ...over,
});

// Wednesday, December 16, 2026.
const spirit = item({
  title: "Winter Gear Wednesday",
  club: "TSAC (student council)",
  event_date: "2026-12-16",
  content: "YOOO TRUDEAU! TSAC here!\nTODAY is WINTER GEAR WEDNESDAY!\nCome take photos at our booth!\nTOMORROW is JERSEY THURSDAY so dress in sports gear!",
});

describe("theme days", () => {
  it("reads each day a slide announces, dated from when it was posted", () => {
    expect(themeDays(spirit)).toEqual([
      { date: "2026-12-16", title: "Winter Gear Wednesday", detail: null },
      { date: "2026-12-17", title: "Jersey Thursday", detail: "Dress in sports gear" },
    ]);
  });
  it("resolves weekdays to the coming one and ignores sentences that aren't theme days", () => {
    const week = item({ content: "Friday is Pyjama Day! Monday: Ugly Sweater Day.\nToday is the last day to apply. Tomorrow is a great day." });
    expect(themeDays(week)).toEqual([
      { date: "2026-12-18", title: "Pyjama Day", detail: null },
      { date: "2026-12-21", title: "Ugly Sweater Day", detail: null },
    ]);
  });
  it("sorts posts into kinds", () => {
    expect(kindOf("DECA bake sale in the cafeteria")).toBe("food");
    expect(kindOf("Winter concert tonight")).toBe("show");
    expect(kindOf("Clash of Clubs tournament")).toBe("sports");
    expect(kindOf("Crochet club meets today")).toBeNull();
  });
});

describe("happenings at school", () => {
  const clash = item({ title: "Clash of Clubs", club: "TSAC (student council)", event_date: "2026-12-17", event_time: "3 PM", content: "Come to the gym!" });
  const crochet = item({ title: "Crochet Club", club: "Crochet Club", event_date: "2026-12-16", content: "Last lesson before the break" });
  const bake = item({ title: "Bake sale", club: "DECA", event_date: "2026-12-18", content: "DECA bake sale at lunch" });
  const undated = item({ title: "Swim Team", club: "Swim Team", content: "Congratulations to the swim team" });
  const later = item({ title: "Semi-formal", event_date: "2027-01-29", content: "Semi-formal tickets" });
  const all = [spirit, clash, crochet, bake, undated, later, item({ ...spirit, id: "repeat" })];

  it("shows school-wide things this week, soonest first, once each", () => {
    expect(happenings(all, "2026-12-16").map((h) => `${h.date} ${h.kind} ${h.title}`)).toEqual([
      "2026-12-16 spirit Winter Gear Wednesday",
      "2026-12-17 spirit Jersey Thursday",
      "2026-12-17 sports Clash of Clubs",
      "2026-12-18 food Bake sale",
    ]);
  });
  it("leaves out club meetings, undated posts, past days and dismissed posts", () => {
    const list = happenings(all, "2026-12-17").map((h) => h.title);
    expect(list).not.toContain("Crochet Club");
    expect(list).not.toContain("Winter Gear Wednesday");
    expect(happenings([{ ...bake, status: "dismissed" }], "2026-12-16")).toEqual([]);
  });
});

describe("leadership applications", () => {
  it("finds open TSAC and executive applications, soonest deadline first", () => {
    const list = applications([
      item({ title: "TSAC Executive applications", content: "Applications for next year's TSAC executive team are open!", deadline: "2027-01-15" }),
      item({ title: "Prime Minister elections", content: "Want to run for Prime Minister? Pick up a nomination form.", registration_deadline: "2027-01-08" }),
      item({ title: "Old", content: "TSAC applications", deadline: "2026-12-01" }),
      item({ title: "Clash of Clubs", content: "TSAC invites you to watch" }),
      item({ title: "Done", content: "Exec applications", deadline: "2027-02-01", status: "done" }),
    ], "2026-12-19");
    expect(list.map((a) => `${a.role} ${a.deadline}`)).toEqual(["Prime Minister 2027-01-08", "Executive 2027-01-15"]);
  });
  it("keeps an undated call only while it's recent", () => {
    const post = item({ title: "Grade reps", content: "Grade rep applications are open", date_posted: "2026-12-10" });
    expect(applications([post], "2026-12-19")).toHaveLength(1);
    expect(applications([post], "2027-01-20")).toHaveLength(0);
  });
});
