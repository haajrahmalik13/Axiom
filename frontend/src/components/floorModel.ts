import * as THREE from "three";
import { blocks, corridorTiles, outdoorTiles, roomWalls, serviceBlocks, washrooms } from "../lib/building";
import { stairs, type Stair, type Floor, type Place } from "../lib/school";
import { modelKit, painted } from "./modelKit";

export const world = (x: number, y: number, h = 0) => new THREE.Vector3(x - 490, h, y - 385);
const finishes = {
  class: "#967be9",
  science: "#47b7e5",
  sports: "#e6a056",
  arts: "#ee8397",
  services: "#4acaa1",
  entry: "#d3c5b5",
};

// Cut the upper landing down into the slab so both levels show the
// same flight. Step count and rise are illustrative at this model scale.
function buildStair(stair: Stair, floor: Floor, box: ReturnType<typeof modelKit>["box"]) {
  const [x, y, w, d] = stair.box;
  const across = w > d;
  const length = Math.max(w, d), width = Math.min(w, d);
  const reverse = stair.upper === "251" || !across;
  function part(along: number, side: number, run: number, span: number, base: number, height: number, tint: string) {
    const a = reverse ? length - along : along, b = width / 2 + side;
    if (across) box(x + a, y + b, run, span, base, height, tint);
    else box(x + b, y + a, span, run, base, height, tint);
  }
  const rise = 12, start = floor === 1 ? 0 : -rise;
  const n = 12, run = (length - 10) / n;
  part(2.5, 0, 5, width, -13, 13 + start, "#819fb7");
  part(length - 2.5, 0, 5, width, -13, 13 + start + rise, "#819fb7");
  for (let i = 0; i < n; i++) {
    const a = 5 + (i + .5) * run, h = start + (i + 1) * rise / n;
    part(a, 0, run, width, -13, h + 13, "#517fa4");
    part(a, 0, run - .35, width, h, .15, "#a9d9f5");
    for (const side of [-1, 1]) {
      const b = side * (width / 2 - .65);
      if (i % 3 === 0 || i === n - 1) part(a, b, .75, .75, h, 5, "#364859");
      part(a, b, run, 1.2, h + 5, 1.05, "#285884");
    }
  }
}

// Each cutaway is self-contained, including its own circulation slab and stairs.
// Fittings communicate room types. Their individual positions are illustrative.
export function buildFloor(floor: Floor) {
  const { box, group, finishBatch, count } = modelKit();
  group.position.set(-490, 0, -385);
  const rooms = new Map<Place, number>();
  // Every part that belongs to a room (floor, walls, fittings), so it can stay lit while the rest goes grey.
  const ranges = new Map<Place, [number, number]>();
  let open: [Place, number] | undefined;
  const close = () => {
    if (open) ranges.set(open[0], [open[1], count()]);
    open = undefined;
  };
  const tiles = painted(256, 256, (g) => {
    for (let j = 0; j < 8; j++)
      for (let i = 0; i < 8; i++) {
        g.fillStyle = i === 1 && j === 4 ? "#c6b8b5" : "#f1e9df";
        g.fillRect(i * 32, j * 32, 32, 32);
        g.strokeStyle = "#d1c5bb";
        g.strokeRect(i * 32, j * 32, 32, 32);
      }
  });
  tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping;
  const tileMat = new THREE.MeshStandardMaterial({ map: tiles });
  // One tiled mesh for all corridors. Align the UVs at intersections.
  const positions: number[] = [], uv: number[] = [], indices: number[] = [];
  function hall(x: number, y: number, w: number, d: number) {
    box(x + w / 2, y + d / 2, w, d, -13, 12.8, "#595279");
    const i = positions.length / 3;
    for (const z of [y, y+d]) for (const x1 of [x, x+w]) {
      positions.push(x1, 0, z);
      uv.push(x1/25, z/25);
    }
    indices.push(i, i+2, i+1, i+1, i+2, i+3);
  }
  for (const rect of corridorTiles(floor)) hall(...rect);
  if (floor === 1) {
    // Shallow, green-edged paving reads differently from the deep indoor slab.
    for (const [x, y, w, d] of outdoorTiles(floor)) {
      box(x+w/2, y+d/2, w, d, -3, 3, "#8ddac3");
    }
    // The west threshold is the one confirmed opening in this cutaway.
    box(112, 530, 162, 26, -4, 4, "#88dabe");
    for (const side of [-1, 1]) {
      box(193, 530+side*13, 3, 3, 0, 15, "#217461");
      box(193, 530+side*6, 1.5, 11, 0, 13, "#53bfc6");
      box(192, 530+side*2, 1, 1, 5, 4, "#fff8db");
      box(51, 530+side*4, 14, 2.5, .1, .3, "#186056", -side*.6);
    }
    box(193, 530, 3, 29, 15, 1, "#ebfff5");
  }
  // Recess the service spaces to match the cutaway. Teal marks the two
  // washroom symbols on the paper plans. Unconfirmed spaces stay neutral.
  for (const [x, y, w, d] of serviceBlocks(floor)) {
    box(x+w/2, y+d/2, w, d, -13, 13.5, "#c7c2d4");
    for (const side of [-1,1]) {
      box(x+w/2+side*(w/2-1), y+d/2, 2, d, .5, 6, "#fff6dc");
      box(x+w/2, y+d/2+side*(d/2-1), w-4, 2, .5, 6, "#fff6dc");
    }
  }
  for (const [cx, cy] of washrooms) {
    box(cx, cy, 23, 48, .5, .35, "#369caa");
    box(cx, cy-8, 5, 5, .85, .5, "#e6ffff");
    box(cx, cy+1, 8, 9, .85, .5, "#e6ffff");
    for (const offset of [-2,2]) box(cx+offset, cy+9, 2.5, 7, .85, .5, "#e6ffff");
  }
  for (const b of blocks()) {
    if (b.floor !== floor) continue;
    close();
    const { x, y, w, d, place } = b;
    if (!place) continue;
    const cx = x + w / 2,
      cy = y + d / 2;
    open = [place, count()];
    box(cx, cy, w, d, -13, 12, "#443c60");
    rooms.set(place, box(cx, cy, w, d, -1, 1.5, finishes[place.zone]));
    for (const p of roomWalls(place)) {
      const a = p.x + p.w / 2,
        b = p.y + p.d / 2;
      // Vertical walls own the corners. Clip horizontal trim to meet them.
      const left = p.d === 2 && p.x === x ? 2 : 0;
      const right = p.d === 2 && p.x + p.w === x + w ? 2 : 0;
      const width = p.w - left - right, centre = a + (left - right) / 2;
      if (!width) continue;
      box(centre, b, width, p.d, 1.8, 11.7, "#b0a9b8");
      box(centre, b, width, p.d, 13.5, 1.5, "#fff6dc");
      box(centre, b, width, p.d, 0.5, 1.3, "#79695e");
    }
    if (/^Gym [ABC]$/.test(place.id)) {
      // Maple floor, sidelines, keys and centre court.
      const ink = "#fff0ce";
      for (let j = 0; j < 12; j++) box(x + 5 + j * 6.7, cy, 0.32, d - 5, 0.51, 0.05, "#b68155");
      for (const a of [-1, 1]) {
        box(cx + a * 31, cy, 0.9, 94, 0.61, 0.1, ink);
        box(cx, cy + a * 47, 63, 0.9, 0.61, 0.1, ink);
        box(cx, cy + a * 39, 21, 15, 0.56, 0.08, "#855748");
        box(cx, cy + a * 45, 12, 1, 0.7, 5, "#ffefd3");
      }
      box(cx, cy, 63, 0.9, 0.61, 0.1, ink);
      for (let i = 0; i < 24; i++) {
        const t = (i * Math.PI) / 12;
        box(cx + 11 * Math.sin(t), cy + 11 * Math.cos(t), 3, 0.9, 0.61, 0.1, ink, t);
      }
    } else if (place.id === "Library") {
      for (const a of [-1, 1])
        for (let i = 0; i < 4; i++) {
          const xx = cx + a * (43 + 16 * i);
          box(xx, cy, 6, 75, 0.5, 8, "#81624e");
          box(xx, cy, 6.5, 75, 8.5, 0.8, "#ccac7e");
          for (let j = 0; j < 8; j++) box(xx, cy - 33 + j * 9, 7, 0.7, 0.5, 8, "#c3a173");
        }
    } else if (place.id === "Cafeteria") {
      for (let i = 0; i < 4; i++)
        for (const z of [cy - 21, cy + 21]) {
          const a = x + ((i + .5) * (w - 12)) / 4 + 6;
          box(a, z, 21, 9, 0.5, 4, "#e6c69f");
          for (const dir of [-1, 1]) box(a, z + dir * 8, 20, 3, 0.5, 2.7, "#854b48");
        }
    } else if (place.id === "Office" || place.id === "Guidance") {
      for (let i = 0; i < 5; i++) {
        const a = x + 24 + i * 40;
        box(a, y + 13, 18, 7, 0.5, 5, "#ab8363");
        box(a, y + 13, 19, 8, 5.5, 0.75, "#e3d1b9");
        box(a, y + 20, 5, 5, 0.5, 4, "#4a5467");
        box(a + 4, y + 13, 6, 1, 6.25, 4, "#28384d");
      }
      box(cx, cy + d * 0.33, 85, 6, 0.5, 6, "#e2c399");
    } else if (place.zone === "class" || place.zone === "science" || ["207", "213"].includes(place.id)) {
      const cols = Math.min(7, Math.floor((w - 8) / 12)),
        rows = Math.min(4, Math.floor((d - 9) / 13));
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++) {
          const a = x + 5 + ((i + 0.5) * (w - 10)) / cols,
            z = y + 4 + ((j + 0.5) * (d - 10)) / rows;
          box(a, z + 3, 3.7, 3.5, 0.5, 3, "#63637e");
          box(a, z, 5, 2.4, 0.5, 3.6, "#7b7781");
          box(a, z, 8, 4.5, 4.1, 0.8, "#d6caaf");
        }
    }
  }
  close();
  const stairsStart = count();
  for (const stair of stairs) buildStair(stair, floor, box);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const surface = new THREE.Mesh(geometry, tileMat);
  surface.receiveShadow = true;
  group.add(surface);
  const batch = finishBatch();
  const base = Float32Array.from(batch.instanceColor!.array);
  return { group, rooms, ranges, stairsStart, batch, base, tiles: tileMat, glow: undefined as Glow | undefined };
}

export interface Glow { group: THREE.Group; fill: THREE.MeshBasicMaterial; edge: THREE.LineBasicMaterial }

/**
 * Light up the chosen rooms. With a destination, everything else fades to
 * grey and the destination gets a glowing box around it.
 */
export function highlightRooms(model: ReturnType<typeof buildFloor>, from?: Place, to?: Place) {
  const colors = model.batch.instanceColor!;
  const array = colors.array as Float32Array;
  array.set(model.base);
  const focus = to && model.rooms.has(to) ? to : undefined;
  if (focus) {
    const keep = [focus, from].flatMap((p) => {
      const range = p && model.ranges.get(p);
      return range ? [range] : [];
    });
    for (let i = 0; i < model.stairsStart; i++) {
      if (keep.some(([a, b]) => i >= a && i < b)) continue;
      const [r, g, b] = [array[i * 3], array[i * 3 + 1], array[i * 3 + 2]];
      const l = (0.3 * r + 0.59 * g + 0.11 * b) * 0.42;
      array.set([l + 0.05, l + 0.045, l + 0.07], i * 3);
    }
  }
  const tint = new THREE.Color();
  for (const [place, index] of model.rooms) {
    const selected = place === to ? "#f5537b" : place === from ? "#7b61ff" : null;
    if (!selected) continue;
    tint.set(selected).multiplyScalar(1.5);
    model.batch.setColorAt(index, tint);
  }
  colors.needsUpdate = true;
  model.tiles.color.set(focus ? "#c5c1cc" : "#ffffff");

  if (model.glow) {
    model.group.remove(model.glow.group);
    model.glow.group.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) o.geometry.dispose();
    });
    model.glow.fill.dispose();
    model.glow.edge.dispose();
    model.glow = undefined;
  }
  if (!focus) return;
  const [x, y, w, d] = focus.box;
  const group = new THREE.Group();
  group.name = "glow";
  const fill = new THREE.MeshBasicMaterial({ color: "#ff4f86", transparent: true, opacity: 0.26, depthWrite: false, blending: THREE.AdditiveBlending });
  const shell = new THREE.Mesh(new THREE.BoxGeometry(w - 4, 1, d - 4), fill);
  const edge = new THREE.LineBasicMaterial({ color: "#ffd6e4", transparent: true, opacity: 0.95 });
  const rim = new THREE.BoxGeometry(w - 1, 15, d - 1);
  const outline = new THREE.LineSegments(new THREE.EdgesGeometry(rim), edge);
  rim.dispose();
  for (const part of [shell, outline]) {
    part.position.set(x + w / 2, part === shell ? 0.12 : 7.6, y + d / 2);
    part.renderOrder = 5;
    group.add(part);
  }
  model.group.add(group);
  model.glow = { group, fill, edge };
}
