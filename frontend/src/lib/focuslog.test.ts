import { describe, expect, it } from "vitest";
import type { Item } from "../types";
import { byTask } from "./focuslog";

const item = (id: string, title: string): Item =>
  ({ id, title, content: "", source: "me", date_posted: "2026-12-10", priority: "medium" } as Item);
const session = (minutes: number, item_id: string | null) =>
  ({ day: "2026-12-16", minutes, item_id, finished_at: "2026-12-16T20:00:00+00:00" });

describe("where focus went", () => {
  it("adds up minutes per task, most first", () => {
    const tasks = byTask(
      [session(25, "lab"), session(15, null), session(50, "lab"), session(25, "essay"), session(10, "gone")],
      [item("lab", "Lab report"), item("essay", "Essay draft")],
    );
    expect(tasks.map((t) => [t.title, t.minutes, t.sessions])).toEqual([
      ["Lab report", 75, 2], ["Essay draft", 25, 1], ["No task chosen", 25, 2],
    ]);
  });

  it("is empty with no sessions", () => {
    expect(byTask([], [])).toEqual([]);
  });
});
