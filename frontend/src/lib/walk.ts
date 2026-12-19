/**
 * Walking a route with the camera: where you are along it, what comes next,
 * and counting steps.
 *
 * Phone GPS cannot determine a room or floor. Route progress is moved
 * forward by counted steps and corrected at turns (by the student's taps, or
 * when they turn to face the next hallway near a corner). Plan units are
 * turned into metres with an estimate of the school's size.
 */
import type { Route, Step } from "./directions";
import type { Floor, Place } from "./school";

import { planScale } from "./peths";

export const UNITS_PER_METRE = planScale;
export const STEP_METRES = 0.7;     // an average walking step

interface Point { x: number; y: number }
export interface Leg { floor: Floor; points: Point[]; start: number; length: number }
export interface WalkPlan {
  legs: Leg[];
  length: number;
  steps: { step: Step; start: number; end: number }[];
}

const metres = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y) / UNITS_PER_METRE;

/** Split a route into one leg per floor, with distances in metres. */
export function planWalk(route: Route): WalkPlan {
  const legs: Leg[] = [];
  const along = new Map<object, number>();   // distance at each stop
  let total = 0;
  route.path.forEach((stop, i) => {
    const prev = route.path[i - 1];
    if (!prev || prev.floor !== stop.floor) {
      legs.push({ floor: stop.floor, points: [{ x: stop.x, y: stop.y }], start: total, length: 0 });
    } else {
      const leg = legs[legs.length - 1];
      const last = leg.points[leg.points.length - 1];
      const d = metres(last, stop);
      if (d > 0) {
        leg.points.push({ x: stop.x, y: stop.y });
        leg.length += d;
        total += d;
      }
    }
    along.set(stop, total);
  });
  const steps = route.steps.map((step) => ({ step, start: along.get(step.from) ?? 0, end: along.get(step.to) ?? 0 }));
  return { legs, length: total, steps };
}

export interface Spot { leg: number; floor: Floor; x: number; y: number; dx: number; dy: number }

/** The point `d` metres along the walk, and the direction of travel there. */
export function spotAt(walk: WalkPlan, d: number, legHint?: number): Spot {
  const clamped = Math.max(0, Math.min(walk.length, d));
  let index = walk.legs.findIndex((leg) => clamped <= leg.start + leg.length + 1e-6);
  if (index < 0) index = walk.legs.length - 1;
  if (legHint !== undefined && legHint > index && clamped >= walk.legs[legHint].start - 1e-6) index = legHint;
  const leg = walk.legs[index];
  let rest = clamped - leg.start;
  const pts = leg.points;
  if (pts.length === 1) return { leg: index, floor: leg.floor, ...pts[0], dx: 0, dy: -1 };
  for (let i = 1; i < pts.length; i++) {
    const seg = metres(pts[i - 1], pts[i]);
    const [dx, dy] = [(pts[i].x - pts[i - 1].x), (pts[i].y - pts[i - 1].y)];
    const len = Math.hypot(dx, dy);
    if (rest <= seg + 1e-6 || i === pts.length - 1) {
      const t = seg ? Math.min(1, rest / seg) : 0;
      return { leg: index, floor: leg.floor, x: pts[i - 1].x + dx * t, y: pts[i - 1].y + dy * t, dx: dx / len, dy: dy / len };
    }
    rest -= seg;
  }
  throw new Error("unreachable");
}

export type Turn = "left" | "right" | "around" | "up" | "down" | "arrive";
export interface Next { turn: Turn; at: number; x: number; y: number; dx: number; dy: number }

/** Which way a walker heading (ax, ay) turns to head (bx, by), on the plan (y points down). */
export function turnBetween(ax: number, ay: number, bx: number, by: number): Turn | null {
  const dot = ax * bx + ay * by;
  if (dot > 0.866) return null;                       // under 30°: keep going
  if (dot < -0.7) return "around";
  return ax * by - ay * bx > 0 ? "right" : "left";
}

/** The next thing to do after `d` metres: a turn, the stairs, or arriving. */
export function nextTurn(walk: WalkPlan, d: number, legIndex: number): Next {
  const leg = walk.legs[legIndex];
  let at = leg.start;
  for (let i = 1; i < leg.points.length; i++) {
    const [a, b] = [leg.points[i - 1], leg.points[i]];
    at += metres(a, b);
    const c = leg.points[i + 1];
    if (!c || at <= d + 1e-6) continue;
    const [l1, l2] = [Math.hypot(b.x - a.x, b.y - a.y), Math.hypot(c.x - b.x, c.y - b.y)];
    const [ax, ay, bx, by] = [(b.x - a.x) / l1, (b.y - a.y) / l1, (c.x - b.x) / l2, (c.y - b.y) / l2];
    const turn = turnBetween(ax, ay, bx, by);
    if (turn) return { turn, at, x: b.x, y: b.y, dx: bx, dy: by };
  }
  const end = leg.points[leg.points.length - 1];
  const after = walk.legs[legIndex + 1];
  const last = spotAt(walk, leg.start + leg.length, legIndex);
  if (after) return { turn: after.floor > leg.floor ? "up" : "down", at: leg.start + leg.length, x: end.x, y: end.y, dx: last.dx, dy: last.dy };
  return { turn: "arrive", at: walk.length, x: end.x, y: end.y, dx: last.dx, dy: last.dy };
}

/** The written step the walker is on. */
export function stepAt(walk: WalkPlan, d: number, legIndex: number): Step | undefined {
  const floor = walk.legs[legIndex].floor;
  const onFloor = walk.steps.filter((s) => s.step.to.floor === floor && s.step.from.floor === floor);
  return (onFloor.find((s) => d < s.end - 0.3) ?? onFloor[onFloor.length - 1])?.step;
}

/** Where to put the destination pin: the point of the room nearest the hallway. */
export function doorOf(place: Place): Point {
  const [x, y, w, h] = place.box;
  const [sx, sy] = place.stop;
  return { x: Math.min(x + w, Math.max(x, sx)), y: Math.min(y + h, Math.max(y, sy)) };
}

/** three.js yaw (camera looks down -Z) that faces plan direction (dx, dy), with plan y as world Z. */
export const yawOf = (dx: number, dy: number) => Math.atan2(-dx, -dy);

/** The smallest signed difference between two angles, in (-π, π]. */
export function angleDiff(a: number, b: number) {
  let d = (a - b) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d <= -Math.PI) d += 2 * Math.PI;
  return d;
}

/** Distances the way people say them. */
export function aboutMetres(m: number) {
  if (m < 3) return "a few metres";
  const step = m < 20 ? 1 : 5;
  return `${Math.round(m / step) * step} m`;
}

/**
 * Counts steps from the phone's acceleration. Gravity is tracked as a slow
 * average; a step is a bump well above it, at most about three a second.
 */
export class StepCounter {
  private base = 9.81;
  private high = false;
  private last = -Infinity;
  push(time: number, x: number, y: number, z: number): boolean {
    const m = Math.hypot(x, y, z);
    this.base += (m - this.base) * 0.03;
    const v = m - this.base;
    if (!this.high && v > 1.1 && time - this.last > 300) {
      this.high = true;
      this.last = time;
      return true;
    }
    if (this.high && v < 0.25) this.high = false;
    return false;
  }
}

// A student standing outside a classroom can use the door to orient themselves.
export function firstDirection(place: Place, step: Step) {
  const {from, to, text} = step;
  if (!text.startsWith("Head ") || place.zone === "entry") return text;
  const door = doorOf(place);
  const cross = (to.x-from.x)*(door.y-from.y) - (to.y-from.y)*(door.x-from.x);
  if (!cross) return text;
  const side = cross > 0 ? "right" : "left";
  return text.replace(/^Head (up|down|left on|right on) the map/, "Keep " + place.name + " on your " + side + " and walk");
}
