/**
 * The school as 3D blocks, built only from the floor plans in school.ts.
 *
 * Plan units are the drawing's units (about 1000 across). Heights are
 * schematic, like distances on the plan: one storey is STOREY units. The gyms
 * are two storeys tall because floor 2 has nothing above them. Nothing here
 * is measured on site, so the outside is a shape, not a survey.
 */
import { halls, places, stairs, stairCentre, type Floor, type Place, type Point, type Zone } from "./school";

export const STOREY = 26;
export const HALL_WIDTH = 38;
export const WALL = 2;           // inside walls, plan units thick
export const CUTAWAY = 12;       // wall height when the building is opened up
export interface Block {
  key: string;
  kind: "room" | "hall";
  floor: Floor;
  zone: Zone | "hall";
  x: number; y: number; w: number; d: number;   // plan rectangle
  z: number; h: number;                          // bottom and height
  place?: Place;
}

const DOUBLE_HEIGHT = new Set(["Gym A", "Gym B", "Gym C"]);

export const floorBase = (floor: Floor) => (floor - 1) * STOREY;

/** A hallway segment as a rectangle as wide as the hall. */
export function hallRect(from: Point, to: Point, width = HALL_WIDTH): [number, number, number, number] {
  const half = width / 2;
  const [x1, x2] = [Math.min(from[0], to[0]) - half, Math.max(from[0], to[0]) + half];
  const [y1, y2] = [Math.min(from[1], to[1]) - half, Math.max(from[1], to[1]) + half];
  return [x1, y1, x2 - x1, y2 - y1];
}

/** Every room and hallway as a block. Entrances are doors, not blocks. */
export function blocks(): Block[] {
  const out: Block[] = [];
  for (const place of places) {
    if (place.zone === "entry") continue;
    const [x, y, w, d] = place.box;
    out.push({
      key: `room-${place.floor}-${place.id}`, kind: "room", floor: place.floor, zone: place.zone,
      x, y, w, d, z: floorBase(place.floor), h: DOUBLE_HEIGHT.has(place.id) ? STOREY * 2 : STOREY, place,
    });
  }
  halls.forEach((hall, i) => {
    if (hall.outdoor) return;
    const [x, y, w, d] = hallRect(hall.from, hall.to);
    out.push({ key: `hall-${hall.floor}-${i}`, kind: "hall", floor: hall.floor, zone: "hall", x, y, w, d, z: floorBase(hall.floor), h: STOREY });
  });
  return out;
}

/** The plan's extent, for centring the model and placing the camera. */
export function extent(list: Block[] = blocks()) {
  const xs = list.flatMap((b) => [b.x, b.x + b.w]);
  const ys = list.flatMap((b) => [b.y, b.y + b.d]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return { minX, maxX, minY, maxY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, size: Math.max(maxX - minX, maxY - minY) };
}

export interface WallPiece { x: number; y: number; w: number; d: number }

/** The plan confirms room outlines, not the locations of individual doors. */
export function roomWalls(place: Place): WallPiece[] {
  const [x, y, w, d] = place.box;
  return [
    { x, y, w, d: WALL }, { x, y: y + d - WALL, w, d: WALL },
    { x, y, w: WALL, d }, { x: x + w - WALL, y, w: WALL, d },
  ];
}

/** Stairwells as columns through both floors. */
export const stairColumns = () => stairs.map(stair => {
  const [x, y] = stairCentre(stair);
  return { x, y, z: 0, h: STOREY * 2 };
});

// Tile the union once, cutting out rooms and stair openings before adding
// the surface. Subtracting the earlier pieces also removes crossing seams.
export type Rect = Place["box"];
function subtractRect(rect: Rect, cut: Rect): Rect[] {
  const [x, y, w, d] = rect, [a, b, c, e] = cut;
  const l = Math.max(x, a), t = Math.max(y, b);
  const r = Math.min(x + w, a + c), bottom = Math.min(y + d, b + e);
  if (r <= l || bottom <= t) return [rect];
  const pieces: Rect[] = [
    [x, y, w, t - y], [x, bottom, w, y + d - bottom],
    [x, t, l - x, bottom - t], [r, t, x + w - r, bottom - t],
  ];
  return pieces.filter(([, , width, depth]) => width > 0 && depth > 0);
}

export function serviceBlocks(floor: Floor): Rect[] {
  const boxes: Rect[] = [[484, 236, 20, 52], [524, 236, 56, 52], [620, 236, 39, 52]];
  if (floor === 1) boxes.push([751, 553, 82, 52]);
  return boxes;
}

// The two symbols on the plans sit on opposite sides of the same corridor.
export const washrooms: Point[] = [[566, 262], [633, 262]];

// Outdoor paths stay part of the routing graph, separate from the indoor slab.
export function outdoorTiles(floor: Floor): Rect[] {
  if (floor !== 1) return [];
  const paths = halls.filter(h => h.outdoor).map(h => hallRect(h.from, h.to, 12));
  for (const p of places.filter(p => p.id.startsWith("Portable "))) {
    const edge = p.box[1] + p.box[3];
    paths.push([p.stop[0] - 6, edge, 12, p.stop[1] - 6 - edge]);
  }
  return paths
    .flatMap((r, i, rects) => rects.slice(0, i).reduce<Rect[]>(
      (pieces, cut) => pieces.flatMap(piece => subtractRect(piece, cut)), [r]));
}

export function corridorTiles(floor: Floor): Rect[] {
  const cuts = places.filter(p => p.floor === floor && p.zone !== "entry").map(p => p.box);
  cuts.push(...stairs.map(s => s.box));
  // Unlabelled service blocks below the science rooms and beside 102A.
  cuts.push(...serviceBlocks(floor), ...outdoorTiles(floor));
  const spans: Rect[] = [[504, 234, 20, 58], [622, 492, 211, 28]];
  for (const h of halls.filter(h => h.floor === floor && !h.outdoor)) {
    const width =
      h.from[0] === 448 ? 24 : h.from[0] === 688 ? 16 : HALL_WIDTH + 10;
    spans.push(hallRect(h.from, h.to, width));
  }
  const tiles: Rect[] = [];
  for (const span of spans) {
    let pieces = [span];
    for (const cut of cuts) pieces = pieces.flatMap(rect => subtractRect(rect, cut));
    tiles.push(...pieces);
    cuts.push(span);
  }
  return tiles;
}
