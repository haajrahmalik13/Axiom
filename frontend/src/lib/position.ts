import { byId, type Point } from "./school";

export interface Fix { latitude: number; longitude: number; accuracy: number }
export type Anchors = [Fix, Fix];
const main = byId.get("Main entrance")!.stop;
const west = byId.get("West entrance")!.stop;

// Local tangent plane in metres. Both coordinate systems use positive y down.
function offset(a: Fix, b: Fix): Point {
  return [(b.longitude - a.longitude) * 111320 * Math.cos(a.latitude * Math.PI / 180),
    (a.latitude - b.latitude) * 111320];
}
export function usable(f: Fix) {
  return Math.abs(f.latitude) <= 90 && Math.abs(f.longitude) <= 180 && f.accuracy >= 0 && f.accuracy <= 25;
}
export function aligned(a: Fix, b: Fix) {
  const baseline = Math.hypot(...offset(a,b));
  return usable(a) && usable(b) && baseline > Math.max(25, 2 * (a.accuracy + b.accuracy)) && baseline < 300;
}

export function configuredAnchors(raw?: string): Anchors | undefined {
  if (!raw) return;
  const values = raw.split(",").map(s => s.trim() ? Number(s) : NaN);
  if (values.length !== 4) return;
  const [lat1,lon1,lat2,lon2] = values;
  const a = { latitude: lat1, longitude: lon1, accuracy: 0 };
  const b = { latitude: lat2, longitude: lon2, accuracy: 0 };
  if (aligned(a,b)) return [a,b];
}

// A two-point similarity transform is approximate on a hand-traced plan.
// Never clamp a distant reading onto the nearest classroom.
export function locate([a,b]: Anchors, fix: Fix) {
  if (!aligned(a,b) || !usable(fix)) return;
  const [u,v] = offset(a,b);
  const [x,y] = offset(a,fix);
  const dx = west[0] - main[0], dy = west[1] - main[1];
  const length2 = u*u + v*v;
  const along = (x*u + y*v) / length2, across = (y*u - x*v) / length2;
  const px = main[0] + dx*along - dy*across;
  const py = main[1] + dy*along + dx*across;
  if (px < 0 || px > 1000 || py < 0 || py > 765) return;
  return { x: px, y: py, radius: fix.accuracy * Math.hypot(dx,dy) / Math.sqrt(length2) };
}
