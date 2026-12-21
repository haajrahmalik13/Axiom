import * as THREE from "three";
import { blocks, roomWalls } from "../lib/building";
import { stairs, type Floor, type Place } from "../lib/school";
import { modelKit, painted } from "./modelKit";

export const world = (x: number, y: number, h = 0) => new THREE.Vector3(x - 490, h, y - 385);
const finishes = {
  class: "#9e99cf",
  science: "#77afc4",
  sports: "#cf9960",
  arts: "#cd929a",
  services: "#86b9ae",
  entry: "#d3c5b5",
};

// Each cutaway is self-contained, including its own circulation slab and stairs.
// Fittings communicate room types. Their individual positions are illustrative.
export function buildFloor(floor: Floor) {
  const { box, group, finishBatch } = modelKit();
  group.position.set(-490, 0, -385);
  const rooms = new Map<Place, number>();
  const tiles = painted(256, 256, (g) => {
    for (let j = 0; j < 8; j++)
      for (let i = 0; i < 8; i++) {
        g.fillStyle = i === 1 && j % 2 === 0 ? (j === 4 ? "#80615b" : "#b79280") : "#e9dfcf";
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
    box(x + w / 2, y + d / 2, w, d, -13, 12.8, "#817465");
    const i = positions.length / 3;
    for (const z of [y, y+d]) for (const x1 of [x, x+w]) {
      positions.push(x1, 0, z);
      uv.push(x1/25, z/25);
    }
    indices.push(i, i+2, i+1, i+1, i+2, i+3);
  }
  // Unlabelled service spaces below the science rooms on both supplied plans.
  hall(504, 234, 20, 58);
  for (const [x, w] of [
    [484, 20],
    [524, 56],
    [620, 39],
  ]) {
    box(x + w / 2, 262, w, 52, -13, 24, "#aa9e91");
    box(x + w / 2, 262, w, 52, 11, 2, "#ded4c7");
  }
  if (floor === 1) {
    box(761, 579, 144, 52, -13, 24, "#aa9e91");
    box(761, 579, 144, 52, 11, 2, "#ded4c7");
    hall(622, 500, 211, 20);
    hall(579, 689, 42, 34);
  }
  for (const b of blocks()) {
    if (b.floor !== floor) continue;
    const { x, y, w, d, place } = b;
    if (!place) {
      hall(x, y, w, d);
      continue;
    }
    const cx = x + w / 2,
      cy = y + d / 2;
    box(cx, cy, w + 3, d + 3, -13, 12, "#635e65");
    rooms.set(place, box(cx, cy, w, d, -1, 1.5, finishes[place.zone]));
    for (const p of roomWalls(place)) {
      const a = p.x + p.w / 2,
        b = p.y + p.d / 2;
      box(a, b, p.w, p.d, 0.5, 13, "#c5b5a2");
      box(a, b, p.w + 0.65, p.d + 0.65, 13.5, 1.5, "#fff6dc");
      box(a, b, p.w + 0.3, p.d + 0.3, 0.5, 1.3, "#79695e");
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
      for (let i = 0; i < 5; i++)
        for (const z of [cy - 21, cy + 21]) {
          const a = x + 21 + 32 * i;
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
  for (const {
    at: [x, y],
  } of stairs) {
    for (let i = 0; i < 7; i++) box(x, y + 11 - i * 3.6, 19, 3.6, 0.1, 0.9 + i * 1.4, "#bd8143");
    for (const a of [-11, 11]) box(x + a, y, 1.8, 25, 0, 10.5, "#f9c472");
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const surface = new THREE.Mesh(geometry, tileMat);
  surface.receiveShadow = true;
  group.add(surface);
  return { group, rooms, batch: finishBatch() };
}

export function highlightRooms(model: ReturnType<typeof buildFloor>, from?: Place, to?: Place) {
  const tint = new THREE.Color();
  for (const [place, index] of model.rooms) {
    const selected = place === to ? "#ff7096" : place === from ? "#735cf5" : null;
    tint.set(selected ?? finishes[place.zone]);
    if (selected) tint.multiplyScalar(1.4);
    model.batch.setColorAt(index, tint);
  }
  if (model.batch.instanceColor) model.batch.instanceColor.needsUpdate = true;
}
