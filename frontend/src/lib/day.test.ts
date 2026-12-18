import { describe, expect, it } from "vitest";
import type { Item } from "../types";
import { colorFor, daySlots, loadOf } from "./day";
import { buddyLine } from "./buddy";

const today = "2026-12-16";
const item = (extra: Partial<Item>): Item =>
  ({ id: "x", title: "t", content: "", source: "classroom", date_posted: "2026-12-10", priority: "medium", ...extra } as Item);

describe("today's timeline", () => {
  it("keeps done items, drops dismissed and noise, puts untimed first", () => {
    const slots = daySlots([
      item({ id: "swim", event_date: today, event_time: "3:15 PM" }),
      item({ id: "lab", deadline: today, status: "done" }),
      item({ id: "gone", event_date: today, status: "dismissed" }),
      item({ id: "spam", event_date: today, priority: "ignore" }),
      item({ id: "club", event_date: today, event_time: "12 PM" }),
    ], today);
    expect(slots.map((s) => s.item.id)).toEqual(["lab", "club", "swim"]);
    expect(slots[0].done).toBe(true);
  });

  it("rates a day by the effort still open", () => {
    const test = item({ id: "test", title: "Unit test", deadline: today, category: "academic" });
    const club = item({ id: "club", event_date: today });
    expect(loadOf(daySlots([test, club], today)).load).toBe("busy");
    expect(loadOf(daySlots([{ ...test, status: "done" }], today)).load).toBe("free");
  });

  it("gives the same class the same colour", () => {
    expect(colorFor(item({ course: "Physics" }))).toBe(colorFor(item({ id: "y", course: "Physics" })));
  });
});

describe("Axi", () => {
  const lab = item({ id: "lab", title: "Physics lab report", deadline: "2026-12-18" });

  it("points at updates before anything else", () => {
    expect(buddyLine({ today, openToday: 2, doneToday: 0, updates: 1, nextDeadline: null }).mood).toBe("curious");
  });

  it("celebrates a finished day and names what's next", () => {
    const line = buddyLine({ today, openToday: 0, doneToday: 3, updates: 0, nextDeadline: { item: lab, date: "2026-12-18" } });
    expect(line.mood).toBe("happy");
    expect(line.text).toContain("Physics lab report is due Friday");
  });

  it("only uses real data", () => {
    const line = buddyLine({ today, openToday: 0, doneToday: 0, updates: 0, nextDeadline: null });
    expect(line.text).toBe("Nothing on your plate this week. Enjoy it!");
  });
});

describe("offers", () => {
  it("never land on the timeline", () => {
    const offer = item({ id: "o", source: "gmail", event_date: today, offer: true });
    expect(daySlots([offer], today)).toEqual([]);
  });
});
