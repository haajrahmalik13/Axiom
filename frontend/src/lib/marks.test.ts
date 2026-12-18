import { describe, expect, it } from "vitest";
import type { Item } from "../types";
import { classMarks, markLabel, workStatus } from "./marks";

const today = "2026-12-18";
const work = (extra: Partial<Item>): Item =>
  ({ id: "w", title: "t", content: "", source: "classroom", date_posted: "2026-12-01", priority: "medium",
     submission_state: "CREATED", ...extra } as Item);

describe("marks", () => {
  it("reads hand-in status from the submission", () => {
    expect(workStatus(work({ submission_state: undefined }), today)).toBeNull();
    expect(workStatus(work({ due_date: "2026-12-20" }), today)).toEqual({ kind: "to-do" });
    expect(workStatus(work({ due_date: "2026-12-10" }), today)).toEqual({ kind: "missing" });
    expect(workStatus(work({ late: true }), today)).toEqual({ kind: "missing" });
    expect(workStatus(work({ submission_state: "TURNED_IN", late: true }), today)).toEqual({ kind: "handed-in", late: true });
  });

  it("shows a returned mark, with a percent when it's out of something", () => {
    const marked = workStatus(work({ submission_state: "RETURNED", assigned_grade: 17.5, max_points: 20 }), today);
    expect(marked).toEqual({ kind: "marked", grade: 17.5, max: 20, percent: 87.5 });
    expect(markLabel(marked as never)).toBe("17.5 / 20 · 88%");
    expect(markLabel(workStatus(work({ assigned_grade: 3 }), today) as never)).toBe("3");
  });

  it("averages points earned over points available", () => {
    const summary = classMarks([
      work({ id: "a", assigned_grade: 18, max_points: 20 }),
      work({ id: "b", assigned_grade: 40, max_points: 50 }),
      work({ id: "c", assigned_grade: 5 }),                  // no "out of": not in the average
      work({ id: "d", late: true }),
      work({ id: "e", submission_state: "TURNED_IN" }),
      work({ id: "f", submission_state: undefined }),         // an announcement
    ], today);
    expect(summary.average).toBeCloseTo((58 / 70) * 100);
    expect([summary.marked, summary.missing, summary.handedIn, summary.work.length]).toEqual([3, 1, 4, 5]);
  });

  it("has no average before anything is marked", () => {
    expect(classMarks([work({ late: true })], today).average).toBeNull();
  });
});
