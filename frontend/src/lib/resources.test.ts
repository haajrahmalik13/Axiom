import { describe, expect, it } from "vitest";
import { warmupFor, CURRICULUM, filterResources, RESOURCES, subjects } from "./resources";
import { subjectOf } from "./study";

describe("Study Hub resource library", () => {
  it("provides distinct HTTPS links and self-checks for every subject", () => {
    expect(CURRICULUM).toMatch(/^https:\/\//);
    expect(Object.keys(RESOURCES).sort()).toEqual(Object.keys(subjects).sort());
    for (const resources of Object.values(RESOURCES)) {
      expect(resources.length).toBeGreaterThanOrEqual(3);
      expect(new Set(resources.map(r => r.url)).size).toBe(resources.length);
      for (const r of resources) {
        expect(new URL(r.url).protocol).toBe("https:");
        for (const value of [r.what, r.question, r.answer]) expect(value.length).toBeGreaterThan(12);
      }
    }
  });

  it.each([
    ["Grade 10 Computer Technology", "", "Logic gates"],
    ["Computer Science", "", "Python"],
    ["TEJ2O1-3", "Circuits test", "parallel circuits"],
    ["TEJ2O", "Binary conversion", "Binary numbers"],
    ["ICS3U", "", "Python"],
    ["MPM2D", "Quadratics quiz", "Quadratics"],
    ["MCV4U", "", "Calculus"],
    ["SNC2D", "Optics and refraction", "Light"],
    ["SBI3U", "", "Inheritance"],
    ["Grade 10 English ENG2D1-3", "Poetry analysis", "poetry"],
    ["English", "MLA", "citations"],
    ["Social Sciences", "Psychology", "Psychology"],
    ["GLC2O", "", "résumé"],
  ])("prioritizes %s with topic '%s'", (course, upcoming, expected) => {
    const first = filterResources(subjectOf(course), course, upcoming, "", "")[0];
    expect(first.resource.name).toContain(expected);
  });

  it("keeps advanced courses out of the initial Grade 10 math suggestions", () => {
    for (const course of ["Grade 10 Math", "MPM2D1-3"]) {
      const initial = filterResources("math", course, "Quadratics quiz", "", "").filter(r => r.score > 0);
      expect(initial[0].resource.name).toContain("Quadratics");
      expect(initial.some(r => r.resource.name.includes("Calculus"))).toBe(false);
    }
  });

  it("searches the chosen subject and type, ignoring accents and case", () => {
    const find = (format: string) => filterResources("french", "", "", "PASSE compose", format);
    expect(find("Lesson").map(x => x.resource.name)).toEqual(["Passé composé"]);
    expect(find("Tool")).toEqual([]);
    expect(filterResources("math", "", "", "poetry", "")).toEqual([]);
  });
});

it("matches the warm-up to the next topic and skips unknown subjects without a match", () => {
  const day = "2026-12-17";
  expect(warmupFor("computing", "Grade 10 Computer Technology", "Circuits test", day)?.name).toContain("parallel circuits");
  expect(warmupFor("other", "Personal", "", day)).toBeUndefined();
});
