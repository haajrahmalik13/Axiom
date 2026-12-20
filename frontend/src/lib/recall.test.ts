import { expect, it } from "vitest";
import { makePrompt, noteLines, noteTokens, sampleNotes, suggestedBlank } from "./recall";

it("keeps examples usable even before a student has a deck", () => {
  expect(noteLines(sampleNotes).map(line => makePrompt(line, suggestedBlank(line))?.back))
    .toEqual(["metaphor", "simile", "Personification"]);
});

it("hides every occurrence of the chosen word without changing the rest of the note", () => {
  const line = "Énergie – énergie cinétique";
  expect(makePrompt(line, 1)).toEqual({front:"____ – ____ cinétique", back:"Énergie"});
  expect(makePrompt(line, -1)).toBeNull();
  expect(makePrompt("Alone", 1)).toBeNull();
  expect(makePrompt(line, 2)).toBeNull();
});

it("preserves signs, decimal points, units and punctuation", () => {
  const line = "The change was −3.5%.";
  expect(makePrompt(line, noteTokens(line).indexOf("−3.5%"))).toEqual({front:"The change was ____.", back:"−3.5%"});
  expect(noteLines("• " + line + "\n- The change was 7%.")).toEqual([line, "The change was 7%."]);
});
