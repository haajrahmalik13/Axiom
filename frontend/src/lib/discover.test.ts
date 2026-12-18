import { expect, it } from "vitest";
import { categories, directory, matchesListing, similarToSaved } from "./discover";

it("offers sourced entries for each category with unique bookmark ids", () => {
  expect(new Set(directory.map(d => d.id)).size).toBe(directory.length);
  expect(new Set(directory.map(d => d.category))).toEqual(new Set(Object.keys(categories)));
  for (const d of directory) {
    expect(new URL(d.link).protocol).toBe("https:");
    if (d.deadline) expect(d.deadline.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  }
});

it("combines school region, interest and keyword filters", () => {
  const find = (area: string, category = "", query = "") => directory.filter(d => matchesListing(d,area,category,query)).map(d => d.id);
  expect(find("York Region", "Co-op", "YRDSB hospital")).toContain("placements");
  expect(find("York Region")).toContain("rhpl");
  expect(find("York Region")).not.toContain("brampton");
  expect(find("GTA", "Volunteering")).toContain("brampton");
  expect(find("GTA")).not.toContain("loran");
  expect(find("Markham","Jobs","SWIM")).toContain("markham-pool");
});

it("prioritizes similar types and areas without hiding the other options", () => {
  const ranked = similarToSaved(directory, ["rhpl"]);
  expect(ranked[0].id).toBe("richmondhill");
  expect(ranked.at(-1)?.id).toBe("rhpl");
  expect(ranked).toHaveLength(directory.length);
});
