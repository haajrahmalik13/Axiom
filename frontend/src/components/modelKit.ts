import * as THREE from "three";

// Batch repeated details into a single draw call with per-instance colours.
export function modelKit() {
  const group = new THREE.Group();
  const parts: { matrix: THREE.Matrix4; color: THREE.Color }[] = [];
  function box(x: number, z: number, w: number, d: number, bottom: number, height: number, tint: string, yaw = 0) {
    const matrix = new THREE.Matrix4()
      .makeRotationY(yaw)
      .scale(new THREE.Vector3(w, height, d))
      .setPosition(x, bottom + height / 2, z);
    return parts.push({ matrix, color: new THREE.Color(tint) }) - 1;
  }
  function finishBatch() {
    const batch = new THREE.InstancedMesh(
      new THREE.BoxGeometry(),
      new THREE.MeshStandardMaterial({ roughness: 0.8 }),
      parts.length,
    );
    parts.forEach(({ matrix, color }, i) => {
      batch.setMatrixAt(i, matrix);
      batch.setColorAt(i, color);
    });
    batch.castShadow = batch.receiveShadow = true;
    group.add(batch);
    return batch;
  }
  function finish() {
    finishBatch();
    return group;
  }
  return { group, box, finish, finishBatch, count: () => parts.length };
}

export function painted(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d")!);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export function disposeModel(group: THREE.Object3D) {
  const materials = new Set<THREE.Material>();
  group.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments)) return;
    if (obj instanceof THREE.InstancedMesh) obj.dispose();
    obj.geometry.dispose();
    for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) materials.add(mat);
  });
  for (const material of materials) {
    if ("map" in material && material.map instanceof THREE.Texture) material.map.dispose();
    material.dispose();
  }
}
