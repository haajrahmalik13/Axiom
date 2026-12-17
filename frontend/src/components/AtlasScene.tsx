import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Edges, Grid, OrbitControls, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { platformHeight, type AtlasDay, type Marker } from "../lib/atlas";
import { presentTitle } from "../lib/present";
import { fromISO } from "../lib/time";

/** Layout in scene units. */
const CELL_X = 1.72;
const CELL_Z = 1.95;
const SIZE = 1.34;

const COLOR = {
  obsidian: "#13251e",
  platform: "#3b5442",
  past: "#2b3930",
  free: "#284636",
  iris: "#d7e99b",
  amber: "#F3B76C",
  jade: "#8CE0B8",
  rose: "#F29A8E",
  edge: "#74816b",
  done: "#798276",
};

export type CameraCommand = { type: "fit" | "top" | "zoomIn" | "zoomOut" | "focus"; nonce: number };

interface Props {
  days: AtlasDay[];
  weeks: number;
  selectedDate: string | null;
  openItemId: string | null;
  quality: "high" | "low";
  reducedMotion: boolean;
  command: CameraCommand;
  onSelectDay: (date: string) => void;
  onOpenItem: (id: string) => void;
}

export function dayPosition(day: Pick<AtlasDay, "row" | "col">, weeks: number): [number, number] {
  return [(day.col - 3) * CELL_X, (day.row - (weeks - 1) / 2) * CELL_Z];
}

export default function AtlasScene(props: Props) {
  const { quality } = props;
  return (
    <Canvas
      frameloop="demand"
      shadows={quality === "high"}
      dpr={quality === "high" ? [1, 2] : 1}
      camera={{ fov: 38, near: 0.1, far: 120, position: [0, 16, 22] }}
      gl={{ antialias: quality === "high", powerPreference: "high-performance" }}
    >
      <color attach="background" args={[COLOR.obsidian]} />
      <fog attach="fog" args={[COLOR.obsidian, 18, 40]} />
      <Lights quality={quality} />
      <Ground />
      {props.days.map((day) => (
        <Platform
          key={day.date}
          day={day}
          weeks={props.weeks}
          selected={props.selectedDate === day.date}
          openItemId={props.openItemId}
          reducedMotion={props.reducedMotion}
          onSelectDay={props.onSelectDay}
          onOpenItem={props.onOpenItem}
        />
      ))}
      <CameraRig {...props} />
    </Canvas>
  );
}

function Lights({ quality }: { quality: "high" | "low" }) {
  return (
    <>
      <ambientLight intensity={0.35} />
      <hemisphereLight args={["#e3eed9", COLOR.obsidian, 0.45]} />
      <directionalLight
        position={[7, 12, 6]}
        intensity={1.5}
        castShadow={quality === "high"}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
        shadow-bias={-0.0004}
      />
      {/* A cool rim light from behind gives the platforms an edge against the dark. */}
      <directionalLight position={[-6, 5, -10]} intensity={0.5} color={COLOR.iris} />
    </>
  );
}

function Ground() {
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.002} receiveShadow>
        <planeGeometry args={[80, 80]} />
        <shadowMaterial transparent opacity={0.4} />
      </mesh>
      <Grid
        position={[0, -0.001, 0]}
        args={[60, 60]}
        cellSize={0.43}
        cellThickness={0.5}
        cellColor="#233a2d"
        sectionSize={CELL_X}
        sectionThickness={0.8}
        sectionColor="#445747"
        fadeDistance={34}
        fadeStrength={1.6}
        infiniteGrid
      />
    </>
  );
}

/** Height eases toward its target, so a day visibly rises or settles when work changes. */
function useEasedHeight(target: number, reducedMotion: boolean) {
  const current = useRef(reducedMotion ? target : 0.02);
  const { invalidate } = useThree();
  useEffect(() => invalidate(), [target, invalidate]);
  return {
    current,
    step(delta: number) {
      if (reducedMotion) { current.current = target; return false; }
      const next = current.current + (target - current.current) * (1 - Math.exp(-delta * 5));
      const moving = Math.abs(target - next) > 0.001;
      current.current = moving ? next : target;
      return moving;
    },
  };
}

function Platform({ day, weeks, selected, openItemId, reducedMotion, onSelectDay, onOpenItem }: {
  day: AtlasDay; weeks: number; selected: boolean; openItemId: string | null; reducedMotion: boolean;
  onSelectDay: (date: string) => void; onOpenItem: (id: string) => void;
}) {
  const [x, z] = dayPosition(day, weeks);
  const target = platformHeight(day.effort);
  const height = useEasedHeight(target, reducedMotion);
  const body = useRef<THREE.Mesh>(null);
  const top = useRef<THREE.Group>(null);
  const { invalidate } = useThree();
  const [hovered, setHovered] = useState(false);

  useFrame((_, delta) => {
    const moving = height.step(delta);
    const h = height.current.current;
    if (body.current) { body.current.scale.y = h; body.current.position.y = h / 2; }
    if (top.current) top.current.position.y = h;
    if (moving) invalidate();
  });

  const fill = day.isFree ? COLOR.free : day.isPast ? COLOR.past : COLOR.platform;
  const edge = selected || day.isToday ? COLOR.iris : day.isHeavy ? COLOR.rose : day.isFree ? COLOR.jade : COLOR.edge;
  const date = fromISO(day.date);

  return (
    <group position={[x, 0, z]}>
      <RoundedBox
        ref={body}
        args={[SIZE, 1, SIZE]}
        radius={0.05}
        smoothness={3}
        castShadow
        receiveShadow
        onClick={(e) => { e.stopPropagation(); onSelectDay(day.date); }}
        onPointerOver={(e) => { e.stopPropagation(); setHovered(true); document.body.style.cursor = "pointer"; invalidate(); }}
        onPointerOut={() => { setHovered(false); document.body.style.cursor = ""; invalidate(); }}
      >
        <meshStandardMaterial
          color={fill}
          roughness={0.55}
          metalness={0.15}
          emissive={selected ? COLOR.iris : day.isHeavy ? COLOR.rose : day.isFree ? COLOR.jade : "#000000"}
          emissiveIntensity={selected ? 0.16 : day.isHeavy ? 0.06 : day.isFree ? 0.025 : 0}
          transparent={day.isPast}
          opacity={day.isPast ? 0.7 : 1}
        />
        <Edges threshold={20} color={hovered && !selected ? "#b8cc86" : edge} />
      </RoundedBox>

      {day.isToday && (
        <mesh rotation-x={-Math.PI / 2} position-y={0.004}>
          <ringGeometry args={[SIZE * 0.78, SIZE * 0.86, 64]} />
          <meshBasicMaterial color={COLOR.iris} transparent opacity={0.55} toneMapped={false} />
        </mesh>
      )}

      <group ref={top}>
        {day.markers.map((marker, i) => (
          <MarkerMesh
            key={`${marker.kind}-${marker.item.id}`}
            marker={marker}
            index={i}
            count={day.markers.length}
            open={openItemId === marker.item.id}
            onOpenItem={onOpenItem}
          />
        ))}
      </group>

      <SceneLabel position={[0, 0.12, SIZE / 2 + 0.28]}
        text={`${date.getDate()} · ${day.isToday ? "Today" : date.toLocaleDateString("en-US", { weekday: "short" })}`}
        color={day.isToday ? COLOR.iris : day.isPast ? "#afb9af" : "#f5f6e9"} />
    </group>
  );
}

/** Markers stand in a small grid on top of their day. */
function markerOffset(index: number, count: number): [number, number] {
  const perRow = count <= 4 ? count : Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / perRow);
  const col = index % perRow;
  const row = Math.floor(index / perRow);
  const gap = Math.min(0.32, (SIZE - 0.3) / Math.max(perRow, rows));
  return [(col - (perRow - 1) / 2) * gap, (row - (rows - 1) / 2) * gap];
}

function MarkerMesh({ marker, index, count, open, onOpenItem }: {
  marker: Marker; index: number; count: number; open: boolean; onOpenItem: (id: string) => void;
}) {
  const [dx, dz] = markerOffset(index, count);
  const [hovered, setHovered] = useState(false);
  const { invalidate } = useThree();
  const color = marker.done ? COLOR.done : marker.kind === "deadline" ? COLOR.amber : COLOR.iris;
  const lift = marker.kind === "deadline" ? 0.2 + marker.effort * 0.08 : 0.12;
  const scale = open || hovered ? 1.25 : 1;

  return (
    <group position={[dx, lift, dz]} scale={scale}>
      <mesh
        castShadow
        onClick={(e) => { e.stopPropagation(); onOpenItem(marker.item.id); }}
        onPointerOver={(e) => { e.stopPropagation(); setHovered(true); document.body.style.cursor = "pointer"; invalidate(); }}
        onPointerOut={() => { setHovered(false); document.body.style.cursor = ""; invalidate(); }}
      >
        {marker.kind === "deadline"
          ? <cylinderGeometry args={[0.045, 0.085, lift * 2, 6]} />
          : <capsuleGeometry args={[0.075, 0.1, 6, 16]} />}
        <meshStandardMaterial
          color={color}
          roughness={0.35}
          metalness={0.2}
          emissive={color}
          emissiveIntensity={open || hovered ? 0.65 : marker.done ? 0 : 0.22}
          transparent={marker.done}
          opacity={marker.done ? 0.45 : 1}
        />
      </mesh>
      {(hovered || open) && (
        <SceneLabel position={[0, lift + 0.34, 0]} color="#ffffff"
          text={`${marker.kind === "deadline" ? "Deadline" : "Event"} · ${presentTitle(marker.item).title}`} />
      )}
    </group>
  );
}

/** A camera-facing label owned and disposed by the scene along with its marker. */
function SceneLabel({ position, text, color }: { position: [number, number, number]; text: string; color: string }) {
  const canvas = useMemo(() => {
    const image = document.createElement("canvas");
    const ctx = image.getContext("2d")!;
    const label = text.length > 48 ? text.slice(0, 47) + "…" : text;
    const font = "500 28px system-ui, sans-serif";
    ctx.font = font;
    image.width = Math.ceil(ctx.measureText(label).width) + 20;
    image.height = 46;
    ctx.font = font;
    ctx.fillStyle = "#192e26";
    ctx.fillRect(0, 0, image.width, image.height);
    ctx.fillStyle = color;
    ctx.textBaseline = "middle";
    ctx.fillText(label, 10, image.height / 2);
    return image;
  }, [text, color]);
  return (
    <sprite position={position} scale={[0.33 * canvas.width / canvas.height, 0.33, 1]} raycast={() => {}}>
      <spriteMaterial toneMapped={false}>
        <canvasTexture attach="map" args={[canvas]} colorSpace={THREE.SRGBColorSpace} />
      </spriteMaterial>
    </sprite>
  );
}

/** Moves the camera smoothly to the framing each toolbar command asks for. */
function CameraRig({ days, weeks, selectedDate, command, reducedMotion }: Props) {
  const { camera, controls, invalidate } = useThree();
  const goal = useRef<{ position: THREE.Vector3; target: THREE.Vector3 } | null>(null);

  // How far back the camera must sit to see every platform.
  const reach = useMemo(() => {
    const halfX = 3 * CELL_X + SIZE;
    const halfZ = ((weeks - 1) / 2) * CELL_Z + SIZE;
    const radius = Math.hypot(halfX, halfZ);
    const fov = ((camera as THREE.PerspectiveCamera).fov * Math.PI) / 180;
    return radius / Math.sin(fov / 2);
  }, [weeks, camera]);

  useEffect(() => {
    const orbit = controls as unknown as OrbitControlsImpl | null;
    if (!orbit) return;
    orbit.maxDistance = reach * 1.8;
    orbit.minDistance = 2.2;
    const target = orbit.target.clone();
    const offset = camera.position.clone().sub(target);

    switch (command.type) {
      case "fit":
        goal.current = { target: new THREE.Vector3(0, 0, -1.1), position: new THREE.Vector3(0, reach * 0.58, reach * 0.72 - 1.1) };
        break;
      case "top":
        goal.current = { target: new THREE.Vector3(0, 0, 0), position: new THREE.Vector3(0, reach * 0.85, 0.01) };
        break;
      case "zoomIn":
      case "zoomOut": {
        const factor = command.type === "zoomIn" ? 0.72 : 1.38;
        const length = THREE.MathUtils.clamp(offset.length() * factor, orbit.minDistance, orbit.maxDistance);
        goal.current = { target, position: target.clone().add(offset.setLength(length)) };
        break;
      }
      case "focus": {
        const day = days.find((d) => d.date === selectedDate);
        if (!day) return;
        const [x, z] = dayPosition(day, weeks);
        const focus = new THREE.Vector3(x, platformHeight(day.effort) / 2, z);
        goal.current = { target: focus, position: focus.clone().add(new THREE.Vector3(0, 4.2, 5.4)) };
        break;
      }
    }
    if (reducedMotion && goal.current) {
      camera.position.copy(goal.current.position);
      orbit.target.copy(goal.current.target);
      orbit.update();
      goal.current = null;
    }
    invalidate();
    // Only a new command (its nonce) moves the camera.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [command.nonce, controls, reach]);

  useFrame((_, delta) => {
    const orbit = controls as unknown as OrbitControlsImpl | null;
    if (!goal.current || !orbit) return;
    const k = 1 - Math.exp(-delta * 4.5);
    camera.position.lerp(goal.current.position, k);
    orbit.target.lerp(goal.current.target, k);
    orbit.update();
    const settled = camera.position.distanceTo(goal.current.position) < 0.01
      && orbit.target.distanceTo(goal.current.target) < 0.01;
    if (settled) goal.current = null;
    invalidate();
  });

  return (
    <OrbitControls
      makeDefault
      enableDamping
      dampingFactor={0.09}
      maxPolarAngle={Math.PI * 0.44}
      rotateSpeed={0.7}
      zoomSpeed={0.8}
    />
  );
}
