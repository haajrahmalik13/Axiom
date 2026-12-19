import { outline, planScale } from "./peths";
import { usable, type Fix } from "./position";
import type { Point } from "./school";

// Inverse reference for York Region building 224899. The first vertex is
// the local origin, with east and south rotated to the long walls of PETHS.
const angle = (-17.553283 * Math.PI) / 180;
export function buildingPoint(fix: Fix): Point {
  const east = (fix.longitude + 79.314314096) * 80345;
  const south = (43.890454711 - fix.latitude) * 111130;
  return [east * Math.cos(angle) + south * Math.sin(angle), south * Math.cos(angle) - east * Math.sin(angle)];
}

// Signed distance in metres to the actual outline, including recessed wings.
// Negative inside. Checking the bounding box would also admit parking areas.
function distanceToWall([x, y]: Point) {
  let inside = false,
    distance = Infinity;
  for (let i = 0; i < outline.length; i++) {
    const [ax, ay] = outline[i],
      [bx, by] = outline[(i + 1) % outline.length];
    const dx = bx - ax,
      dy = by - ay;
    if (ay > y !== by > y && x < ax + (dx * (y - ay)) / dy) inside = !inside;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    distance = Math.min(distance, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return inside ? -distance : distance;
}

export const freshness = 30_000;
export function schoolCheck(fix: Fix, age: number) {
  if (
    !(age >= 0 && age < freshness) ||
    !(Math.abs(fix.latitude) <= 90 && Math.abs(fix.longitude) <= 180) ||
    !Number.isFinite(fix.accuracy) ||
    fix.accuracy < 0
  )
    return "stale";
  const distance = distanceToWall(buildingPoint(fix));
  // Allow a few metres at the doors. Don't call a student off-site if
  // their uncertainty circle overlaps the building.
  if (distance > fix.accuracy + 5) return "outside";
  if (!usable(fix) || distance > 5) return "uncertain";
  return "near";
}

// Fit the schematic independently along each axis at recognizable doors
// and hallways. The traced plan is distorted, especially in the west wing.
function interpolate(v: number, anchors: Point[]) {
  const i = anchors.findIndex(([at], index) => index > 0 && at >= v);
  const j = i < 0 ? anchors.length - 1 : i;
  const [a, start] = anchors[j - 1],
    [b, end] = anchors[j];
  return start + ((v - a) / (b - a)) * (end - start);
}

export function schoolPin(fix: Fix) {
  const [u, v] = buildingPoint(fix);
  const x = interpolate(u, [
    [0, 13],
    [25.12, 217],
    [47.4, 300],
    [95.7, 600],
    [142.02, 968],
  ]);
  const y = interpolate(v, [
    [0, 53],
    [38, 310],
    [75.68, 530],
    [112.61, 704],
  ]);
  if (x < 0 || x > 1000 || y < 0 || y > 765) return;
  return { x, y, radius: fix.accuracy * planScale };
}

// GPS is only a sanity check. Leave room for drift and the distorted drawing.
// A door confirmed by the student always wins over a noisy estimate.
export function farFromRoute(fix: Fix, spot: { x: number; y: number }) {
  const pin = schoolPin(fix);
  return !!pin && Math.hypot(spot.x - pin.x, spot.y - pin.y) > pin.radius + 20 * planScale;
}

export type SchoolStatus = ReturnType<typeof schoolCheck>;

// What a new reading does to a walk in progress. Before PETHS is confirmed,
// anything but "near" stops. After that, with `hold`, a fuzzy or old reading
// only marks GPS as weak: indoors that's normal, and guidance runs on steps
// and taps. A confident off-site reading always stops.
export function afterReading(status: SchoolStatus, confirmed: boolean, hold: boolean): "accept" | "weak" | "end" {
  if (status === "near") return "accept";
  if (status === "outside" || !confirmed || !hold) return "end";
  return "weak";
}
