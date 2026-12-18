import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";

type Point = { x: number; y: number };
const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
const midpoint = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const limit = (n: number) => Math.min(5, Math.max(1, n));
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Work in viewport pixels for pointer gestures and normalized plan coordinates
// for navigation. Only redraw the 3D geometry when the camera actually turns.
export function useMapMotion(model: boolean) {
  const viewport = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [angle, setAngle] = useState(-24);
  const scale = useRef(1);
  const yaw = useRef(-24);
  const pointers = useRef(new Map<number, Point>());
  const moved = useRef(false);
  const frame = useRef(0);
  const rotation = useRef(0);
  const target = useRef(1);

  const applyScale = useCallback((next: number, x: number, y: number) => {
    const el = viewport.current!;
    scale.current = next;
    (el.firstElementChild as HTMLElement).style.width = next * 100 + "%";
    el.scrollLeft = x;
    el.scrollTop = y;
    setZoom(next);
  }, []);
  const reset = useCallback((next = 1, x = .5, y = .5) => {
    cancelAnimationFrame(frame.current);
    cancelAnimationFrame(rotation.current);
    const el = viewport.current!;
    target.current = next;
    applyScale(next, el.clientWidth * (x * next - .5), el.clientHeight * (y * next - .5));
  }, [applyScale]);
  function zoomAt(amount: number, point?: Point) {
    const el = viewport.current!;
    const origin = point ?? { x: el.clientWidth / 2, y: el.clientHeight / 2 };
    const x = (el.scrollLeft + origin.x) / scale.current;
    const y = (el.scrollTop + origin.y) / scale.current;
    const dest = target.current = limit(amount);
    cancelAnimationFrame(frame.current);
    const tick = () => {
      const delta = dest - scale.current;
      const next = Math.abs(delta) < .006 || reduced() ? dest : scale.current + delta * .32;
      applyScale(next, x * next - origin.x, y * next - origin.y);
      if (next !== dest) frame.current = requestAnimationFrame(tick);
    };
    tick();
  }
  function turn(degrees: number) {
    cancelAnimationFrame(rotation.current);
    const start = yaw.current;
    const delta = degrees || ((-24 - start) % 360 + 540) % 360 - 180;
    const time = performance.now();
    const tick = (now: number) => {
      const t = reduced() ? 1 : Math.min(1, Math.max(0, (now - time) / 220));
      setAngle(yaw.current = start + delta * (1 - (1 - t) ** 3));
      if (t < 1) rotation.current = requestAnimationFrame(tick);
    };
    tick(time);
  }
  useEffect(() => {
    const el = viewport.current!;
    function wheel(event: WheelEvent) {
      event.preventDefault();
      const box = el.getBoundingClientRect();
      const speed = event.deltaMode === 0 ? .0025 : .05;
      zoomAt(target.current * Math.exp(-event.deltaY * speed), { x: event.clientX - box.left, y: event.clientY - box.top });
    }
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", wheel);
      cancelAnimationFrame(frame.current);
      cancelAnimationFrame(rotation.current);
    };
  }, []);

  const pos = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  function release(event: PointerEvent<HTMLDivElement>) {
    pointers.current.delete(event.pointerId);
  }
  const gestures = {
    onPointerDown(event: PointerEvent<HTMLDivElement>) {
      if (event.button !== 0) return;
      cancelAnimationFrame(frame.current);
      cancelAnimationFrame(rotation.current);
      target.current = scale.current;
      moved.current = pointers.current.size > 0;
      pointers.current.set(event.pointerId, pos(event));
      if (moved.current) for (const id of pointers.current.keys()) event.currentTarget.setPointerCapture(id);
    },
    onPointerMove(event: PointerEvent<HTMLDivElement>) {
      const el = event.currentTarget;
      const before = pointers.current.get(event.pointerId);
      if (!before) return;
      const after = pos(event);
      if (!moved.current && distance(before, after) < 5) return;
      moved.current = true;
      el.setPointerCapture(event.pointerId);
      pointers.current.set(event.pointerId, after);
      const other = [...pointers.current.values()].find(p => p !== after);
      if (other) {
        const a = midpoint(before, other), b = midpoint(after, other);
        const next = limit(scale.current * distance(after, other) / Math.max(1, distance(before, other)));
        const ratio = next / scale.current;
        target.current = next;
        applyScale(next, (el.scrollLeft + a.x) * ratio - b.x, (el.scrollTop + a.y) * ratio - b.y);
      } else if (model && (scale.current === 1 || event.shiftKey)) {
        yaw.current += (after.x - before.x) * 180 / el.clientWidth;
        cancelAnimationFrame(rotation.current);
        rotation.current = requestAnimationFrame(() => setAngle(yaw.current));
      } else {
        el.scrollBy(before.x - after.x, before.y - after.y);
      }
    },
    onPointerUp: release,
    onPointerLeave(event: PointerEvent<HTMLDivElement>) {
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) release(event);
    },
    onPointerCancel: release,
    onLostPointerCapture(event: PointerEvent<HTMLDivElement>) {
      if (event.target === event.currentTarget) release(event);
    },
    onClickCapture(event: React.MouseEvent) {
      if (moved.current) event.stopPropagation();
    },
  };
  return { viewport, zoom, angle, reset, turn, gestures, zoomBy: (by: number) => zoomAt(target.current + by) };
}
