import * as THREE from "three";
import { walkingLine } from "../lib/peths";
import type { Point } from "../lib/school";
import { painted } from "./modelKit";

// One floor decal with depth testing. Reuse the canvas when selecting
// individual directions, and let the floor own its texture and material.
export function updateWalk(group: THREE.Group, points: Point[], step: Point[]) {
  let decal = group.getObjectByName("walk") as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | undefined;
  if (points.length < 2) {
    if (decal) decal.visible = false;
    return;
  }
  if (!decal) {
    const map = painted(2000, 1530, g => g.scale(2, 2));
    const paint = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
    decal = new THREE.Mesh(new THREE.PlaneGeometry(1000, 765), paint);
    decal.rotation.x = -Math.PI / 2;
    decal.position.set(500, .35, 382.5);
    decal.name = "walk";
    group.add(decal);
  }
  const map = decal.material.map!;
  const g = (map.image as HTMLCanvasElement).getContext("2d")!;
  g.clearRect(0, 0, 1000, 765);
  g.lineJoin = g.lineCap = "round";
  const path = new Path2D(walkingLine(points));
  function stroke(line: Path2D, color: string, width: number) {
    g.lineWidth = width;
    g.strokeStyle = color;
    g.stroke(line);
  }
  stroke(path, "#24384a", 13);
  stroke(path, "#f5fffc", 11);
  stroke(path, "#086aa9", 8);
  if (step.length) stroke(new Path2D(walkingLine(step)), "#007761", 8);
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i - 1];
    const dx = points[i][0] - x, dy = points[i][1] - y;
    const length = Math.hypot(dx, dy);
    g.save();
    g.translate(x, y);
    g.rotate(Math.atan2(dy, dx));
    const count = Math.floor(length / 60);
    for (let k = 1; k <= count; k++) {
      const u = length * k / (count + 1);
      stroke(new Path2D(`M${u-1.5} -2.3 l3 2.3 -3 2.3`), "#ffffff", 1.65);
    }
    g.restore();
  }
  decal.visible = true;
  map.needsUpdate = true;
}
