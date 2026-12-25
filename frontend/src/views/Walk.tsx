import { farFromRoute } from "../lib/campus";
import type { Fix } from "../lib/position";
import { Icon } from "../components/Icon";
import { useSchoolLocation } from "./useSchoolLocation";
import { useWalkCamera } from "./useWalkCamera";
import { RoomCheck } from "./RoomCheck";
import { reader } from "../lib/sign";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { routes, type Route } from "../lib/directions";
import { hallRect } from "../lib/building";
import { findPlace, halls, places, type Place } from "../lib/school";
import {
  STEP_METRES,
  firstDirection,
  StepCounter,
  UNITS_PER_METRE as UPM,
  aboutMetres,
  angleDiff,
  doorOf,
  nextTurn,
  planWalk,
  spotAt,
  stepAt,
  yawOf,
  type Next,
  type WalkPlan,
} from "../lib/walk";
import "../styles/walk.css";

type Stage = "intro" | "align" | "walking";
const EYE = 1.35; // phone height above the floor, metres

export default function Walk() {
  const params = new URLSearchParams(window.location.hash.slice(1) || window.location.search);
  const from = findPlace(params.get("from"));
  const to = findPlace(params.get("to"));
  const options = from && to && from !== to ? routes(from, to) : [];
  const route = options[Number(params.get("route") ?? 0)] ?? options[0];
  if (!from || !to || !route) {
    return (
      <main className="walk walk-empty">
        <h1>Pick a route first</h1>
        <p>Open the school map, choose where you're starting and where you're going, then tap Walk with camera.</p>
        <a className="walk-button is-primary" href="/map">
          Open the school map
        </a>
      </main>
    );
  }
  return <WalkGate from={from} to={to} route={route} />;
}

type Trip = { from: Place; to: Place; route: Route };

// Preview skips the school check so the walk can be tried away from PETHS.
// It exists only on the dev server (npm run dev / dev:phone), never in a build.
const CAN_PREVIEW = import.meta.env.DEV;

function WalkGate(trip: Trip) {
  // Once PETHS is confirmed, weak indoor GPS doesn't end the walk.
  const location = useSchoolLocation({ hold: true });
  const [done, setDone] = useState(false);
  const [preview, setPreview] = useState(false);
  function finish() {
    location.stop();
    setDone(true);
  }
  if (done)
    return (
      <main className="walk no-camera walk-empty">
        <div className="walk-check">
          <Icon name="check" size={32} />
        </div>
        <h1>You found {trip.to.name}</h1>
        <p>Camera and location are off.</p>
        <a className="walk-button is-primary" href="/map">
          Done
        </a>
      </main>
    );
  if (location.fix || preview)
    return <WalkView {...trip} fix={location.fix} weak={!!location.weak} preview={preview} finish={finish} />;
  const checking = location.status === "checking";
  return (
    <Welcome
      {...trip}
      status={location.message}
      action={checking ? "Cancel" : location.status === "idle" ? "Check location" : "Check again"}
      onClick={checking ? location.stop : location.start}
      onPreview={CAN_PREVIEW ? () => { location.stop(); setPreview(true); } : undefined}
    />
  );
}

function Welcome({
  from,
  to,
  route,
  status,
  action,
  onClick,
  accuracy,
  preview,
  onPreview,
}: Trip & {
  status?: string;
  action: string;
  onClick: () => void;
  accuracy?: number;
  preview?: boolean;
  onPreview?: () => void;
}) {
  const walk = useMemo(() => planWalk(route), [route]);
  const ready = accuracy !== undefined || !!preview;
  return (
    <div className="walk no-camera walk-welcome">
      <section className="walk-intro">
        <p className="walk-kicker">
          <Icon name="compass" size={20} /> PETHS · Walk with camera
        </p>
        <h1>Find {to.name}</h1>
        <div className="walk-preview">
          <MiniMap walk={walk} d={0} leg={0} facing={0} />
          <div className="walk-stops">
            <div>
              <small>Floor {from.floor} · Start</small>
              <b>{from.name}</b>
            </div>
            <div>
              <small>Floor {to.floor} · Finish</small>
              <b>{to.name}</b>
            </div>
          </div>
        </div>
        <div role="status">
          {preview ? (
            <b className="walk-alert">Preview · not checked at school. Arrows won’t match real hallways.</b>
          ) : ready ? (
            <b className="walk-near">
              <Icon name="check" /> Near PETHS · GPS ±{Math.ceil(accuracy!)} m
            </b>
          ) : (
            status && <b className="walk-alert">{status}</b>
          )}
        </div>
        <p>
          {ready
            ? "At a different door? Scan its room number after opening the camera. We’ll ask you to confirm before changing your route."
            : "Live directions work at school. Allow location to check that you’re near the building. You can plan a route from anywhere."}
        </p>
        <p className="walk-fine">
          {ready
            ? "Your camera and motion sensors help estimate turns and steps. Look up and follow posted signs. Stop before using your phone."
            : "GPS can’t tell which floor or room you’re on. Your location and camera images stay on this device."}
        </p>
        <div className="walk-actions">
          <a className="walk-button" href="/map">
            Map
          </a>
          <button className="walk-button is-primary" onClick={onClick}>
            {action}
          </button>
        </div>
        {onPreview && (
          <button className="walk-preview-link" onClick={onPreview}>
            Developer preview: try it away from school
          </button>
        )}
      </section>
    </div>
  );
}

function WalkView({
  from: initial,
  to,
  route: original,
  fix,
  weak,
  preview,
  finish,
}: Trip & { fix?: Fix; weak: boolean; preview: boolean; finish: () => void }) {
  const [{ from, route }, setTrip] = useState({ from: initial, route: original });
  const walk = useMemo(() => planWalk(route), [route]);
  const [stage, setStage] = useState<Stage>("intro");
  const [confirmed, setConfirmed] = useState(false);
  const [counting, setCounting] = useState(false);
  const [motion, setMotion] = useState(false);
  const [scanning, setScanning] = useState(false);
  const cameraState = useWalkCamera();
  const [overlayFailed, setOverlayFailed] = useState(false);
  const { mode, video } = cameraState;
  const front = mode === "user";
  const loading = mode === "loading";
  const rear = mode === "environment";
  const paused = front || scanning || loading;
  const [d, setD] = useState(0); // metres along the route
  const [leg, setLeg] = useState(0); // which floor's leg we're on
  const [facing, setFacing] = useState(0); // camera heading minus route heading, radians
  const started = stage !== "intro";
  const host = useRef<HTMLDivElement>(null);
  const live = useRef({
    d: 0,
    leg: 0,
    stage: "intro" as Stage,
    offset: 0,
    camera: false,
    orientation: null as null | { a: number; b: number; g: number },
  });
  const calibrate = useRef<() => void>(() => {});

  const gate = walk.legs[leg].start + walk.legs[leg].length; // the stairs or the end
  const next = nextTurn(walk, d, leg);
  const step = stepAt(walk, d, leg);
  const toGo = next.at - d;
  const checkStart = !!fix && !weak && stage === "align" && !confirmed && farFromRoute(fix, spotAt(walk, d, leg));
  const initialDirection = firstDirection(from, route.steps[0]);

  // Keep the render loop's copy in step with React's.
  useEffect(() => {
    live.current.d = d;
    live.current.leg = leg;
    live.current.stage = paused ? "intro" : stage;
    live.current.camera = rear;
  }, [d, leg, stage, paused, rear]);

  function start() {
    // iOS asks for motion access, and only from a tap.
    const orientationEvent = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
    const motionEvent = window.DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> };
    for (const event of [orientationEvent, motionEvent]) {
      try {
        void event?.requestPermission?.().catch(() => {});
      } catch {
        /* Manual controls remain available. */
      }
    }
    setStage("align");
    void cameraState.open();
  }

  // Close the sign reader when leaving the walk.
  useEffect(() => () => reader.close(), []);

  useEffect(() => {
    if (!started || !navigator.wakeLock) return;
    const lock = navigator.wakeLock.request("screen").catch(() => undefined);
    return () => {
      void lock.then((handle) => handle?.release()).catch(() => {});
    };
  }, [started]);

  // Motion sensors: facing from orientation, steps from acceleration.
  useEffect(() => {
    if (!started) return;
    const counter = new StepCounter();
    const onOrient = (e: DeviceOrientationEvent) => {
      if (e.alpha === null || e.beta === null || e.gamma === null) return;
      live.current.orientation = { a: e.alpha, b: e.beta, g: e.gamma };
      setMotion(true);
    };
    const onMotion = (e: DeviceMotionEvent) => {
      const g = e.accelerationIncludingGravity;
      if (!g || g.x === null || g.y === null || g.z === null) return;
      if (!counter.push(e.timeStamp, g.x, g.y, g.z) || live.current.stage !== "walking") return;
      setCounting(true);
      const { leg: l } = live.current;
      const end = walk.legs[l].start + walk.legs[l].length;
      setD((value) => Math.min(end, value + STEP_METRES));
    };
    window.addEventListener("deviceorientation", onOrient);
    window.addEventListener("devicemotion", onMotion);
    return () => {
      window.removeEventListener("deviceorientation", onOrient);
      window.removeEventListener("devicemotion", onMotion);
    };
  }, [walk, started]);

  // The 3D overlay.
  useEffect(() => {
    if (!started) return;
    const el = host.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setOverlayFailed(true);
      return;
    }
    const lost = () => setOverlayFailed(true);
    renderer.domElement.addEventListener("webglcontextlost", lost);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 200);
    scene.add(new THREE.HemisphereLight("#ffffff", "#6b5fae", 2.2));
    const key = new THREE.DirectionalLight("#ffffff", 1.6);
    key.position.set(2, 6, 3);
    scene.add(key);

    const violet = new THREE.MeshStandardMaterial({
      color: "#7d5cff",
      emissive: "#5b3dff",
      emissiveIntensity: 0.65,
      roughness: 0.35,
      transparent: true,
    });
    const pink = new THREE.MeshStandardMaterial({
      color: "#ff7aa8",
      emissive: "#d43f75",
      emissiveIntensity: 0.6,
      roughness: 0.35,
    });

    const world = (x: number, y: number, h = 0) => new THREE.Vector3(x / UPM, h, y / UPM);

    // Floor chevrons, flowing forward.
    const chevronShape = new THREE.Shape();
    [
      [-0.42, -0.05],
      [0, 0.32],
      [0.42, -0.05],
      [0.42, -0.26],
      [0, 0.11],
      [-0.42, -0.26],
    ].forEach(([x, y], i) => (i ? chevronShape.lineTo(x, y) : chevronShape.moveTo(x, y)));
    const chevronGeo = new THREE.ShapeGeometry(chevronShape).rotateX(-Math.PI / 2);
    const COUNT = 16,
      GAP = 1.5;
    const chevrons = [...Array(COUNT)].map(() => {
      const m = new THREE.Mesh(chevronGeo, violet.clone());
      scene.add(m);
      return m;
    });

    // The arrow at the next turn: a flat arrow standing up, pointing down the new hallway.
    const arrowShape = new THREE.Shape();
    [
      [0, -0.1],
      [0.62, -0.1],
      [0.62, -0.3],
      [1.05, 0],
      [0.62, 0.3],
      [0.62, 0.1],
      [0, 0.1],
    ].forEach(([x, y], i) => (i ? arrowShape.lineTo(x, y) : arrowShape.moveTo(x, y)));
    const turnArrow = new THREE.Mesh(
      new THREE.ExtrudeGeometry(arrowShape, {
        depth: 0.08,
        bevelEnabled: true,
        bevelSize: 0.02,
        bevelThickness: 0.02,
        bevelSegments: 2,
      }),
      violet,
    );
    turnArrow.scale.setScalar(1.3);
    scene.add(turnArrow);

    // Stairs: an arrow pointing up (or down). Arriving: a pin.
    const stairArrow = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.7, 16), violet);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.4, 24), violet);
    head.position.y = 0.55;
    stairArrow.add(shaft, head);
    scene.add(stairArrow);
    const pin = new THREE.Group();
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.28, 32, 16), pink);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.5, 24), pink);
    tip.rotation.x = Math.PI;
    tip.position.y = -0.36;
    pin.add(ball, tip);
    const tagCanvas = document.createElement("canvas");
    tagCanvas.width = 512;
    tagCanvas.height = 128;
    const tg = tagCanvas.getContext("2d")!;
    tg.fillStyle = "rgba(20,17,36,0.85)";
    tg.beginPath();
    tg.roundRect(8, 16, 496, 96, 48);
    tg.fill();
    tg.fillStyle = "#fff";
    tg.font = "700 52px system-ui, sans-serif";
    tg.textAlign = "center";
    tg.textBaseline = "middle";
    tg.fillText(to.name, 256, 66);
    const tag = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(tagCanvas), depthTest: false }),
    );
    tag.scale.set(1.6, 0.4, 1);
    tag.position.y = 0.62;
    pin.add(tag);
    pin.scale.setScalar(1.6);
    scene.add(pin);
    const door = doorOf(to);

    // Without a camera picture, a faint tiled floor along each hallway shows where you are.
    const grid = document.createElement("canvas");
    grid.width = grid.height = 64;
    const gg = grid.getContext("2d")!;
    gg.fillStyle = "rgba(160, 150, 210, 0.16)";
    gg.fillRect(0, 0, 64, 64);
    gg.strokeStyle = "rgba(200, 190, 255, 0.35)";
    gg.lineWidth = 2;
    gg.strokeRect(0, 0, 64, 64);
    const gridTex = new THREE.CanvasTexture(grid);
    gridTex.wrapS = gridTex.wrapT = THREE.RepeatWrapping;
    const floors = { 1: new THREE.Group(), 2: new THREE.Group() };
    for (const hall of halls) {
      const [x, y, w, h] = hallRect(hall.from, hall.to, 16);
      const tex = gridTex.clone();
      tex.repeat.set(w / UPM / 1.2, h / UPM / 1.2);
      const strip = new THREE.Mesh(
        new THREE.PlaneGeometry(w / UPM, h / UPM).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
      );
      strip.position.copy(world(x + w / 2, y + h / 2, 0));
      floors[hall.floor].add(strip);
    }
    scene.add(floors[1], floors[2]);

    const position = new THREE.Vector3();
    let first = true;
    let yaw = 0; // used without motion sensors
    let snapSince = 0;
    const deviceQ = new THREE.Quaternion();
    const turnQ = new THREE.Quaternion();
    const screenQ = new THREE.Quaternion();
    const fixQ = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)); // camera looks out the back of the phone
    const zAxis = new THREE.Vector3(0, 0, 1),
      yAxis = new THREE.Vector3(0, 1, 0);
    const forward = new THREE.Vector3();
    const euler = new THREE.Euler();
    const screenAngle = () => THREE.MathUtils.degToRad(screen.orientation?.angle ?? 0);

    function devicePose(): boolean {
      const o = live.current.orientation;
      if (!o) return false;
      const rad = THREE.MathUtils.degToRad;
      deviceQ
        .setFromEuler(euler.set(rad(o.b), rad(o.a), -rad(o.g), "YXZ"))
        .multiply(fixQ)
        .multiply(screenQ.setFromAxisAngle(zAxis, -screenAngle()));
      return true;
    }
    const yawOfCamera = (q: THREE.Quaternion) => {
      forward.set(0, 0, -1).applyQuaternion(q);
      return Math.atan2(-forward.x, -forward.z);
    };
    // "I'm facing that way": line the phone's heading up with the route's.
    calibrate.current = () => {
      const { d: dist, leg: l } = live.current;
      const spot = spotAt(walk, dist, l);
      if (devicePose()) live.current.offset = yawOf(spot.dx, spot.dy) - yawOfCamera(deviceQ);
    };

    const resize = () => {
      const { clientWidth: w, clientHeight: h } = el;
      renderer.setSize(w, h);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();

    let frame = 0;
    const startTime = performance.now();
    const loop = () => {
      frame = requestAnimationFrame(loop);
      const t = (performance.now() - startTime) / 1000;
      const { d: dist, leg: l, stage: s } = live.current;
      if (s !== "walking") {
        snapSince = 0;
        first = true;
        return;
      }
      const spot = spotAt(walk, dist, l);
      const target = world(spot.x, spot.y, EYE);
      if (first) {
        position.copy(target);
        first = false;
      }
      position.lerp(target, 0.08);
      camera.position.copy(position);
      const routeYaw = yawOf(spot.dx, spot.dy);
      floors[1].visible = !live.current.camera && spot.floor === 1;
      floors[2].visible = !live.current.camera && spot.floor === 2;

      // Facing: the phone's sensors, turned to line up with the plan; or straight along the route.
      if (devicePose()) {
        camera.quaternion.copy(turnQ.setFromAxisAngle(yAxis, live.current.offset)).multiply(deviceQ);
      } else {
        yaw += angleDiff(routeYaw, yaw) * 0.08;
        camera.quaternion.setFromEuler(euler.set(-0.32, yaw, 0, "YXZ"));
      }
      const camYaw = yawOfCamera(camera.quaternion);
      const off = angleDiff(camYaw, routeYaw);
      setFacing((v) => (Math.abs(v - off) > 0.15 ? off : v));

      // Chevrons along the rest of this floor's route.
      const end = walk.legs[l].start + walk.legs[l].length;
      chevrons.forEach((m, k) => {
        const along = dist + 1.2 + ((k * GAP + t * 1.1) % (COUNT * GAP));
        const visible = along < end;
        m.visible = visible;
        if (!visible) return;
        const p = spotAt(walk, along, l);
        m.position.copy(world(p.x, p.y, 0.02));
        m.rotation.y = yawOf(p.dx, p.dy);
        const ahead = along - dist;
        (m.material as THREE.MeshStandardMaterial).opacity =
          Math.min(1, ahead / 1.5) * Math.max(0, 1 - ahead / (COUNT * GAP));
      });

      // What's next: a turn arrow, the stairs or the pin.
      const nx = nextTurn(walk, dist, l);
      const near = nx.at - dist < 30;
      const bob = Math.sin(t * 2.4) * 0.06;
      turnArrow.visible = near && (nx.turn === "left" || nx.turn === "right" || nx.turn === "around");
      if (turnArrow.visible) {
        turnArrow.position.copy(world(nx.x, nx.y, 1.25 + bob));
        turnArrow.rotation.set(0, Math.atan2(-nx.dy, nx.dx), 0);
      }
      stairArrow.visible = near && (nx.turn === "up" || nx.turn === "down");
      if (stairArrow.visible) {
        // Float it a few steps ahead once you're at the stairwell, so it stays in view.
        const ahead = Math.max(0, 2.5 - (nx.at - dist)) * UPM;
        stairArrow.position.copy(world(nx.x + nx.dx * ahead, nx.y + nx.dy * ahead, 1.1 + bob));
        stairArrow.rotation.set(nx.turn === "down" ? Math.PI : 0, t, 0);
      }
      pin.visible = nx.turn === "arrive" && nx.at - dist < 40;
      if (pin.visible) pin.position.copy(world(door.x, door.y, 1.55 + bob));

      // Turning to face the next hallway near a corner means you're at it.
      if (s === "walking" && live.current.orientation && (nx.turn === "left" || nx.turn === "right")) {
        const lined = nx.at - dist < 9 && Math.abs(angleDiff(camYaw, yawOf(nx.dx, nx.dy))) < 0.5;
        if (!lined) snapSince = 0;
        else if (!snapSince) snapSince = t;
        else if (t - snapSince > 0.8) {
          snapSince = 0;
          setD(nx.at + 0.3);
        }
      }
      renderer.render(scene, camera);
    };
    loop();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
        if (o instanceof THREE.Mesh || o instanceof THREE.Sprite) {
          const m = o.material as THREE.Material & { map?: THREE.Texture };
          m.map?.dispose();
          m.dispose();
        }
      });
      renderer.domElement.removeEventListener("webglcontextlost", lost);
      renderer.dispose();
      el.replaceChildren();
    };
  }, [walk, to, started]);

  const atGate = d >= gate - 0.4 && leg < walk.legs.length - 1;
  const advance = () => {
    if (atGate) {
      setLeg(leg + 1);
      setD(walk.legs[leg + 1].start);
      return;
    }
    if (next.turn === "arrive") {
      finish();
      return;
    }
    setD(Math.min(gate, next.at + 0.3));
  };
  const nextLabel = atGate
    ? `I'm on floor ${walk.legs[leg + 1].floor}`
    : next.turn === "arrive"
      ? "I'm here"
      : next.turn === "up" || next.turn === "down"
        ? "I'm at the stairs"
        : "I'm at the turn";
  function confirmDoor(place: Place) {
    if (place === to) return finish();
    const updated = routes(place, to)[0];
    if (!updated) return;
    setConfirmed(true);
    setTrip({ from: place, route: updated });
    setD(0);
    setLeg(0);
    setStage("align");
    setScanning(false);
  }
  if (!started)
    return <Welcome {...{ from, to, route, preview, accuracy: fix?.accuracy }} action="Open camera" onClick={start} />;

  return (
    <main className={`walk ${rear || front || loading ? "has-camera" : "no-camera"} ${front ? "is-front" : ""}`}>
      <video ref={video} className="walk-video" playsInline muted autoPlay />
      <div ref={host} className="walk-scene" hidden={paused || stage === "align"} aria-hidden="true" />
      {scanning ? (
        <RoomCheck video={video} camera={rear} confirm={confirmDoor} cancel={() => setScanning(false)} />
      ) : (
        <>
          <div className="walk-hud">
            {paused ? (
              <header className="walk-banner" role="status">
                <span className="walk-turn">
                  <Icon name="pause" size={26} />
                </span>
                <div>
                  <b>{loading ? "Opening camera…" : "Front camera · Paused"}</b>
                  <span>Use the back camera for hallway directions.</span>
                </div>
              </header>
            ) : stage === "align" ? (
              <header className="walk-banner">
                <span className="walk-turn">
                  <Icon name="pin" size={26} />
                </span>
                <div>
                  <b>Start at {from.name}</b>
                  <span>
                    Floor {from.floor} · Going to {to.name}
                  </span>
                </div>
              </header>
            ) : (
              <Banner
                next={next}
                toGo={toGo}
                atGate={atGate}
                walk={walk}
                leg={leg}
                to={to}
                sub={step === route.steps[0] ? initialDirection : step?.text}
              />
            )}
            <div className="walk-tools">
              <div className="walk-toolbox">
                <span>
                  {preview
                    ? "Preview"
                    : stage === "walking"
                      ? "Floor " + walk.legs[leg].floor + " · Estimated"
                      : weak
                        ? "GPS weak · using steps"
                        : "GPS ±" + Math.ceil(fix!.accuracy) + " m"}
                </span>
                <button disabled={loading} onClick={() => cameraState.open(rear ? "user" : "environment")}>
                  <Icon name="sync" size={19} />
                  {front ? "Back camera" : rear ? "Front camera" : "Try camera"}
                </button>
                {overlayFailed && <small role="status">3D arrows unavailable. Follow the mini map and steps.</small>}
                {cameraState.message && <small role="status">{cameraState.message}</small>}
              </div>
              {!paused && <MiniMap walk={walk} d={d} leg={leg} facing={stage === "align" ? 0 : facing} />}
            </div>
          </div>
          {!paused && stage === "walking" && motion && Math.abs(facing) > 1.1 && !atGate && (
            <div
              className={`walk-facing is-${Math.abs(facing) > 2.4 ? "around" : facing > 0 ? "right" : "left"}`}
              role="status"
            >
              {Math.abs(facing) > 2.4 ? "Turn around" : facing > 0 ? "Turn right" : "Turn left"}
            </div>
          )}
          <section className="walk-sheet walk-controls">
            {paused ? (
              <p>{front ? "Switch back when you’re ready to continue." : "Waiting for camera access…"}</p>
            ) : stage === "align" ? (
              <>
                <h2>{confirmed ? "Face the hallway" : "Are you at " + from.name + "?"}</h2>
                {checkStart && <p className="walk-warning">GPS looks far from this start. Check a nearby door.</p>}
                <p>
                  {initialDirection} {!motion && "Use the buttons at each turn."}
                </p>
                <button
                  className="walk-button is-primary"
                  onClick={() => {
                    calibrate.current();
                    setStage("walking");
                  }}
                >
                  {confirmed ? "Start walking" : "Yes, start walking"}
                </button>
              </>
            ) : (
              <>
                <div
                  className="walk-progress"
                  role="progressbar"
                  aria-label="Estimated progress"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round((d / walk.length) * 100)}
                >
                  <span style={{ width: `${(d / walk.length) * 100}%` }} />
                </div>
                <p className="walk-left">
                  {walk.length - d < 3
                    ? "Check the sign for " + to.name
                    : "About " + aboutMetres(walk.length - d) + " to " + to.name}
                </p>
                <div className="walk-actions">
                  <button
                    className="walk-button"
                    onClick={() => setD(Math.max(walk.legs[leg].start, d - 5))}
                    aria-label="Move back 5 metres"
                  >
                    −5 m
                  </button>
                  {!counting && (
                    <button
                      className="walk-button"
                      onClick={() => setD(Math.min(gate, d + 5))}
                      aria-label="Move forward 5 metres"
                    >
                      +5 m
                    </button>
                  )}
                  <button className="walk-button is-primary" onClick={advance}>
                    {nextLabel}
                  </button>
                </div>
              </>
            )}
            <div className="walk-links">
              {!paused && (
                <button onClick={() => setScanning(true)}>
                  <Icon name="locate" />
                  {rear ? "Scan room sign" : "Enter a room"}
                </button>
              )}
              {!paused && stage === "walking" && motion && <button onClick={() => calibrate.current()}>Re-aim</button>}
              {paused && <button onClick={cameraState.close}>Camera off</button>}
              <a href="/map">Exit</a>
            </div>
          </section>
        </>
      )}
    </main>
  );
}

const TURN_ICON: Record<Next["turn"], string> = { left: "↰", right: "↱", around: "↶", up: "⇡", down: "⇣", arrive: "◎" };

function Banner({
  next,
  toGo,
  atGate,
  walk,
  leg,
  to,
  sub,
}: {
  next: Next;
  toGo: number;
  atGate: boolean;
  walk: WalkPlan;
  leg: number;
  to: Place;
  sub?: string;
}) {
  const floor = walk.legs[leg + 1]?.floor;
  const when = toGo < 3 ? "now" : `in ${aboutMetres(toGo)}`;
  const text = atGate
    ? `Take the stairs ${next.turn} to floor ${floor}`
    : next.turn === "arrive"
      ? toGo < 3
        ? `Look for ${to.name}`
        : `${to.name} is ahead, ${aboutMetres(toGo)}`
      : next.turn === "up" || next.turn === "down"
        ? `Stairs ${when}: go ${next.turn} to floor ${floor}`
        : next.turn === "around"
          ? `Turn around ${when}`
          : `Turn ${next.turn} ${when}`;
  return (
    <header className="walk-banner" role="status" aria-live="polite">
      <span className="walk-turn" aria-hidden="true">
        {TURN_ICON[atGate ? (next.turn as "up" | "down") : next.turn]}
      </span>
      <div>
        <b>{text}</b>
        {sub && <span>{sub}</span>}
      </div>
    </header>
  );
}

/** A small heading-up map of the nearby halls and rooms, with the route. */
function MiniMap({ walk, d, leg, facing }: { walk: WalkPlan; d: number; leg: number; facing: number }) {
  const spot = spotAt(walk, d, leg);
  const heading = Math.atan2(spot.dy, spot.dx) + facing * -1;
  const deg = ((-Math.PI / 2 - heading) * 180) / Math.PI;
  const floor = walk.legs[leg].floor;
  const route = walk.legs[leg].points.map((p) => `${p.x},${p.y}`).join(" ");
  const R = 148;
  return (
    <div className="walk-mini" aria-hidden="true">
      <svg viewBox={`${-R} ${-R} ${R * 2} ${R * 2}`}>
        <g transform={`rotate(${deg}) translate(${-spot.x} ${-spot.y})`}>
          {halls
            .filter((h) => h.floor === floor)
            .map((h, i) => (
              <line key={i} x1={h.from[0]} y1={h.from[1]} x2={h.to[0]} y2={h.to[1]} className="walk-mini-hall" />
            ))}
          {places
            .filter((p) => p.floor === floor && p.zone !== "entry")
            .map((p) => (
              <rect
                key={p.id}
                x={p.box[0]}
                y={p.box[1]}
                width={p.box[2]}
                height={p.box[3]}
                rx={3}
                className="walk-mini-room"
              />
            ))}
          <polyline points={route} className="walk-mini-route" />
          {places
            .filter((p) => p.floor === floor && p.zone !== "entry")
            .map((p) => {
              const [x, y, w, h] = p.box;
              const cx = x + w / 2,
                cy = y + h / 2;
              const distance = Math.hypot(cx - spot.x, cy - spot.y);
              if (distance < 54 || distance > R - 18) return null;
              const title = p.id === "Cafeteria" ? "Café" : p.id;
              if (title.length > 7 || Math.min(w, h) < 38) return null;
              return (
                <text
                  key={p.id}
                  transform={`translate(${cx} ${cy}) rotate(${-deg})`}
                  fill="#fff"
                  textAnchor="middle"
                  dy="0.35em"
                  fontSize={title.length > 3 ? 17 : 20}
                  fontWeight="700"
                >
                  {title}
                </text>
              );
            })}
        </g>
        <circle r="39" fill="#358eff55" stroke="#7acaff" strokeWidth="2" />
        <circle r="22" fill="#1477eb" stroke="#fff" strokeWidth="4" />
        <path d="M0 -14 L11 11 L0 6 L-11 11 Z" className="walk-mini-you" />
      </svg>
    </div>
  );
}
