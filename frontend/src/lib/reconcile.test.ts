import { describe, expect, it } from "vitest";
import { EXAMPLE, formatValue, headline, outcome, savedMessage } from "./reconcile";

describe("reconcile wording", () => {
  it("formats dates and leaves times as written", () => {
    expect(formatValue("deadline", "2026-12-18")).toBe("Fri, Dec 18");
    expect(formatValue("event_time", "3 PM")).toBe("3 PM");
    expect(formatValue("location", null)).toBe("None");
  });

  it("names the conflict after the field that differs", () => {
    expect(headline(EXAMPLE)).toBe("Deadline changed");
    expect(headline({ ...EXAMPLE, recommended: null })).toBe("Deadlines don't match");
    expect(headline({ ...EXAMPLE, kind: "duplicate", changes: [] })).toBe("Sent twice");
  });

  it("says what each choice will do before it is made", () => {
    expect(outcome(EXAMPLE, "apply")).toContain("deadline becomes Mon, Dec 21");
    expect(outcome(EXAMPLE, "keep")).toContain("Nothing changes on the calendar");
    expect(outcome(EXAMPLE, "separate")).toContain("won't pair them again");
  });

  it("confirms what was saved", () => {
    expect(savedMessage(EXAMPLE, "apply")).toBe("Deadline updated to Mon, Dec 21");
    expect(savedMessage(EXAMPLE, "keep")).toBe("Merged into one item");
  });
});
