import { expect, it } from "vitest";
import { projection } from "./projection";
import { places, stairs } from "./school";

it("keeps both floors and route markers inside the viewport at every rotation stop", () => {
  for (const floor of [1, 2] as const) {
    const expected = places.filter(p => p.floor === floor);
    for (let angle = -24; angle < 336; angle += 30) {
      const { rooms, point } = projection(floor, angle);
      expect(new Set(rooms)).toEqual(new Set(expected));
      const points = stairs.map(stair => point(...stair.at));
      for (const place of rooms) {
        const [x, y, w, h] = place.box;
        points.push(point(...place.stop), point(x, y, 29), point(x + w, y, 29),
          point(x, y + h, 29), point(x + w, y + h, 29));
      }
      expect(points.every(([x, y]) => x >= 0 && y >= 0 && x <= 1000 && y <= 765)).toBe(true);
    }
  }
});

it("aligns wall vertices with the transformed roof, keeping labels above the ground", () => {
  const { plane, point } = projection(1, -24);
  const [a,b,c,d,e,f] = plane(19).slice(7, -1).split(" ").map(Number);
  const [x,y] = point(600, 530, 19);
  expect(x).toBeCloseTo(a * 600 + c * 530 + e);
  expect(y).toBeCloseTo(b * 600 + d * 530 + f);
  expect(y).toBeLessThan(point(600, 530)[1]);
});
