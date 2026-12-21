import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { progress } from "../lib/xp";
import { DayScene } from "./DayScene";
import { PlayerCard } from "./PlayerCard";
import { PracticeStart } from "./PracticeStart";

it("keeps the two sky controls separate from the route to class", () => {
  const html = renderToStaticMarkup(<DayScene light="day" destination="Gym A" onFly={() => {}} onMap={() => {}} />);
  expect(html.match(/<button/g)).toHaveLength(3);
  expect(html).toContain('aria-label="School window lights"');
  expect(html).toContain('aria-label="Fly a paper plane and change the sky"');
  expect(html).toContain('aria-label="School map · Directions to Gym A"');
});

it("starts the level meter at zero and leaves the badge collection in Recap", () => {
  const initial = progress([], [], "2026-12-17");
  const html = renderToStaticMarkup(<PlayerCard progress={initial} onRecap={() => {}} />);
  expect(html).toContain('value="0"');
  expect(html).toContain(`0 / ${initial.badges.length} badges`);
  expect(html).toContain("My recap");
});

it("lets students use the study lamp even before choosing a practice topic", () => {
  const html = renderToStaticMarkup(<PracticeStart onSelect={() => {}} onStart={() => {}} />);
  expect(html).toContain('aria-label="Study lamp"');
  expect(html).toContain("Choose topic");
});
