import { describe, expect, it } from "vitest";
import type { Item } from "../types";
import { effortOf } from "./effort";
import { ideasFor } from "./dayview";
import { studyGoals } from "./studyPlanner";
import { oncePerTest, studyFor } from "./sessions";

const item = (id: string, over: Partial<Item>): Item =>
  ({ id, title: id, content: "", source: "me", date_posted: "2026-12-20", priority: "medium", ...over });
const day = (id: string, deadline: string, name = "Unit 7 test") => item(id, { title: `Study: ${name}`, deadline });

describe("study days of one test", () => {
  it("reads the test from the to-do, only for the student's own", () => {
    expect(studyFor(day("a", "2026-12-28"))).toBe("unit 7 test");
    expect(studyFor({ ...day("a", "2026-12-28"), source: "classroom" })).toBeNull();
  });

  it("shows the test once, but keeps different tests and other work", () => {
    const days = [day("a", "2026-12-28"), day("b", "2026-12-30"), day("c", "2026-12-31", "Vocab quiz"), item("Essay", {}), item("Essay 2", {})];
    expect(oncePerTest(days, (i) => i).map((i) => i.id)).toEqual(["a", "c", "Essay", "Essay 2"]);
    const test = item("t", { title: "Math: Unit 7 test", source: "classroom" });
    expect(oncePerTest([test, ...days], (i) => i).map((i) => i.id)).toEqual(["t", "c", "Essay", "Essay 2"]);
  });

  it("suggests the test once, as a light task, and doesn't plan study for studying", () => {
    const days = [day("a", "2026-12-28"), day("b", "2026-12-30")];
    expect(ideasFor(days, "2026-12-25").map((i) => i.item.id)).toEqual(["a"]);
    expect(effortOf(days[0], "deadline")).toBe(1);
    expect(studyGoals(days, "2026-12-25")).toEqual([]);
  });
});
