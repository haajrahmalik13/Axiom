/**
 * Pip, the buddy who floats over the app: where it is, how it bounces, and
 * what it tells you. Plain functions, so the component stays small and this
 * part can be tested.
 */
import type { Item } from "../types";
import type { Mood } from "./buddy";
import { daySlots } from "./day";
import { ideasFor } from "./dayview";
import { presentTitle } from "./present";
import { dayName } from "./time";
import * as focus from "./focus";

export interface Body { x: number; y: number; vx: number; vy: number }
export interface Box { w: number; h: number; size: number }

const BOUNCE = 0.62;  // how much speed a wall gives back
const KEEP = 0.16;    // how much speed is left after a second of gliding
const REST = 14;      // px/s: slower than this counts as stopped

/**
 * One step of a thrown Pip: it glides, slows down, and bounces off the edges
 * of the window. Returns where it is now, and which way it hit a wall (for a squish).
 */
export function step(b: Body, box: Box, dt: number): { body: Body; hit: "x" | "y" | null; resting: boolean } {
  const keep = Math.pow(KEEP, dt);
  let vx = b.vx * keep, vy = b.vy * keep;
  let x = b.x + vx * dt, y = b.y + vy * dt;
  const maxX = Math.max(0, box.w - box.size), maxY = Math.max(0, box.h - box.size);
  let hit: "x" | "y" | null = null;
  if (x < 0 || x > maxX) { x = x < 0 ? 0 : maxX; vx = -vx * BOUNCE; hit = "x"; }
  if (y < 0 || y > maxY) { y = y < 0 ? 0 : maxY; vy = -vy * BOUNCE; hit = "y"; }
  const resting = Math.hypot(vx, vy) < REST;
  const fast = Math.hypot(b.vx, b.vy) > 160;
  return { body: { x, y, vx: resting ? 0 : vx, vy: resting ? 0 : vy }, hit: fast ? hit : null, resting };
}

/**
 * Where Pip goes when the window changes size: it keeps its distance from the
 * nearest side and the nearest top or bottom, so a Pip in the bottom right
 * corner stays there.
 */
export function refit(p: { x: number; y: number }, from: Box, to: Box) {
  const right = p.x + from.size / 2 > from.w / 2, low = p.y + from.size / 2 > from.h / 2;
  return inside({
    x: right ? to.w - (from.w - p.x) : p.x,
    y: low ? to.h - (from.h - p.y) : p.y,
  }, to);
}

/** Keep Pip inside the window, e.g. after the window gets smaller. */
export const inside = (p: { x: number; y: number }, box: Box) => ({
  x: Math.min(Math.max(0, p.x), Math.max(0, box.w - box.size)),
  y: Math.min(Math.max(0, p.y), Math.max(0, box.h - box.size)),
});

/** Where Pip's eyes look: toward the pointer, at most a few px. */
export function look(from: { x: number; y: number }, to: { x: number; y: number }, reach = 2.6) {
  const dx = to.x - from.x, dy = to.y - from.y;
  const d = Math.hypot(dx, dy) || 1;
  const k = Math.min(1, d / 220) * reach;
  return { x: (dx / d) * k, y: (dy / d) * k };
}

export interface Note { text: string; mood: Mood; itemId: string | null }

/** What Pip says when you tap it: the timer if it's going, else your day. */
export function pipNote(items: Item[], today: string, timer: focus.Timer, now: number): Note {
  if (focus.running(timer)) {
    const left = focus.clock(focus.remaining(timer, now));
    return timer.phase === "focus"
      ? { mood: "calm", text: `${left} left. You're doing great, keep going.`, itemId: timer.itemId }
      : { mood: "happy", text: `Break: ${left} left. Stretch and drink some water.`, itemId: null };
  }
  const open = daySlots(items, today).filter((s) => !s.done);
  const first = open.find((s) => s.kind === "deadline") ?? open[0];
  if (first) {
    const more = open.length - 1;
    return { mood: "curious", itemId: first.item.id,
      text: `Today: ${presentTitle(first.item).title}${more > 0 ? `, and ${more} more` : ""}.` };
  }
  const next = ideasFor(items, today)[0];
  if (next) {
    const when = dayName(next.due, today);
    return { mood: "calm", itemId: next.item.id,
      text: `Nothing due today. Next: ${presentTitle(next.item).title}, ${when === "Tomorrow" ? "tomorrow" : when}.` };
  }
  return { mood: "happy", text: "Nothing due this week. Enjoy it!", itemId: null };
}

const KEY = "axiom:pip";

export interface Saved { x: number; y: number; tucked: boolean }

export function loadPip(): Saved | null {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return raw && typeof raw.x === "number" && typeof raw.y === "number" ? { x: raw.x, y: raw.y, tucked: !!raw.tucked } : null;
  } catch { return null; }
}

export function savePip(s: Saved) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ }
}
