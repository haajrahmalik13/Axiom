import { describe, expect, it } from "vitest";
import type { Item } from "../types";
import { kindOf } from "./present";

const item = (o: Partial<Item>): Item => ({ id: "x", title: "t", content: "", source: "announcements", date_posted: "2026-12-01", priority: "medium", ...o });

describe("kindOf", () => {
  it("names tests, assignments, your own plans, clubs and events", () => {
    expect(kindOf(item({ category: "test", source: "classroom" })).label).toBe("Test");
    expect(kindOf(item({ source: "classroom", due_date: "2026-12-03" })).label).toBe("Assignment");
    expect(kindOf(item({ source: "me", event_date: "2026-12-03" })).label).toBe("Your plan");
    expect(kindOf(item({ source: "me" })).label).toBe("Your task");
    expect(kindOf(item({ club: "Trubotics", event_date: "2026-12-03" })).label).toBe("Club");
    expect(kindOf(item({ event_date: "2026-12-03" })).label).toBe("Event");
    expect(kindOf(item({ registration_deadline: "2026-12-03" })).label).toBe("Deadline");
    expect(kindOf(item({})).label).toBe("Info");
  });
});
