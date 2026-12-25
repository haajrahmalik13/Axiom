import { describe, expect, it } from "vitest";
import { HOLIDAYS, candlesLit, easter, holidaysOn, orthodoxEaster } from "./holidays";
import { addDays } from "./time";

const ids = (iso: string, minutes?: number) => holidaysOn(iso, minutes).map((h) => h.id);
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

describe("holidays", () => {
  it("knows the Canadian ones", () => {
    const dates: Record<string, string> = {
      "2026-12-25": "christmas", "2027-01-01": "new-year", "2027-02-15": "family-day", "2027-05-24": "victoria-day",
      "2026-05-18": "victoria-day", "2027-07-01": "canada-day", "2027-09-06": "labour-day", "2027-09-30": "truth-and-reconciliation",
      "2026-10-12": "thanksgiving", "2026-10-31": "halloween", "2026-11-11": "remembrance-day", "2027-05-09": "mothers-day",
      "2027-06-20": "fathers-day", "2027-06-27": "pride", "2027-06-28": "last-day",
    };
    for (const [iso, id] of Object.entries(dates)) expect(ids(iso)[0], iso).toBe(id);
  });

  it("knows the ones that move, checked against published 2026-2028 dates", () => {
    const dates: [string, string][] = [
      ["2027-02-06", "lunar-new-year"], ["2027-09-15", "mid-autumn"], ["2027-02-08", "ramadan"], ["2027-03-09", "eid-al-fitr"],
      ["2027-05-16", "eid-al-adha"], ["2027-03-26", "good-friday"], ["2027-03-28", "easter"], ["2027-05-02", "orthodox-easter"],
      ["2026-12-05", "hanukkah"], ["2027-12-25", "hanukkah"], ["2027-03-23", "purim"], ["2028-03-12", "purim"], ["2027-04-22", "passover"],
      ["2027-10-02", "rosh-hashanah"], ["2027-10-11", "yom-kippur"], ["2026-11-08", "diwali"], ["2027-10-29", "diwali"],
      ["2027-03-22", "holi"], ["2027-05-20", "vesak"], ["2027-04-14", "vaisakhi"], ["2027-03-20", "nowruz"],
    ];
    for (const [iso, id] of dates) expect(ids(iso), iso).toContain(id);
    expect([easter(2026), easter(2028), orthodoxEaster(2026)]).toEqual(["2026-04-05", "2028-04-16", "2026-04-12"]);
  });

  it("starts Hanukkah at sundown and lights one more candle each evening", () => {
    expect(ids("2026-12-04", 12 * 60)).toEqual([]);
    expect(ids("2026-12-04", 18 * 60)).toEqual(["hanukkah"]);
    expect(candlesLit("2026-12-04", 18 * 60)).toBe(1);
    expect(candlesLit("2026-12-05", 18 * 60)).toBe(2);
    expect(candlesLit("2026-12-11", 18 * 60)).toBe(8);
    expect(ids("2026-12-13")).not.toContain("hanukkah");
  });

  it("puts the bigger day first, and Eid ends Ramadan", () => {
    expect(ids("2026-12-26")).toEqual(["kwanzaa", "boxing-day"]);
    expect(ids("2027-03-09")).toEqual(["eid-al-fitr"]);
    expect(ids("2027-02-14")[0]).toBe("valentines");
  });

  it("every holiday happens in the next school years, reads well on dark pages and has its own id", () => {
    const seen = new Set<string>();
    for (let d = "2026-08-01"; d < "2028-01-01"; d = addDays(d, 1)) ids(d, 20 * 60).forEach((id) => seen.add(id));
    expect(HOLIDAYS.filter((h) => !seen.has(h.id)).map((h) => h.id)).toEqual([]);
    expect(new Set(HOLIDAYS.map((h) => h.id)).size).toBe(HOLIDAYS.length);
    for (const h of HOLIDAYS) expect((luminance(h.accent) + 0.05) / (luminance("#272339") + 0.05), h.id).toBeGreaterThan(5.5);
  });

  it("keeps days of mourning plain", () => {
    for (const id of ["remembrance-day", "truth-and-reconciliation", "good-friday", "yom-kippur", "holocaust-remembrance"]) {
      const h = HOLIDAYS.find((x) => x.id === id)!;
      expect(h.quiet).toBe(true);
      expect(h.hat).toBeUndefined();
    }
  });
});
