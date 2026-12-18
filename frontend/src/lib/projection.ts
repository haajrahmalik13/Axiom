import { places, stairs, type Floor, type Point } from "./school";

// Orthographic camera. The same projection drives the walls, selectable roofs,
// route and zoom centre. Height is schematic, just like distance on the plan.
export function projection(floor: Floor, angle: number, preview = false) {
  const yaw = angle * Math.PI / 180;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const tilt = preview ? .49 : .71;
  const vertical = Math.sqrt(1 - tilt ** 2);
  const depth = (x: number, y: number) => s * x + c * y;
  const rooms = places.filter(p => p.floor === floor && (!preview || p.zone !== "entry"));
  const bounds: Point[] = stairs.map(p => p.at);
  for (const { box: [x, y, w, h] } of rooms) bounds.push([x, y], [x + w, y], [x, y + h], [x + w, y + h]);
  const xs = bounds.map(([x, y]) => c * x - s * y);
  const ys = bounds.map(([x, y]) => depth(x, y) * tilt);
  const left = Math.min(...xs), right = Math.max(...xs);
  const top = Math.min(...ys) - 35, bottom = Math.max(...ys) + 12;
  const scale = Math.min(948 / (right - left), 715 / (bottom - top));
  const offsetX = 500 - scale * (left + right) / 2;
  const offsetY = 382.5 - scale * (top + bottom) / 2;
  const point = (x: number, y: number, z = 0): Point => [
    offsetX + scale * (c * x - s * y),
    offsetY + scale * (depth(x, y) * tilt - z * vertical),
  ];
  const plane = (z: number) => `matrix(${c * scale} ${s * tilt * scale} ${-s * scale} ${c * tilt * scale} ${point(0, 0, z).join(" ")})`;
  const centre = ([x, y, w, h]: number[]) => depth(x + w / 2, y + h / 2);
  rooms.sort((a, b) => centre(a.box) - centre(b.box));
  return { rooms, point, plane, scale, c, s };
}
