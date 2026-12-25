import { describe, expect, it } from "vitest";
import { firstName, greeting, isLiteDevice, shouldPlayIntro } from "./Intro";

const seen = (lastDay: string | null, thisVisit = false) => ({ today: "2026-12-25", lastDay: () => lastDay, thisVisit: () => thisVisit });

describe("opening animation", () => {
  it("plays the first time on a new day", () => {
    expect(shouldPlayIntro("daily", seen(null))).toBe(true);
    expect(shouldPlayIntro("daily", seen("2026-12-24"))).toBe(true);
  });
  it("doesn't play again the same day", () => {
    expect(shouldPlayIntro("daily", seen("2026-12-25"))).toBe(false);
  });
  it("can play once every visit instead", () => {
    expect(shouldPlayIntro("visit", seen("2026-12-25"))).toBe(true);
    expect(shouldPlayIntro("visit", seen("2026-12-25", true))).toBe(false);
  });
  it("can be turned off, and still replayed with ?intro", () => {
    expect(shouldPlayIntro("off", seen(null))).toBe(false);
    expect(shouldPlayIntro("off", seen(null), "?intro")).toBe(true);
  });
  it("stays out of the way when storage is blocked", () => {
    const blocked = { today: "2026-12-25", lastDay: () => { throw new Error("blocked"); }, thisVisit: () => false };
    expect(shouldPlayIntro("daily", blocked)).toBe(false);
  });
});

describe("intro for every device", () => {
  it("uses the light version on low-power devices", () => {
    expect(isLiteDevice({ hardwareConcurrency: 4 })).toBe(true);
    expect(isLiteDevice({ hardwareConcurrency: 8, deviceMemory: 2 })).toBe(true);
    expect(isLiteDevice({ hardwareConcurrency: 10, deviceMemory: 16 })).toBe(false);
    expect(isLiteDevice({})).toBe(false);
  });
  it("greets by time of day", () => {
    expect(greeting(8)).toBe("Good morning");
    expect(greeting(14)).toBe("Good afternoon");
    expect(greeting(20)).toBe("Good evening");
    expect(greeting(2)).toBe("Good evening");
  });
  it("greets by first name only, and never by email", () => {
    expect(firstName("Haajrah Malik")).toBe("Haajrah");
    expect(firstName("  Sam  ")).toBe("Sam");
    expect(firstName("student@gapps.yrdsb.ca")).toBeNull();
    expect(firstName("")).toBeNull();
    expect(firstName(null)).toBeNull();
  });
});
