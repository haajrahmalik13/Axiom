import { describe, expect, it } from "vitest";
import { defaults, dueReminders, nextReminders, planReminders } from "./reminders";
import type { Item } from "../types";
import type { GoogleEvent } from "./gcal";

const settings = { ...defaults, enabled: true };
const event: Item = { id: "club", title: "Robotics", source: "me", priority: "medium", date_posted: "2026-12-01",
  content: "", event_date: "2026-12-17", event_time: "3:20 PM" };

describe("local reminders", () => {
  it("is opt-in and never puts titles on a lock screen by default", () => {
    expect(planReminders([event], [], defaults)).toEqual([]);
    const [alert] = planReminders([event], [], settings);
    expect(alert.at).toBe(+new Date(2026, 11, 17, 15, 5));
    expect(alert.message).toBe("Event at 3:20 PM");
    expect(alert.item).toBe(event.id);
    expect(planReminders([event], [], { ...settings, titles: true })[0].message).toContain("Robotics");
  });
  it("keeps local times, handles midnight and alerts once per calendar date", () => {
    const plans = planReminders([{ ...event, event_time: "00:05" },
      { ...event, id: "exam", event_time: null, event_date: "2027-03-14", deadline: "2027-03-14" },
      { ...event, id: "assembly", event_time: null }], [], settings);
    expect(plans.map(p => p.at)).toEqual([
      +new Date(2026, 11, 16, 23, 50), +new Date(2026, 11, 17, 8), +new Date(2027, 2, 13, 18),
    ]);
    expect(plans[0].message).toContain("tomorrow");
  });
  it("uses the local date for Classroom UTC deadlines", () => {
    const [plan] = planReminders([{...event, event_date: null, due_date: "2027-01-05", due_time: "02:30 UTC"}], [], settings);
    const expected = new Date("2027-01-05T02:30:00Z");
    expected.setDate(expected.getDate() - 1);
    expected.setHours(18,0,0,0);
    expect(plan.at).toBe(+expected);
  });
  it("ignores completed work, skipped mail and duplicated items", () => {
    const overrides = [{status:"done"}, {status:"dismissed"}, {priority:"ignore"}, {submission_state:"TURNED_IN"},
      {submission_state:"RETURNED"}, {merged_into:"old"}, {offer:true}, {source:"gmail", bulk:true}];
    expect(planReminders(overrides.map(x => ({...event, ...x} as Item)), [], settings)).toEqual([]);
  });
  it("includes Google events only when enabled, using absolute instants", () => {
    const meeting = { id:"one", calendar_id:"main", title:"Meeting", all_day:false,
      start:"2027-05-14T14:30:00-04:00" } as GoogleEvent;
    expect(planReminders([], [meeting], settings)).toEqual([]);
    const [plan] = planReminders([], [meeting], {...settings, google:true, lead:30});
    expect(plan.at).toBe(Date.parse("2027-05-14T18:00:00Z"));
  });
  it("caps native pending alerts and limits browser catch-up", () => {
    const now = Date.now();
    const alerts = Array.from({ length: 80 }, (_,i) => ({id:String(i),at:now+(i-2)*60_000,day:"",message:""}));
    expect(dueReminders(alerts, now).map(x => x.id)).toEqual(["1","2"]);
    expect(nextReminders(alerts, now)).toHaveLength(48);
    expect(nextReminders(alerts, now)[0].id).toBe("3");
  });
});
