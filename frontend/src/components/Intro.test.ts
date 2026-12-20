import { describe, expect, it } from "vitest";
import { shouldPlayIntro } from "./Intro";

const store = (value: string | null) => ({ getItem: () => value });

describe("opening animation", () => {
  it("plays the first time in a session", () => {
    expect(shouldPlayIntro(store(null))).toBe(true);
  });
  it("doesn't play again in the same session", () => {
    expect(shouldPlayIntro(store("1"))).toBe(false);
  });
  it("can be replayed with ?intro", () => {
    expect(shouldPlayIntro(store("1"), "?intro")).toBe(true);
  });
  it("stays out of the way when storage is blocked", () => {
    const blocked = { getItem: () => { throw new Error("blocked"); } };
    expect(shouldPlayIntro(blocked)).toBe(false);
  });
});
