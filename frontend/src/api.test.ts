import { describe, expect, it } from "vitest";
import { summarizeSync } from "./api";

describe("summarizeSync", () => {
  it("doesn't count personal or junk email markers as new items", () => {
    const result = summarizeSync({ gmail: { added: 5, skipped: 0, not_saved: 3 }, classroom: { added: 2, skipped: 1 }, ai: "on" });
    expect(result).toEqual({ added: 4, notSaved: 3, failed: [], blocked: [] });
  });

  it("separates a school block from other failures", () => {
    const result = summarizeSync({ gmail: { error: "blocked", blocked: true }, classroom: { error: "timeout" } });
    expect(result.blocked).toEqual(["gmail"]);
    expect(result.failed).toEqual(["classroom"]);
  });
});
