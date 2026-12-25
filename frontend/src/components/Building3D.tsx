import { useEffect, useRef } from "react";
import { prefersCalm } from "../lib/prefs";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { updateWalk } from "./walkingLine";
import { byId, stairs, stairCentre, type Floor, type Place, type Point } from "../lib/school";
import type { Route, Step } from "../lib/directions";
import { displayPath, stepPath } from "../lib/peths";
import {
  entrances,
  floorHeadings,
  roofStairs,
  roofWings,
  positionLabel,
  showMapLabel,
  stairCaption,
  type Bounds,
  type Marker,
} from "../lib/mapLabels";
import { buildModel } from "./siteModel";
import { buildFloor, highlightRooms, world } from "./floorModel";
import { disposeModel } from "./modelKit";

interface Props {
  level: Floor | "exterior";
  grounds: boolean;
  labels: boolean;
  from?: Place;
  to?: Place;
  route?: Route;
  step?: Step;
  pin?: { x: number; y: number; radius: number };
  onPick: (place: Place) => void;
  onLevel: (level: Floor) => void;
  onFallback: () => void;
}

type Command = "in" | "out" | "reset" | "entrance";
const major = new Set(["Library", "Cafeteria", "Guidance", "Office", "Gym A", "Gym B", "Gym C", "213", "207", "218"]);
const details: Record<string, string> = {
  "Portable 1": "P1",
  "Portable 2": "P2",
  "Portable 3": "P3",
  "172": "172\nWeights",
  "178": "178\nTheatre",
  "213": "213 · Art",
  "207": "207 · Art",
  "English office": "Off.",
  "French office": "Off.",
  "Staff office": "Staff\noffice",
  "Gym office": "Gym\noffice",
};
const outsideDirection = new THREE.Vector3(0.34, 0.59, 1).normalize();
const insideDirection = new THREE.Vector3(-0.1, 1, 0.56).normalize();

function createViewer(host: HTMLDivElement, initial: Props, renderer: THREE.WebGLRenderer) {
  let state = initial;
  const reduced = prefersCalm();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(31, 1, 4, 8000);
  const canvas = renderer.domElement;
  host.prepend(canvas);
  const light = navigator.hardwareConcurrency <= 4 || !matchMedia("(min-width: 800px)").matches;
  renderer.setPixelRatio(Math.min(devicePixelRatio, light ? 1.25 : 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const sun = new THREE.DirectionalLight("#fff8f0", 2.62);
  sun.position.set(-750, 960, 370);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(light ? 1024 : 2048);
  sun.shadow.bias = -0.00018;
  sun.shadow.normalBias = 0.55;
  Object.assign(sun.shadow.camera, { left: -735, right: 735, top: 735, bottom: -735, near: 5, far: 2400 });
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun, new THREE.HemisphereLight("#eff7ff", "#c3bcf2", 1.86));

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = !reduced;
  controls.dampingFactor = 0.14;
  controls.screenSpacePanning = false;
  controls.minDistance = 145;
  controls.maxDistance = 5800;
  controls.minPolarAngle = 0.015;
  controls.touches.TWO = THREE.TOUCH.DOLLY_PAN;
  let w = 1,
    h = 1;
  let interior: ReturnType<typeof buildFloor> | undefined;
  let glowStart = 0;
  let model: THREE.Group | undefined;
  const overlay = host.querySelector<SVGSVGElement>("svg")!;
  const names = host.querySelector<HTMLDivElement>(".building-names")!;
  const leaders = overlay.querySelector("g")!;
  const accuracy = overlay.querySelector("circle")!;
  const projection = (v: THREE.Vector3) => {
    const p = v.clone().project(camera);
    if (p.z > 1 || p.z < -1) return [-1000, -1000] as Point;
    return [((1 + p.x) * w) / 2, ((1 - p.y) * h) / 2] as Point;
  };
  const toScreen = ([x, y]: Point) => projection(world(x, y, 1));
  type Tag = {
    element: HTMLElement;
    overviewOnly: boolean;
    offsetY: number;
    kind: Marker;
    bounds?: Bounds;
    leader?: SVGLineElement;
    at: THREE.Vector3;
    priority: number;
    place?: Place;
    width: number;
    height: number;
  };
  const tags: Tag[] = [];
  let path: Point[] = [];
  function addTag(
    text: string,
    at: THREE.Vector3,
    style: string,
    priority: number,
    place?: Place,
    action?: () => void,
    description = text,
    offsetY = 0,
    overviewOnly = false,
  ) {
    const element = document.createElement(action ? "button" : "span");
    if (action) {
      element.onclick = action;
      element.setAttribute("aria-label", description);
      element.title = description;
    }
    element.className = "map-tag " + style;
    element.textContent = text;
    if (place) element.dataset.room = place.id;
    names.append(element);
    const kind: Marker = style.startsWith("stairs-tag")
      ? "stair"
      : style === "entry-tag"
        ? "entry"
        : style === "wing-tag"
          ? "wing"
          : style === "room-tag"
            ? "room"
            : "fixed";
    const leader = kind === "entry" || (kind === "stair" && offsetY !== 0)
      ? document.createElementNS("http://www.w3.org/2000/svg", "line")
      : undefined;
    if (leader) leaders.append(leader);
    tags.push({ element, at, priority, place, overviewOnly, offsetY, kind, leader, width: 0, height: 0 });
    return element;
  }
  let pendingFocus: Point | undefined;
  function openAt(level: Floor, point: Point) {
    pendingFocus = point;
    state.onLevel(level);
  }

  function zoomTo(point: Point, smooth = true) {
    const target = world(...point);
    move(target.clone().addScaledVector(insideDirection, Math.max(570, 505 / camera.aspect)), target, smooth);
  }

  function annotate() {
    names.replaceChildren();
    leaders.replaceChildren();
    tags.length = 0;
    const { level, route, from, to, pin } = state;
    const exterior = level === "exterior";
    const site = ([x, z]: Point, height = 10) => model!.localToWorld(new THREE.Vector3(x, height, z));
    path = exterior ? [] : displayPath(route, level);

    const transfer = route?.steps.find((s) => s.from.floor !== s.to.floor);
    if (exterior) {
      addTag("Portables", site([78,-8],4), "wing-tag", 6, undefined,
        () => openAt(1, [530, 26]), "Show outdoor portables");
      addTag("To plaza", site([-39,76],1), "wing-tag", 6, undefined,
        () => openAt(1, byId.get("West entrance")!.stop), "Show west entrance on floor 1");
    }
    if (exterior && state.grounds) {
      addTag("Field & track",site([72,-62],1),"wing-tag",8);
      addTag("West parking",site([-23,53],1),"wing-tag",6);
      addTag("East parking",site([165,50],1),"wing-tag",6);
      addTag("Main entrance", site(entrances["Main entrance"], 1), "entry-tag", 9,
        undefined, () => openAt(1, byId.get("Main entrance")!.stop), "Show main entrance on floor 1", 22);
    }
    for (const stair of exterior && state.grounds ? [] : stairs) {
      const active = transfer && transfer.from.x === stair.at[0] && transfer.from.y === stair.at[1];
      const next = exterior ? (active ? transfer.from.floor : 1) : level === 1 ? 2 : 1;
      const caption = active && !exterior ? stairCaption(level, transfer.from.floor) : "";
      const description = (caption ? caption + " · " : "") + "Stairs by " + stair.lower + " and " + stair.upper + " · Open floor " + next;
      const at = exterior ? site(roofStairs[stair.upper]) : world(...stairCentre(stair), 6);
      const tag = addTag(
        caption,
        at,
        active ? "stairs-tag active" : "stairs-tag",
        active ? 11 : 8,
        undefined,
        () => {
          if (exterior || !active) openAt(next, stair.at);
          else state.onLevel(next);
        },
        description,
        active && !exterior ? -22 : 0,
      );
      tag.dataset.stair = stair.upper;
    }

    if (level !== 2 && !(exterior && state.grounds)) {
      for (const [name, point] of Object.entries(entrances)) {
        const place = byId.get(name)!;
        const position = exterior ? site(point, 1) : world(...place.stop);
        const isWest = name === "West entrance";
        addTag(
          name,
          position,
          "entry-tag",
          6,
          undefined,
          () => (exterior ? openAt(1, place.stop) : state.onPick(place)),
          exterior ? "Show " + name + " on floor 1" : name,
          isWest ? -20 : 34,
        );
      }
    }
    if (exterior) {
      for (const wing of state.grounds ? [] : roofWings) {
        addTag(
          wing.name,
          site(wing.at, 11),
          "wing-tag",
          5,
          undefined,
          () => openAt(wing.floor, wing.target),
          wing.name + " · Floor " + wing.floor,
        );
      }
    } else {
      if (pin) addTag("You are here", world(pin.x, pin.y, 2), "you-tag", 12);
      for (const [place, letter] of [
        [from, "A"],
        [to, "B"],
      ] as const) {
        if (place?.floor === level) addTag(letter, world(...place.stop, 1), "pin-" + letter, 9);
      }
      for (const wing of floorHeadings(level)) {
        addTag(
          wing.name,
          world(...wing.label),
          "wing-tag",
          5,
          undefined,
          () => zoomTo(wing.target),
          "Zoom to " + wing.name,
          0,
          wing.overviewOnly,
        );
      }
      if (level === 1) {
        addTag("To plaza", world(92, 565), "wing-tag", 4);
        const crossroads = byId.get("Crossroads")!;
        addTag("Crossroads", world(641, 530), "crossroads-tag", 3, crossroads);
      } else {
        addTag("No access", world(401, 490), "closed-tag", 1);
      }
      for (const place of interior!.rooms.keys()) {
        const [x, y, width, depth] = place.box;
        const selected = place === from || place === to;
        const name = details[place.id] ?? place.id;
        addTag(
          name,
          world(x + width / 2, y + depth / 2, 7),
          place === to ? "dest-tag" : place === from ? "start-tag" : "room-tag",
          selected ? 7 : major.has(place.id) ? 4 : /^\d/.test(place.id) ? 3 : 1,
          place,
        );
      }
    }
    tags.sort((a, b) => b.priority - a.priority);
    for (const tag of tags) {
      tag.width = tag.element.offsetWidth;
      tag.height = tag.element.offsetHeight;
    }
  }
  function drawOverlay() {
    const line = path.map(toScreen);
    const pin = state.level !== "exterior" && state.pin;
    if (pin) {
      const [x, y] = toScreen([pin.x, pin.y]);
      const [ax, ay] = toScreen([pin.x + pin.radius, pin.y]);
      accuracy.setAttribute("cx", String(x));
      accuracy.setAttribute("cy", String(y));
      accuracy.setAttribute("r", String(Math.hypot(ax - x, ay - y)));
    } else accuracy.setAttribute("r", "0");

    // Screen-space collision checks keep labels upright, even after a rotation.
    const used: Bounds[] = [];
    const overview = !state.route && (h * 955) / (0.555 * controls.getDistance()) < 475;
    // At the low entrance angle, distant roof markers would float across the doors.
    const street = state.level === "exterior" && controls.getPolarAngle() > 1.32;
    host.classList.toggle("at-entrance", street);
    for (const tag of tags) {
      const { element, at, width, height, place, priority, kind, leader } = tag;
      const [px, py] = projection(at);
      const offsetX = kind === "entry" && element.textContent === "West entrance" ? -width / 2 - 8 : 0;
      const bounds = positionLabel(kind, [px + offsetX, py + tag.offsetY], [width, height], [w, h], used);
      element.style.visibility = "hidden";
      if (leader) leader.style.visibility = "hidden";
      tag.bounds = undefined;
      if (!bounds || !showMapLabel(kind, priority, state.labels, overview, tag.overviewOnly)) continue;
      if (street) continue;
      // Keep unrelated markers out of the immediate walking instructions.
      if (state.route && state.level !== "exterior" && kind === "stair" && priority < 10) continue;
      if (overview && place && priority < 5) continue;
      const [l, t, r, b] = bounds;
      const x = (l + r) / 2,
        y = (t + b) / 2;
      let visible = true;
      if (place && priority < 4) {
        const span = (Math.max(place.box[2], place.box[3]) * h) / (0.555 * camera.position.distanceTo(at));
        visible = span >= width * 0.57;
      }
      if (visible && priority < 7 && (place || kind === "wing")) {
        // Never cover a walking line with a neighbouring classroom label.
        for (let i = 1; i < line.length; i++) {
          const [ax, ay] = line[i - 1],
            [bx, by] = line[i];
          const dx = bx - ax,
            dy = by - ay;
          const k = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
          if (Math.abs(ax + k * dx - x) < width / 2 + 4 && Math.abs(ay + k * dy - y) < height / 2 + 4) visible = false;
        }
      }
      element.style.visibility = visible ? "visible" : "hidden";
      if (!visible) continue;
      tag.bounds = bounds;
      used.push(bounds);
      if (leader) {
        leader.setAttribute("x1", String(px));
        leader.setAttribute("y1", String(py));
        leader.setAttribute("x2", String(x));
        leader.setAttribute("y2", String(y));
        leader.style.visibility = "visible";
      }
      element.style.transform = "translate(" + Math.round(l) + "px," + Math.round(t) + "px)";
    }
  }

  let frame = 0;
  let flight:
    | { start: number; eye: THREE.Vector3; target: THREE.Vector3; end: THREE.Vector3; goal: THREE.Vector3 }
    | undefined;
  function schedule() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(render);
  }
  function visibility() {
    if (!document.hidden) return schedule();
    cancelAnimationFrame(frame);
    frame = 0;
  }
  function render(now: number) {
    try { draw(now); }
    catch { initial.onFallback(); }
  }
  function draw(now: number) {
    frame = 0;
    if (flight) {
      const k = Math.min(1, Math.max(0, (now - flight.start) / 420));
      const ease = 1 - (1 - k) ** 3;
      camera.position.lerpVectors(flight.eye, flight.end, ease);
      controls.target.lerpVectors(flight.target, flight.goal, ease);
      if (k === 1) flight = undefined;
      else schedule();
    }
    const glow = interior?.glow;
    if (glow) {
      // A few slow pulses when a room is picked, then a steady glow.
      const t = now - glowStart;
      const pulsing = !reduced && t < 3600;
      glow.fill.opacity = pulsing ? 0.16 + 0.22 * (0.5 + 0.5 * Math.sin(t / 240)) : 0.28;
      if (pulsing) schedule();
    }
    controls.update();
    renderer.render(scene, camera);
    drawOverlay();
  }
  document.addEventListener("visibilitychange", visibility);
  controls.addEventListener("change", schedule);
  controls.addEventListener("start", () => {
    flight = undefined;
  });
  function move(eye: THREE.Vector3, target: THREE.Vector3, smooth: boolean) {
    if (smooth && !reduced) {
      flight = {
        start: performance.now(),
        eye: camera.position.clone(),
        target: controls.target.clone(),
        end: eye,
        goal: target,
      };
    } else {
      flight = undefined;
      camera.position.copy(eye);
      controls.target.copy(target);
      controls.update();
    }
    schedule();
  }

  // Fit projected corners against both axes, including perspective foreshortening.
  function fit(smooth: boolean) {
    const outside = state.level === "exterior";
    const corners: THREE.Vector3[] = [];
    const add = (x: number, z: number, dx: number, dz: number) => {
      for (const a of [-dx, dx]) for (const b of [-dz, dz]) corners.push(new THREE.Vector3(x + a, 0, z + b));
    };
    if (outside && state.grounds) add(0, -248, 789, 936);
    else if (outside) add(22, 15, 494, 410);
    else if (state.step || path.length) {
      const section = state.step ? [state.step.from, state.step.to].map((p) => [p.x, p.y] as Point) : path;
      for (const [x, y] of section) add(x - 490, y - 385, 82, 84);
    } else {
      for (const p of interior!.rooms.keys()) {
        const [x, y, a, b] = p.box;
        add(x + a / 2 - 490, y + b / 2 - 385, a / 2, b / 2);
      }
      add(-460, -260, 20, 25);
      add(-330, -370, 30, 45);
      if (state.level === 1) add(110, 320, 50, 82);
    }
    const target = new THREE.Box3().setFromPoints(corners).getCenter(new THREE.Vector3());
    const dir = outside
      ? state.grounds ? new THREE.Vector3(-.21, 1, .91).normalize() : outsideDirection
      : insideDirection;
    const right = new THREE.Vector3().crossVectors(camera.up, dir).normalize();
    const up = new THREE.Vector3().crossVectors(dir, right);
    const slope = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 0.93;
    const distance = Math.max(
      475,
      ...corners.map((v) => {
        v.sub(target);
        return v.dot(dir) + Math.max(Math.abs(v.dot(right)) / camera.aspect, Math.abs(v.dot(up))) / slope;
      }),
    );
    move(target.clone().addScaledVector(dir, distance), target, smooth);
  }
  function command(key: Command) {
    if (key === "reset") return fit(true);
    if (key === "entrance") {
      const centre = new THREE.Vector3(143, 31, 345);
      return move(
        centre.clone().addScaledVector(new THREE.Vector3(-0.18, 0.086, 1), Math.max(330, 417 / camera.aspect)),
        centre,
        true,
      );
    }
    const offset = (flight?.end ?? camera.position).clone().sub(controls.target);
    offset.setLength(
      THREE.MathUtils.clamp(
        offset.length() * (key === "in" ? 0.72 : 1 / 0.72),
        controls.minDistance,
        controls.maxDistance,
      ),
    );
    move(offset.add(controls.target), controls.target.clone(), true);
  }

  function update(next: Props) {
    const swap = !model || state.level !== next.level;
    const labelsChanged = state.labels !== next.labels;
    const changed =
      swap || next.grounds !== state.grounds ||
      next.step !== state.step ||
      next.route !== state.route ||
      next.from !== state.from ||
      next.to !== state.to ||
      next.pin?.x !== state.pin?.x ||
      next.pin?.y !== state.pin?.y ||
      next.pin?.radius !== state.pin?.radius;
    const reframe = swap || state.grounds !== next.grounds || state.route !== next.route || state.step !== next.step;
    state = next;
    if (!changed) {
      if (labelsChanged) schedule();
      return;
    }
    if (swap) {
      if (model) {
        scene.remove(model);
        disposeModel(model);
      }
      interior = next.level === "exterior" ? undefined : buildFloor(next.level);
      model = interior?.group ?? buildModel();
      scene.add(model);
      sun.color.set(interior ? "#fff6e4" : "#ffdfac");
      sun.position.set(interior ? -750 : -830, interior ? 960 : 620, 440);
      renderer.shadowMap.needsUpdate = true;
      controls.maxPolarAngle = interior ? 1.04 : 1.47;
    }

    if (interior) {
      highlightRooms(interior, next.from, next.to);
      glowStart = performance.now();
    }
    annotate();
    if (reframe && interior && next.level !== "exterior") {
      updateWalk(interior.group, path, stepPath(next.step, next.level));
    }
    if (pendingFocus) {
      zoomTo(pendingFocus, false);
      pendingFocus = undefined;
    } else if (reframe) fit(!swap);
    schedule();
  }
  const resize = () => {
    w = Math.max(host.clientWidth, 1);
    h = Math.max(host.clientHeight, 1);
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (model) {
      for (const tag of tags) {
        tag.width = tag.element.offsetWidth;
        tag.height = tag.element.offsetHeight;
      }
      fit(false);
    }
  };
  const observer = new ResizeObserver(() => {
    try { resize(); } catch { initial.onFallback(); }
  });
  observer.observe(host);

  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1);
  function hit(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect(),
      x = e.clientX - rect.left,
      y = e.clientY - rect.top;
    for (const tag of tags) {
      if (!tag.bounds || !tag.place) continue;
      const [l, t, r, b] = tag.bounds;
      if (x >= l && x <= r && y >= t && y <= b) return () => state.onPick(tag.place!);
    }
    ray.setFromCamera(new THREE.Vector2((2 * x) / w - 1, 1 - (2 * y) / h), camera);
    if (!interior)
      return model && ray.intersectObject(model.getObjectByName("facade")!).length ? () => state.onLevel(1) : undefined;
    const point = ray.ray.intersectPlane(plane, new THREE.Vector3());
    if (!point) return;
    const stair = stairs.find(({ box: [x, y, w, d] }) =>
      point.x + 490 >= x && point.x + 490 <= x + w && point.z + 385 >= y && point.z + 385 <= y + d);
    if (stair) return () => openAt(state.level === 1 ? 2 : 1, stairCentre(stair));
    for (const place of interior.rooms.keys()) {
      const [a, b, c, d] = place.box;
      if (point.x + 490 >= a && point.x + 490 <= a + c && point.z + 385 >= b && point.z + 385 <= b + d)
        return () => state.onPick(place);
    }
  }
  let down: Point | null = null;
  canvas.onpointerdown = (e) => {
    down = e.isPrimary && e.button === 0 ? [e.clientX, e.clientY] : null;
  };
  canvas.onpointermove = (e) => {
    if (down && Math.hypot(down[0] - e.clientX, down[1] - e.clientY) > 5) down = null;
    if (!e.buttons && e.pointerType === "mouse") {
      const action = hit(e);
      canvas.style.cursor = action ? "pointer" : "grab";
    }
  };
  canvas.onpointercancel = () => {
    down = null;
  };
  canvas.onpointerup = (e) => {
    if (down && Math.hypot(down[0] - e.clientX, down[1] - e.clientY) <= 5) hit(e)?.();
    down = null;
  };
  return {
    resize,
    update,
    command,
    dispose() {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", visibility);
      observer.disconnect();
      controls.dispose();
      if (model) disposeModel(model);
      sun.shadow.dispose();
      renderer.dispose();
      names.replaceChildren();
      canvas.remove();
    },
  };
}

export default function Building3D(props: Props) {
  const host = useRef<HTMLDivElement>(null);
  const viewer = useRef<ReturnType<typeof createViewer> | null>(null);
  const attempted = useRef(false);
  useEffect(() => {
    if (!host.current || attempted.current) return;
    attempted.current = true;
    let renderer: THREE.WebGLRenderer | undefined;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      const instance = createViewer(host.current, props, renderer);
      renderer.domElement.addEventListener("webglcontextlost", props.onFallback);
      viewer.current = instance;
      instance.resize();
    } catch {
      if (!viewer.current) renderer?.dispose();
      props.onFallback();
    }
    return () => {
      renderer?.domElement.removeEventListener("webglcontextlost", props.onFallback);
      if (viewer.current) {
        viewer.current.dispose();
        viewer.current = null;
        attempted.current = false;
      }
    };
  }, [props.onFallback]);
  useEffect(() => {
    viewer.current?.update(props);
  }, [props]);
  return (
    <>
      <div
        className="b3d"
        data-level={props.level}
        ref={host}
        role="group"
        aria-label={props.level === "exterior" ? "PETHS exterior" : "Floor " + props.level + " interactive cutaway"}
      >
        <svg aria-hidden="true" className="route-overlay">
          <g stroke="#baaeff" strokeWidth="1.6" />
          <circle fill="#258eff33" stroke="#76ccff" />
        </svg>
        <div className="building-names" />
      </div>
      <div className="view-tools">
        {props.level === "exterior" && !props.grounds && <button onClick={() => viewer.current?.command("entrance")}>Entrance</button>}
        <button title="Zoom out" onClick={() => viewer.current?.command("out")}>
          −
        </button>
        <button title="Reset view" onClick={() => viewer.current?.command("reset")}>
          Reset
        </button>
        <button title="Zoom in" onClick={() => viewer.current?.command("in")}>
          +
        </button>
      </div>
    </>
  );
}
