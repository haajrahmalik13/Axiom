import { describe, expect, it } from "vitest";
import { DEFAULT_PREFS, parsePrefs, prefersCalm } from "./prefs";

describe("display settings", () => {
  it("starts with everything on, the welcome once a day", () => {
    expect(parsePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(DEFAULT_PREFS).toEqual({ motion: "full", pip: true, intro: "daily", compactGame: false, holidays: true });
  });
  it("keeps each choice", () => {
    const picked = { motion: "calm", pip: false, intro: "off", compactGame: true, holidays: false };
    expect(parsePrefs(JSON.stringify(picked))).toEqual(picked);
  });
  it("ignores damaged or unknown values one by one", () => {
    for (const raw of ["{nope", "null", "[]", "7"]) expect(parsePrefs(raw)).toEqual(DEFAULT_PREFS);
    expect(parsePrefs('{"motion":"wild","intro":"hourly","pip":false}')).toEqual({ ...DEFAULT_PREFS, pip: false });
  });
  it("treats Calm as less motion", () => {
    expect(prefersCalm({ ...DEFAULT_PREFS, motion: "calm" })).toBe(true);
  });
});
