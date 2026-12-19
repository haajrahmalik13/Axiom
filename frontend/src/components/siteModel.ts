import * as THREE from "three";
import { outline } from "../lib/peths";
import { modelKit, painted } from "./modelKit";

// Exterior coordinates are metres. Only the perimeter is geospatial data.
// The entrance, glazing and masonry are reconstructed from public photographs.
export function buildModel() {
  const { group, box, finish } = modelKit();
  const cream = "#e2ddcf",
    stone = "#c6bfae",
    metal = "#545c67",
    dark = "#283547";
  const glass = ["#507386", "#456178", "#71909a", "#426074", "#345164"];
  const brick = painted(512, 256, (g) => {
    g.fillStyle = "#a28b69";
    g.fillRect(0, 0, 512, 256);
    for (let j = 0; j < 16; j++)
      for (let i = -1; i < 16; i++) {
        g.fillStyle = ["#c6aa7e", "#cdb48a", "#cdb289", "#c5ac81", "#d0b58b"][(j * j + i * i + i + j) % 5];
        g.fillRect(i * 32 + (j % 2) * 16, j * 16, 31, 15);
      }
  });
  brick.wrapS = brick.wrapT = THREE.RepeatWrapping;
  brick.repeat.set(1 / 6.4, 1 / 3.2);
  const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)));
  const mass = new THREE.ExtrudeGeometry(shape, { depth: 9.35, bevelEnabled: false });
  mass.rotateX(-Math.PI / 2);
  const shell = new THREE.Mesh(mass, [
    new THREE.MeshStandardMaterial({ color: "#868587" }),
    new THREE.MeshStandardMaterial({ map: brick }),
  ]);
  shell.name = "facade";
  shell.castShadow = shell.receiveShadow = true;
  group.add(shell);

  // Local axes along each measured edge. The polygon winds clockwise in plan space.
  outline.forEach(([x, z], i) => {
    const [ex, ez] = outline[(i + 1) % outline.length];
    const length = Math.hypot(ex - x, ez - z),
      dx = (ex - x) / length,
      dz = (ez - z) / length;
    const yaw = -Math.atan2(dz, dx);
    const strip = (along: number, out: number, w: number, depth: number, bottom: number, h: number, color: string) =>
      box(x + dx * along - dz * out, z + dz * along + dx * out, w, depth, bottom, h, color, yaw);
    strip(length / 2, 0, length + 0.1, 0.46, 9.3, 0.46, cream);
    strip(length / 2, 0, length, 0.18, 0, 1.2, "#988e85");
    for (const y of [1.2, 3.24, 7.2]) strip(length / 2, 0, length, 0.24, y, 0.14, cream);
    // The front has its own sparse windows, auditorium sign and curtain wall.
    if ((i >= 13 && i <= 18) || length < 6 || i === 8 || i === 12) return;
    const n = Math.floor(length / 3.85);
    for (let k = 0; k < n; k++) {
      const at = ((k + 0.5) * length) / n;
      for (const bottom of [1.34, 5.25]) {
        strip(at, 0.11, 2.7, 0.17, bottom, 2.38, cream);
        strip(at, 0.22, 2.47, 0.08, bottom + 0.12, 2.14, glass[(i + k) % 5]);
        strip(at, 0.28, 0.063, 0.09, bottom + 0.08, 2.2, cream);
        strip(at, 0.28, 2.5, 0.09, bottom + 1.6, 0.07, cream);
        strip(at, 0.2, 2.82, 0.43, bottom - 0.08, 0.14, stone);
      }
    }
  });

  // West end of the Bur Oak facade, paired vertical windows and raised lettering.
  for (const x of [31.95, 34.25, 52.4]) {
    box(x, 106.45, 1.85, 0.22, 1.2, 6.1, cream);
    for (const y of [1.4, 5.2]) {
      box(x, 106.6, 1.65, 0.12, y, 1.8, glass[1]);
      box(x, 106.7, 0.065, 0.12, y, 1.8, cream);
    }
  }
  function doors(x: number, z: number, pairs: number) {
    for (let i = 0; i < pairs * 2; i++) {
      const at = x + (i - pairs + 0.5) * 1.08;
      box(at, z, 1.08, 0.25, 0.12, 2.88, cream);
      box(at, z + 0.15, 0.94, 0.08, 0.16, 2.75, dark);
      box(at, z + 0.22, 0.76, 0.08, 0.5, 1.71, glass[i % 5]);
      box(at, z + 0.27, 0.72, 0.05, 1.03, 0.065, cream);
      box(at, z + 0.21, 0.84, 0.06, 2.4, 0.4, glass[0]);
    }
  }
  doors(27, 75.86, 1);
  box(27, 76.65, 3.6, 1.8, 3, .4, cream);
  doors(47.4, 106.55, 1);
  box(47.4, 107.1, 3.55, 1.7, 3, 0.45, cream);
  const sign = painted(1536, 100, (g) => {
    g.font = "bold 61px sans-serif";
    g.fillStyle = "#fffdf4";
    g.textAlign = "center";
    g.shadowColor = "#2d2b2b";
    g.shadowBlur = 6;
    g.shadowOffsetY = 5;
    g.fillText("PIERRE ELLIOTT TRUDEAU HIGH SCHOOL", 768, 74, 1510);
  });
  const letters = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 0.92),
    new THREE.MeshBasicMaterial({ map: sign, transparent: true }),
  );
  letters.position.set(43.8, 8.35, 106.55);
  group.add(letters);
  // Stone surround, blue-grey glass, vertical fins and the tall square pier.
  box(77.8, 108.33, 26.1, 0.6, 0, 10.25, stone);
  box(78.4, 106.5, 27.3, 4.5, 9.4, 0.92, stone);
  for (let i = 0; i < 10; i++) {
    const x = 67.55 + 2.42 * i;
    for (let j = 0; j < 6; j++) {
      box(x, 108.72, 2.36, 0.15, 0.4 + j * 1.42, 1.37, glass[(i + Math.floor(j / 3)) % 5]);
      box(x, 108.89, 2.42, 0.14, 0.34 + j * 1.42, 0.07, cream);
    }
    box(x - 1.2, 108.97, 0.14, 0.85, 0.35, 8.6, cream);
  }
  for (const y of [3.2, 3.55, 3.9]) box(78.45, 109.25, 24.55, 1.1, y, 0.09, cream);
  box(95.65, 112.68, 9.9, 0.34, 0.15, 8.8, glass[3]);
  doors(95.7, 112.96, 4);
  for (const x of [90.82, 93.32, 95.72, 98.12, 100.48]) box(x, 112.97, 0.135, 0.27, 3, 6, cream);
  box(90.6, 112.5, 2.25, 3.65, 0, 12.7, stone);
  box(90.6, 112.5, 2.36, 3.77, 12.7, 0.13, cream);
  box(96.8, 114.4, 11.8, 4.6, 3.3, 0.35, cream);
  for (const x of [92, 102]) box(x, 116, 0.18, 0.18, 0, 3.3, metal);

  // Mechanical penthouse, gym roof, coping and louvred air handlers.
  for (const [x, z, w, d, h] of [
    [65, 66, 37, 25, 1.3],
    [62, 33, 19, 11, 2.1],
    [107, 42, 12, 9, 1.5],
  ]) {
    box(x, z, w, d, 9.35, h, "#817c74");
    box(x, z, w + 0.3, d + 0.3, 9.35 + h, 0.18, "#b7b4ae");
  }
  for (const [x, z] of [
    [20, 11],
    [54, 19],
    [78, 29],
    [115, 24],
    [128, 54],
    [106, 72],
    [52, 87],
    [87, 94],
  ]) {
    box(x, z, 6, 3, 9.4, 1.55, "#b9b8b1");
    for (let i = 0; i < 3; i++) box(x + 2 * i - 2, z, 1.48, 1.48, 10.95, 0.07, metal);
  }
  // A cropped architectural base keeps attention on the building.
  box(71, 59, 156, 133, -2.2, 1.17, "#4a5066");
  box(71, 59, 155.8, 132.8, -1.03, 0.35, "#85998a");
  box(76, 57, 106, 102, -0.68, 0.55, "#c3bfb4");
  box(73, 108, 93, 4, -0.68, 0.55, "#c3bfb4");
  box(22, 11, 46, 25, -0.68, 0.55, "#c3bfb4");
  box(129, 62, 30, 73, -0.68, 0.55, "#c3bfb4");
  box(76, 113, 102, 10, -0.68, 0.22, "#bbb8af");
  box(96, 119, 13, 13, -0.6, 0.32, "#dedad0");
  for (let i = 0; i < 5; i++) box(58, 107 + i * 0.48, 8, 0.5, -0.55, 1.01 - i * 0.17, cream);
  // Layered canopy clusters, planted borders and the entrance pavement.
  // These decorative details are illustrative and never used for routing.
  let seed = 823;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const clusters: { x: number; y: number; z: number; r: number; tint: string }[] = [];
  for (const [x, z, r] of [
    [11, 37, 3],
    [11, 52, 3.7],
    [10, 76, 4],
    [12, 85, 3],
    [18, 100, 3.7],
    [22, 115, 3],
    [34, 121, 2.8],
    [72, 121, 2.6],
    [128, 117, 3.3],
    [136, 110, 3.5],
    [143, 102, 3.2],
    [142, 95, 2.4],
    [132, 10, 3.5],
    [137, 18, 3.4],
    [135, 26, 3.2],
    [49, -2, 2.4],
    [89, -2, 2.7],
    [116, -2, 2.4],
  ]) {
    box(x, z, 0.4, 0.4, -0.68, r * 2, "#6e5542");
    for (let i = 0; i < 46; i++) {
      const theta = rand() * Math.PI * 2,
        offset = Math.sqrt(rand()) * r,
        height = rand() * r;
      clusters.push({
        x: x + Math.cos(theta) * offset,
        z: z + Math.sin(theta) * offset,
        y: r * 2 + height - offset * 0.48,
        r: r * (0.29 + rand() * 0.25),
        tint: height > r * 0.56 ? "#879558" : rand() > 0.5 ? "#546d43" : "#68804c",
      });
    }
  }
  for (const x of [35, 42, 49, 68, 76, 84, 111, 119]) {
    box(x, 111, 6.8, 2.1, -0.46, 0.33, "#79766e");
    for (let i = 0; i < 42; i++)
      clusters.push({
        x: x - 3 + rand() * 6,
        z: 110.4 + rand() * 1.2,
        y: 0.4 + rand() * 0.36,
        r: 0.49 + rand() * 0.38,
        tint: rand() > 0.5 ? "#405c42" : "#506b46",
      });
  }
  const leaves = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }),
    clusters.length,
  );
  clusters.forEach(({ x, y, z, r, tint }, i) => {
    leaves.setMatrixAt(i, new THREE.Matrix4().makeScale(r, r * 1.14, r).setPosition(x, y, z));
    leaves.setColorAt(i, new THREE.Color(tint));
  });
  leaves.castShadow = leaves.receiveShadow = true;
  group.add(leaves);
  for (const x of [26, 54, 86, 108, 131]) {
    box(x, 117, 0.14, 0.14, -0.7, 6.1, dark);
    box(x, 117, 0.34, 0.34, -0.7, 0.75, metal);
    box(x, 117, 0.32, 0.9, 5.4, 0.2, dark);
    box(x, 117.24, 0.27, 0.37, 5.33, 0.07, "#fff0bd");
  }
  box(74.5, 117.9, 103, 0.2, -0.6, 0.24, cream);
  for (let i = 0; i < 42; i++) box(24 + 2.45 * i, 115, 0.023, 5.7, -0.46, 0.02, "#968c82");
  const gravel = painted(256, 256, (g) => {
    g.fillStyle = "#87878a";
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 18000; i++) {
      g.fillStyle = rand() > 0.5 ? "#9c9c9c" : "#737373";
      g.fillRect(rand() * 256, rand() * 256, 2, 2);
    }
  });
  gravel.wrapS = gravel.wrapT = THREE.RepeatWrapping;
  gravel.repeat.set(0.12, 0.12);
  shell.material[0].map = gravel;
  shell.material[0].color.set("#f3f1ec");
  // Contact shading along the perimeter and the raised roof sections.
  for (const [x, z, w, d] of [
    [65, 66, 37, 25],
    [62, 33, 19, 11],
    [107, 42, 12, 9],
  ]) {
    box(x, z, w + 1.2, d + 1.2, 9.36, 0.05, "#656565");
  }
  group.scale.setScalar(6.7);
  group.position.set(-71 * 6.7, 0, -58 * 6.7);
  return finish();
}
