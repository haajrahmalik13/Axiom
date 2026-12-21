import type { Route, Step } from "./directions";
import { stairs, type Floor, type Point } from "./school";

// York Region Building Footprint, BUILDINGID 224899, retrieved Dec 18 2026.
// Contains public sector information made available under The Regional
// Municipality of York's Open Data Licence. See README for the source and transform.
// Metres in a local frame with Bur Oak Avenue at the bottom. No world coordinates.
export const outline: Point[] = [
  [0, 0], [0, 12.45], [4.66, 12.45], [4.66, 21.08], [40.01, 21.08], [40.01, 35.72],
  [31.6, 35.72], [31.59, 40.35], [25.13, 40.35], [25.12, 75.68], [29.22, 75.68],
  [29.22, 79.45], [30.32, 79.45], [30.32, 106.29], [64.79, 106.29], [64.79, 108.37],
  [90.74, 108.37], [90.74, 112.61], [100.55, 112.61], [100.55, 103.89], [121.27, 103.89],
  [121.27, 95.86], [132.23, 95.86], [132.23, 91.33], [136.83, 91.33], [136.83, 64.67],
  [142.02, 64.67], [142.02, 39.57], [134.41, 39.57], [134.42, 35.22], [122.07, 35.22],
  [122.07, 8.04], [104.68, 8.04], [104.68, 8.67], [100.51, 8.67], [100.51, 5.07],
  [91.18, 5.07], [91.17, 17.36], [74.56, 17.36], [74.56, 5.14], [65.26, 5.14],
  [65.26, 8.94], [61.04, 8.94], [61.04, 8.47], [39.99, 8.47], [39.99, 0],
];

// Width of the schematic plan from the west stairs to the east wing.
// The photo is distorted, so this gives only a rough walking scale.
export const planScale = (968 - 13) / 142.02;

// Keep just the bends on this floor. A stair is a hand-off between maps,
// never a line through the air. The route graph crosses at most once.
export function floorPath(route: Route | undefined, floor: Floor): Point[] {
  const points: Point[] = [];
  for (const p of route?.path ?? []) {
    if (p.floor !== floor) continue;
    const a = points.at(-2), b = points.at(-1);
    if (a && b && ((a[0] === b[0] && b[0] === p.x) || (a[1] === b[1] && b[1] === p.y))) points.pop();
    points.push([p.x, p.y]);
  }
  return points;
}

export function stepPath(step: Step | undefined, floor: Floor): Point[] {
  if (!step || step.from.floor !== floor || step.to.floor !== floor) return [];
  return [[step.from.x, step.from.y], [step.to.x, step.to.y]];
}

// Visually connect the hallway stop to the edge of the stairwell. The
// short lead-in is not another walking step or a distance measurement.
export function displayPath(route: Route | undefined, floor: Floor): Point[] {
  const path = floorPath(route, floor);
  const transfer = route?.steps.find(s => s.from.floor !== s.to.floor);
  if (!transfer || !path.length) return path;
  const { x, y } = transfer.from;
  const stair = stairs.find(s => s.at[0] === x && s.at[1] === y);
  if (!stair) return path;
  const [a, b, w, d] = stair.box;
  const edge: Point = [Math.max(a, Math.min(a + w, x)), Math.max(b, Math.min(b + d, y))];
  if (x === edge[0] && y === edge[1]) return path;
  if (transfer.from.floor === floor) path.push(edge);
  else path.unshift(edge);
  return path;
}

// Round only the last few plan units of a turn, inside the hallway.
export function walkingLine(points: Point[]) {
  if (points.length < 2) return "";
  let path = "M" + points[0];
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i], a = points[i - 1], b = points[i + 1];
    const distance = ([u, v]: Point) => Math.hypot(u - x, v - y);
    const radius = Math.min(10, distance(a) / 2, distance(b) / 2);
    if (!radius) continue;
    const towards = (p: Point) => {
      const t = radius / distance(p);
      return [x + t * (p[0] - x), y + t * (p[1] - y)];
    };
    path += " L" + towards(a) + " Q" + points[i] + " " + towards(b);
  }
  return path + " L" + points.at(-1);
}
