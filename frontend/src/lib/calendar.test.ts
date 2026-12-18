import { describe, expect, it } from "vitest";
import type { Item } from "../types";
import { datesOf } from "./reasons";
import { shortTitle } from "./present";

const mail = (extra: Partial<Item>): Item =>
  ({ id: "m", title: "t", content: "", source: "gmail", date_posted: "2026-12-10", priority: "medium", ...extra } as Item);

describe("calendar chips", () => {
  it("drop a name used as a greeting at the start of an email subject", () => {
    expect(shortTitle(mail({ title: "Asghari, about the reserved place", content: "Hi Asghari, the hold ended." })))
      .toBe("About the reserved place");
    expect(shortTitle(mail({ title: "Sam, 15 minutes on your research?", content: "About Sam's place in the program." })))
      .toBe("15 minutes on your research?");
    expect(shortTitle(mail({ title: "Reminder, forms due Friday", content: "Please hand in your forms." })))
      .toBe("Reminder, forms due Friday");
    expect(shortTitle(mail({ title: "Staff Folders Clear Out" }))).toBe("Staff Folders Clear Out");
    expect(shortTitle({ ...mail({ title: "Crochet Club, room 12" }), source: "announcements" })).toBe("Crochet Club, room 12");
  });

  it("keep mailing-list mail off the schedule, but not opportunities or direct mail", () => {
    const census = mail({ title: "Win a MacBook Pro", bulk: true, category: "general", deadline: "2026-12-31" });
    expect(datesOf(census)).toEqual([]);
    expect(datesOf({ ...census, category: "opportunity" })).toHaveLength(1);
    expect(datesOf({ ...census, bulk: false })).toHaveLength(1);
  });
});
