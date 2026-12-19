/**
 * The school as 3D blocks, built only from the floor plans in school.ts.
 *
 * Plan units are the drawing's units (about 1000 across). Heights are
 * schematic, like distances on the plan: one storey is STOREY units. The gyms
 * are two storeys tall because floor 2 has nothing above them. Nothing here
 * is measured on site, so the outside is a shape, not a survey.
 */
import { halls, places, stairs, type Floor, type Place, type Point, type Zone } from "./school";

export const STOREY = 26;
export const HALL_WIDTH = 38;
export const WALL = 2;           // inside walls, plan units thick
export const CUTAWAY = 12;       // wall height when the building is opened up
export const DOOR = 14;          // door gap, plan units wide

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

/**
 * A room's four walls, with a door gap on the side that faces its hallway
 * stop (where the routes arrive). Returned as thin rectangles on the plan.
 */
export function roomWalls(place: Place): WallPiece[] {
  const [x, y, w, d] = place.box;
  const [sx, sy] = place.stop;
  // The side the stop is beyond: compare how far outside the box it is.
  const outside = { left: x - sx, right: sx - (x + w), top: y - sy, bottom: sy - (y + d) };
  const side = (Object.entries(outside) as [keyof typeof outside, number][]).sort((a, b) => b[1] - a[1])[0][0];
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi - DOOR / 2 - 2, Math.max(lo + DOOR / 2 + 2, v));
  const pieces: WallPiece[] = [];
  const horizontal = (wy: number, door: boolean) => {
    if (!door || w < DOOR + 8) return pieces.push({ x, y: wy, w, d: WALL });
    const at = clamp(sx, x, x + w);
    pieces.push({ x, y: wy, w: at - DOOR / 2 - x, d: WALL }, { x: at + DOOR / 2, y: wy, w: x + w - at - DOOR / 2, d: WALL });
  };
  const vertical = (wx: number, door: boolean) => {
    if (!door || d < DOOR + 8) return pieces.push({ x: wx, y, w: WALL, d });
    const at = clamp(sy, y, y + d);
    pieces.push({ x: wx, y, w: WALL, d: at - DOOR / 2 - y }, { x: wx, y: at + DOOR / 2, w: WALL, d: y + d - at - DOOR / 2 });
  };
  horizontal(y, side === "top");
  horizontal(y + d - WALL, side === "bottom");
  vertical(x, side === "left");
  vertical(x + w - WALL, side === "right");
  return pieces;
}

/** Stairwells as columns through both floors. */
export const stairColumns = () => stairs.map((s) => ({ x: s.at[0], y: s.at[1], z: 0, h: STOREY * 2 }));
