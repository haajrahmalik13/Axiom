import { describe, expect, it } from "vitest";
import { firstName, greeting, isLiteDevice, shouldPlayIntro } from "./Intro";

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
