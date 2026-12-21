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
  const glass = ["#387590", "#305875", "#6cb1c0", "#2a6383", "#25465c"];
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
    // The front has its own windows, brick spandrels and curtain wall.
    if ((i >= 13 && i <= 20) || length < 6 || i === 8 || i === 12) return;
    const n = Math.floor(length / 3.85);
    for (let k = 0; k < n; k++) {
      const at = ((k + 0.5) * length) / n;
      for (const bottom of [1.34, 5.25]) {
        strip(at, 0.11, 2.7, 0.17, bottom, 2.38, cream);
        strip(at, 0.22, 2.47, 0.08, bottom + 0.12, 2.14, glass[(i + k) % 5]);
        strip(at, .27, 2.47, .02, bottom + 1.67, .58, "#83bccb");
        strip(at, .27, 2.47, .02, bottom + .12, .35, "#214259");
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
  // The west doors sit on the short return, facing the path to the plaza.
  doors(27, 75.86, 1);
  box(27, 76.65, 3.6, 1.8, 3, .4, cream);
  box(27, 77, 3.6, 2.6, -.75, .76, stone);
  for (const x of [25.65, 28.35]) box(x, 75.94, .45, .15, .05, 2.94, "#387590");
  doors(47.4, 106.55, 1);
  box(47.4, 107.1, 3.55, 1.7, 3, 0.45, cream);
  // Recessed brick return to the right of the main doors. The white
  // courses wrap the corner below the buff masonry of the upper floor.
  const redWall = painted(512, 128, g => {
    g.fillStyle = "#d4af9a";
    g.fillRect(0, 0, 512, 128);
    for (let row = 0; row < 16; row++) for (let i = -1; i < 22; i++) {
      g.fillStyle = ["#974d42","#ad5f4a","#8c473d","#9c5244"][(row*7 + i*i + 3*i + 16)%4];
      g.fillRect(i*24+(row%2)*12,row*8,23,7);
    }
  });
  const returnWall = new THREE.Mesh(new THREE.PlaneGeometry(20.72, 4.6),
    new THREE.MeshStandardMaterial({map:redWall}));
  returnWall.position.set(110.91,2.32,104.05);
  const brickSide = new THREE.Mesh(new THREE.PlaneGeometry(8.72, 4.6), returnWall.material);
  brickSide.rotation.y = Math.PI / 2;
  brickSide.position.set(100.7, 2.32, 108.25);
  brickSide.receiveShadow = true;
  group.add(brickSide);
  for (const y of [.45, 3.38, 4.58]) box(100.78, 108.25, .15, 8.72, y, .16, cream);
  returnWall.receiveShadow = true;
  group.add(returnWall);
  for (const y of [0.45, 3.38, 4.58, 7.5]) box(110.91,104.1,20.72,.21,y,.16,cream);
  for (const x of [103,108.35,113.7,119.05]) {
    box(x,104.2,3.35,.25,.62,2.57,cream);
    for (const side of [-1,1]) {
      box(x+.76*side,104.37,1.43,.09,.77,2.16,glass[4]);
      box(x+.76*side,104.45,1.43,.09,1.46,.065,cream);
    }
    box(x,104.38,3.48,.58,.6,.15,stone);
  }
  box(118.4,104.18,2.8,.17,5.47,1.86,cream);
  for (const side of [-1,1]) box(118.4+side*.66,104.3,1.19,.12,5.6,1.59,glass[2]);
  box(124.7,96.03,4.2,.22,0,8.95,cream);
  for (const bottom of [.42,5.1]) box(124.7,96.21,3.9,.18,bottom,2.7,glass[1]);
  // Stone surround, blue-grey glass, vertical fins and the tall square pier.
  box(77.8, 108.33, 26.1, 0.6, 0, 10.25, stone);
  box(78.4, 106.5, 27.3, 4.5, 9.4, 0.92, stone);
  // The photo shows five pairs of windows, a narrow central band and
  // sunshades between the piers. One baked reflection serves all the panes.
  const reflection = painted(512, 256, g => {
    const sky = g.createLinearGradient(0, 0, 0, 256);
    sky.addColorStop(0, "#204767");
    sky.addColorStop(.38, "#4893b4");
    sky.addColorStop(.72, "#98c9ca");
    sky.addColorStop(1, "#193449");
    g.fillStyle = sky;
    g.fillRect(0, 0, 512, 256);
    for (let x = 0; x < 512; x += 2) {
      const height = 26 + 19 * Math.sin(x * .054) + 14 * Math.cos(x * .021) + 10 * Math.cos(x * .9);
      g.fillStyle = "#201f3a96";
      g.fillRect(x, 256 - height, 2, height);
    }
    for (let i = 0; i < 10; i++) {
      g.fillStyle = i % 3 ? "#c6f8ff16" : "#172e5040";
      g.fillRect(i * 51.2, 0, 51.2, 256);
      g.fillStyle = "#fff6ce9a";
      g.fillRect(i * 51.2 + 7, 38, 35, 4);
    }
  });
  const glazing = new THREE.MeshStandardMaterial({ map: reflection, roughness: .28, metalness: .18 });
  function ribbon(x: number, z: number, y: number, width: number, height: number) {
    const windows = new THREE.Mesh(new THREE.PlaneGeometry(width, height), glazing);
    windows.position.set(x, y + height / 2, z);
    windows.receiveShadow = true;
    group.add(windows);
  }
  for (const [y, height] of [[.35, 2.6], [3.62, 1.33], [5.88, 2.05]]) {
    ribbon(78.44, 108.78, y, 24.2, height);
    box(78.44, 108.92, 24.35, .32, y - .08, .11, cream);
  }
  for (let i = 0; i <= 10; i++) {
    const x = 66.34 + 2.42 * i;
    if (i % 2) {
      box(x, 108.85, .085, .13, .35, 7.6, metal);
      continue;
    }
    box(x, 109.03, .28, .93, 0, 8.23, "#f8f2e6");
    if (i === 10) continue;
    for (const y of [3, 5.12]) {
      for (let blade = 0; blade < 5; blade++)
        box(x + 2.42, 108.94 + blade * .21, 4.64, .19, y + .2 - blade * .049, .08, "#fff8e9");
      for (const offset of [.38, 4.46]) box(x + offset, 109.35, .07, 1, y - .06, .13, cream);
    }
  }
  for (let i = 0; i < 5; i++) box(77.8, 108.64, 26, .035, 8.33 + i * .38, .022, "#988e87");
  // The four doors sit below a recessed transom, with one slim canopy support.
  box(95.65, 112.68, 9.9, .34, .15, 8.8, stone);
  ribbon(95.65, 112.9, 4.47, 9.62, 2.21);
  ribbon(95.65, 112.91, .08, 9.6, 3.23);
  for (const x of [94.05, 95.22, 96.48, 97.65]) {
    box(x, 113.02, 1.16, .23, .04, 2.68, "#d1cdc1");
    box(x, 113.18, .83, .07, 1.21, 1.1, dark);
    box(x, 113.22, .75, .04, 1.25, 1.03, glass[3]);
    box(x, 113.26, .74, .08, 1.05, .065, metal);
    box(x, 113.16, 1.04, .04, .05, .19, metal);
  }
  for (const x of [90.82, 93.32, 95.72, 98.12, 100.48]) box(x, 112.97, .11, .21, 4.4, 2.33, cream);
  box(90.6, 112.52, 1.58, 8.27, 0, 12.7, stone);
  // The white canopy wraps the pier, with the masonry visible in front.
  for (let i = 1; i < 26; i++) box(90.6, 112.52, 1.6, 8.29, i * .48, .022, "#90887b");
  box(90.6, 112.52, 1.7, 8.38, 12.7, .13, cream);
  box(88.9, 114.4, 1.8, 4.8, 3.33, 1.04, "#fffaf7");
  box(97.4, 114.4, 12.1, 4.8, 3.33, 1.04, "#fffaf7");
  box(95.72, 116.8, 15.45, .1, 4.37, .085, "#cfced5");
  box(97.4, 116.82, 12.1, .07, 3.85, .023, "#b2b6bc");
  for (let i = 1; i < 10; i++) box(90.3 + 1.38 * i, 116.82, .028, .07, 3.33, 1.04, "#b2b6bc");
  box(100.2, 116, .23, .23, 0, 3.33, cream);
  for (const x of [91,94,97,100]) box(x,115,.7,.4,3.28,.06,"#fff4cd");
  // Concrete joints lead from the curb to the entrance.
  for (const x of [88, 89.1]) {
    box(x, 116, .78, .8, -.45, 1.35, x === 88 ? "#3962a4" : metal);
    box(x, 116, .84, .84, .9, .11, dark);
  }
  for (let i = 0; i < 6; i++) box(96, 114 + i * 2, 13, .038, -.28, .02, "#a09c9b");
  for (const x of [92, 94, 96, 98, 100]) box(x, 119, .028, 13, -.28, .02, "#aaa5a2");
  box(96, 125, 13, .32, -.33, .095, cream);

  // Mechanical penthouse, gym roof, coping and louvred air handlers.
  for (const [x, z, w, d, h] of [
    [65, 66, 37, 25, 1.3],
    [62, 33, 19, 11, 2.1],
    [107, 42, 12, 9, 1.5],
  ]) {
    box(x, z, w, d, 9.35, h, "#817c74");
    box(x, z, w + .3, d + .3, 9.35 + h, .18, "#a7aab4");
    for (const sign of [-1, 1]) {
      box(x, z + sign * d / 2, w + .35, .25, 9.53 + h, .28, cream);
      box(x + sign * w / 2, z, .25, d, 9.53 + h, .28, cream);
    }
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
    for (let i = 0; i < 3; i++) {
      const at = x + 2 * i - 2;
      box(at, z, 1.48, 1.48, 10.95, .07, metal);
      for (let j = -2; j <= 2; j++) box(at, z + j * .27, 1.45, .085, 11.02, .095, stone);
    }
  }
  // Site plan in local metres. The aerial establishes the track behind
  // the classroom wing, with a tree line along the outer edge.
  const site = painted(1536, 1792, g => {
    g.scale(1536 / 236, 1792 / 280);
    g.translate(47, 119);
    const lawn = g.createLinearGradient(-30, -119, 135, 161);
    lawn.addColorStop(0, "#3d976f");
    lawn.addColorStop(.6, "#7cbe72");
    lawn.addColorStop(1, "#50aa73");
    g.fillStyle = lawn;
    g.fillRect(-47, -119, 236, 280);
    g.fillStyle = "#a9b8b5";
    g.fillRect(-3, -14, 131, 27);
    g.fillRect(26, 9, 100, 101);
    g.fillStyle = "#c8c5b9";
    g.fillRect(22, 102, 112, 23);
    g.fillRect(13, 72, 15, 8);
    g.fillRect(125, 37, 27, 62);
    function oval(inset: number) {
      g.beginPath();
      g.roundRect(-13 + inset, -102 + inset, 170 - 2 * inset, 80 - 2 * inset, 34 - inset);
    }
    oval(-3.6);
    g.fillStyle = "#de614c";
    g.fill();
    oval(3.6);
    g.fillStyle = "#369760";
    g.fill();
    g.save();
    g.clip();
    for (let i = 0; i < 8; i++) {
      g.fillStyle = "#a0da7952";
      g.fillRect(-8 + i * 20, -100, 10, 76);
    }
    g.restore();
    g.strokeStyle = "#ffdcc3a1";
    g.lineWidth = .16;
    for (let i = -3; i <= 3; i++) {
      oval(i * 1.2);
      g.stroke();
    }
    g.fillStyle = "#ffeede";
    for (let i = 0; i < 6; i++) g.fillRect(112 - i * 2.2, -18.4 - (i + 1) * 1.2, .24, 1.2);
    g.strokeStyle = "#eef6d3da";
    g.lineWidth = .32;
    g.strokeRect(19, -91, 106, 58);
    g.beginPath();
    g.moveTo(72, -91);
    g.lineTo(72, -33);
    g.stroke();
    // Parking bays and a continuous walk up to the white canopy.
    g.fillStyle = "#596274";
    g.fillRect(-36, 19, 28, 113);
    g.fillRect(149, 9, 32, 123);
    g.fillRect(-36, 125, 217, 10);
    g.fillRect(9, 134, 159, 20);
    // Leave a continuous pedestrian crossing between the west exit and site edge.
    g.fillStyle = "#e4dac7";
    g.fillRect(-8, 75.9, 37, 3.5);
    g.fillRect(-47, 75.9, 11, 3.5);
    for (let x = -36; x < -8; x += 1.4) g.fillRect(x, 75.9, .7, 3.5);
    g.fillStyle = "#ffe29b";
    for (let x = -35; x < -8; x += 1.4) g.fillRect(x, 75.3, 1.4, .18);
    g.strokeStyle = "#e2e1d0";
    g.lineWidth = .14;
    for (const x of [-34, -15, 151, 172])
      for (let z = 24; z < 123; z += 3) if (x > 0 || z < 72 || z >= 81) g.strokeRect(x, z, 5.5, 3);
    for (let x = 15; x < 157; x += 3)
      if (x < 86 || x > 104) g.strokeRect(x, 146, 3, 5.5);
    g.fillStyle = "#ccc9bd";
    g.fillRect(91, 135, 10, 26);
    for (let z = 125; z < 135; z += 1.5) g.fillRect(91, z, 10, .7);
    // Subtle grain breaks up the large planes without any extra draw calls.
    let noise = 239;
    for (let i = 0; i < 48000; i++) {
      noise = (Math.imul(noise, 1664525) + 1013904223) >>> 0;
      g.fillStyle = noise & 1 ? "#162d2515" : "#ffe9bc15";
      g.fillRect((noise >>> 16) / 65536 * 236 - 47, (noise & 65535) / 65536 * 280 - 119, .35, .32);
    }
  });
  const grounds = new THREE.Mesh(new THREE.PlaneGeometry(236, 280), new THREE.MeshStandardMaterial({ map: site }));
  grounds.name = "grounds";
  grounds.rotation.x = -Math.PI / 2;
  grounds.position.set(71, -.75, 21);
  grounds.receiveShadow = true;
  group.add(grounds);
  box(71, 21, 236, 280, -2.2, 1.38, "#495949");
  for (const x of [19, 125]) {
    for (const side of [-1, 1]) box(x, -62 + side * 3, .2, .2, -.75, 8, "#fff5bb");
    box(x, -62, .2, 6, 2.2, .2, "#fff5bb");
  }
  // Small parked vehicles give scale. All pieces share the building batch.
  const paints = ["#f3eee1", "#c24d53", "#485067", "#3484a4", "#cdd3e3", "#26334e"];
  function vehicle(x: number, z: number, across: boolean, index: number) {
    if ((index * 13 + 7) % 17 > 8) return;
    const paint = paints[index % paints.length];
    const part = (w: number, d: number, base: number, height: number, tint: string) =>
      box(x, z, across ? d : w, across ? w : d, base, height, tint);
    part(1.72, 3.9, -.75, .35, "#283342");
    part(1.84, 4.35, -.4, .65, paint);
    part(1.66, 2.63, .25, .49, "#20374b");
    part(1.58, 2.12, .74, .11, paint);
  }
  for (const [i,x] of [-31.25,-12.25,153.75,174.75].entries())
    for (let z = 25.5; z < 123; z += 3)
      if (x > 0 || z < 73 || z >= 81) vehicle(x,z,true, i*37 + (z-25.5)/3);
  for (let x = 16.5; x < 157; x += 3)
    if (x < 86 || x > 104) vehicle(x,148.75,false, (x-16.5)/3 + 155);
  // The numbered row north of the science corridor on the first-floor plan.
  for (const x of [62, 78, 94]) {
    box(x, -8, 15, 7.5, -.75, 3.5, "#d5cec0");
    box(x, -8, 15.3, 7.8, 2.75, .25, "#82939b");
    for (const side of [-1, 1]) box(x + side * 4, -4.2, 3, .14, .4, 1.45, glass[2]);
  }
  box(76, 113, 102, 10, -0.75, 0.29, "#bbb8af");
  box(96, 119, 13, 13, -0.75, 0.47, "#dedad0");
  for (let i = 0; i < 5; i++) box(58, 107 + i * 0.48, 8, 0.5, -0.55, 1.01 - i * 0.17, cream);
  // Layered canopy clusters, planted borders and the entrance pavement.
  // These decorative details are illustrative and never used for routing.
  let seed = 823;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const clusters: { x: number; y: number; z: number; r: number; tint: string }[] = [];
  const border = Array.from({ length: 21 }, (_, i) => [
    -33 + i * 10 + rand() * 3, -113 + rand() * 3, 2.35 + rand() * 1.55,
  ]);
  for (const [x, z, r] of [
    ...border,
    [11, 37, 3],
    [11, 52, 3.7],
    [10, 69, 4],
    [12, 85, 3],
    [18, 100, 3.7],
    [22, 115, 3],
    [34, 121, 2.8],
    [72, 121, 2.6],
    [108, 120, 2.7],
    [128, 117, 3.3],
    [136, 110, 3.5],
    [143, 102, 3.2],
    [142, 95, 2.4],
    [132, 10, 3.5],
    [137, 18, 3.4],
    [135, 26, 3.2],
    [49, -2, 2.4],
    [105, -3, 2.7],
    [116, -2, 2.4],
  ]) {
    box(x, z, 0.4, 0.4, -0.75, r * 2, "#6e5542");
    for (let i = 0; i < 28; i++) {
      const theta = rand() * Math.PI * 2,
        offset = Math.sqrt(rand()) * r,
        height = rand() * r;
      clusters.push({
        x: x + Math.cos(theta) * offset,
        z: z + Math.sin(theta) * offset,
        y: r * 2 + height - offset * 0.48,
        r: r * (0.29 + rand() * 0.25),
        tint: x % 3 === 0
          ? height > r * .56 ? "#ec9956" : "#a34949"
          : height > r * .56 ? "#a9cc59" : rand() > .5 ? "#147361" : "#389768",
      });
    }
  }
  for (const x of [35, 42, 54, 68, 76, 84, 111, 119]) {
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
    g.fillStyle = "#797d8a";
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 18000; i++) {
      g.fillStyle = rand() > 0.5 ? "#9699a8" : "#696e7c";
      g.fillRect(rand() * 256, rand() * 256, 2, 2);
    }
    g.fillStyle = "#52576966";
    for (let i = 0; i < 4; i++) g.fillRect(i * 64, 0, 2, 256);
    g.fillRect(0, 0, 256, 1);
  });
  gravel.wrapS = gravel.wrapT = THREE.RepeatWrapping;
  gravel.repeat.set(0.12, 0.12);
  shell.material[0].map = gravel;
  shell.material[0].color.set("#e3edff");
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
