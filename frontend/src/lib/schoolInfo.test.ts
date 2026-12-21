import { describe, expect, it } from "vitest";
import { bellCountdown, bellNow, counsellorFor, isSchoolDay, nextDayOff, nextSchoolDay, searchStaff } from "./schoolInfo";

const name = (r: ReturnType<typeof counsellorFor>) => (r && r !== "initial" ? r.name : r);

describe("guidance counsellor by last name", () => {
  it("follows the school's ranges", () => {
    expect(name(counsellorFor("Chen"))).toBe("Ms. Yu");
    expect(name(counsellorFor("Lee"))).toBe("Mr. Lee");
    expect(name(counsellorFor("Lin"))).toBe("Mr. Annett");
    expect(name(counsellorFor("Moore"))).toBe("Ms. Twiddy");
    expect(name(counsellorFor("Patel"))).toBe("Ms. Webster");
    expect(name(counsellorFor("Singh"))).toBe("Ms. Sterrett");
    expect(name(counsellorFor("Zhang"))).toBe("Ms. Sacranie");
  });
  it("asks for a first initial where a last name is split", () => {
    expect(counsellorFor("Wang")).toBe("initial");
    expect(name(counsellorFor("Wang", "T"))).toBe("Ms. Sterrett");
    expect(name(counsellorFor("Wang", "Victor"))).toBe("Ms. Sacranie");
    expect(name(counsellorFor("Li", "L"))).toBe("Mr. Lee");
    expect(name(counsellorFor("Li", "M"))).toBe("Mr. Annett");
    expect(counsellorFor("  ")).toBeNull();
  });
});

describe("the school day", () => {
  it("knows the period at a given time", () => {
    expect(bellNow(9 * 60)).toEqual({ now: 1, next: 2 });
    expect(bellNow(9 * 60 + 32)).toEqual({ now: null, next: 2 });
    expect(bellNow(15 * 60)).toEqual({ now: null, next: null });
  });
  it("knows breaks and when school is back", () => {
    expect(isSchoolDay("2026-12-18")).toBe(true);
    expect(isSchoolDay("2026-12-23")).toBe(false);
    expect(nextSchoolDay("2026-12-20")).toBe("2027-01-04");
    expect(nextDayOff("2026-12-20")?.name).toBe("Winter break");
    expect(nextDayOff("2026-12-22")?.name).toBe("PA day");
  });
});

describe("staff search", () => {
  it("finds people by name or by subject", () => {
    expect(searchStaff("webster").flatMap((d) => d.people.map((p) => p[0]))).toContain("Ms. K. Webster");
    expect(searchStaff("math")[0].dept).toBe("Math");
    expect(searchStaff("zzzz")).toEqual([]);
  });
});

it("only counts down to a bell during a scheduled school day", () => {
  expect(bellCountdown("2026-12-17", 489)).toBeUndefined();
  expect(bellCountdown("2026-12-17", 569)).toBe("Period 1 · 1 min left");
  expect(bellCountdown("2026-12-17", 570)).toBe("Period 2 in 5 min");
  expect(bellCountdown("2026-12-17", 890)).toBeUndefined();
  expect(bellCountdown("2026-12-20", 540)).toBeUndefined();
  expect(bellCountdown("2026-12-25", 540)).toBeUndefined();
});
