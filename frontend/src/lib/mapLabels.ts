import type { Floor, Point } from "./school";

// Exterior points are approximate local metres on the York Region outline.
// Stair symbols mark indoor connections under the roof, never outside doors.
// Key by the upstairs landing, which is unique even for the caretaker stairs.
export const roofStairs: Record<string, Point> = {
  "255": [2.8, 9],
  "247": [63, 13],
  "226": [102, 13],
  "251": [35, 38],
  "216": [129, 38],
  "204": [117, 100],
  "236": [85, 51],
  "207": [101, 76],
};

export const entrances: Record<string, Point> = {
  "Main entrance": [95.7, 114],
  "West entrance": [27, 76],
  "Music entrance": [47.4, 107],
};

export interface Wing {
  name: string;
  target: Point;
  label: Point;
  overviewOnly?: boolean;
}

// Anchor the headings in open space so they don't displace room numbers.
export function floorHeadings(level: Floor): Wing[] {
  return [
    { name: level === 1 ? "English" : "French", target: [160, 126], label: [160, -12] },
    { name: "Science", target: [571, 210], label: level === 1 ? [742, 31] : [562, 20] },
    ...(level === 1 ? [{ name: "Portables", target: [530, -14] as Point, label: [530, -14] as Point, overviewOnly: true }] : []),
    ...((level === 2
      ? [
          { name: "Math", target: [380, 205], label: [380, 15] },
          { name: "Art", target: [729, 414], label: [729, 414], overviewOnly: true },
          { name: "History", target: [919, 533], label: [919, 533], overviewOnly: true },
        ]
      : [
          { name: "Gyms", target: [445, 440], label: [445, 440], overviewOnly: true },
          { name: "Library", target: [728, 441], label: [728, 441], overviewOnly: true },
          { name: "Cafeteria", target: [484, 640], label: [484, 640], overviewOnly: true },
        ]) as Wing[]),
  ];
}

export const roofWings: { name: string; at: Point; floor: Floor; target: Point }[] = [
  { name: "English", at: [20, 9], floor: 1, target: [160, 126] },
  { name: "Science", at: [82, 29], floor: 1, target: [571, 210] },
  { name: "Gyms", at: [64, 63], floor: 1, target: [445, 440] },
  { name: "Library", at: [107, 65], floor: 1, target: [728, 441] },
  { name: "Cafeteria", at: [73, 94], floor: 1, target: [484, 640] },
  { name: "Math", at: [50, 23], floor: 2, target: [380, 205] },
  { name: "Art", at: [107, 81], floor: 2, target: [729, 414] },
];

export type Bounds = [left: number, top: number, right: number, bottom: number];
export type Marker = "stair" | "entry" | "wing" | "room" | "fixed";

// Try nearby positions in priority order. Keep room tags inside their rooms.
// Entrances can sit further away, with a line back to the actual door.
const shifts: Record<Marker, Point[]> = {
  fixed: [[0, 0]],
  stair: [
    [0, 0],
    [0, 6],
    [0, -6],
    [6, 0],
    [-6, 0],
    [0, 12],
    [0, -12],
  ],
  entry: [
    [0, 0],
    [-14, 0],
    [14, 0],
    [-30, 0],
    [30, 0],
    [0, 16],
    [-16, 23],
    [16, 23],
    [0, 29],
    [0, -60],
  ],
  wing: [
    [0, 0],
    [0, -10],
    [0, 10],
    [-10, 0],
    [10, 0],
    [0, -22],
    [0, 22],
    [-15, -16],
    [15, -16],
    [0, -34],
    [0, -46],
    [0, -60],
    [0, -80],
    [18, 12],
    [-18, 12],
    [-26, -35],
    [26, -35],
  ],
  room: [
    [0, 0],
    [0, 4],
    [0, -4],
    [4, 0],
    [-4, 0],
    [0, 7],
    [0, -7],
  ],
};
export function positionLabel(
  kind: Marker,
  anchor: Point,
  size: Point,
  viewport: Point,
  occupied: Bounds[],
): Bounds | undefined {
  const [x, y] = anchor,
    [width, height] = size,
    [w, h] = viewport;
  if (x < 0 || x > w || y < 0 || y > h) return;
  const pad = kind === "room" ? 1 : 3;
  for (const [dx, dy] of shifts[kind]) {
    let left = Math.round(x + dx - width / 2);
    if (kind === "entry" || kind === "stair" || kind === "wing") left = Math.min(w - width - 2, Math.max(2, left));
    const top = Math.round(y + dy - height / 2),
      right = left + width,
      bottom = top + height;
    if (left < 1 || right > w - 1 || top < 1 || bottom > h - 1) continue;
    if (occupied.some(([l, t, r, b]) => right + pad > l && left - pad < r && top - pad < b && bottom + pad > t))
      continue;
    return [left, top, right, bottom];
  }
}

// Keep entrances, active stairs, route endpoints and the current position visible
// even when room labels are switched off to inspect the model.
export function showMapLabel(kind: Marker, priority: number, labels: boolean, overview: boolean, overviewOnly: boolean) {
  if (kind === "stair") return labels || priority >= 10;
  if (kind === "entry" || priority >= 7) return true;
  if (!labels || (overviewOnly && !overview)) return false;
  return kind !== "room" || !overview;
}

// On the arrival floor this marker is a reference point, not another turn.
export function stairCaption(current: Floor, departure: Floor) {
  if (current !== departure) return "From " + departure;
  return departure === 1 ? "Up to 2" : "Down to 1";
}
