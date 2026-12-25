import { useEffect, useMemo, useRef, useState } from "react";
import type { Item } from "../types";
import type { Mood } from "../lib/buddy";
import * as focus from "../lib/focus";
import { useHoliday } from "../lib/holidays";
import { inside, look, loadPip, pipNote, refit, savePip, step, type Body } from "../lib/pip";
import { Axi } from "./Axi";
import { Icon } from "./Icon";
import { cx } from "./ui";
import { prefersCalm, usePrefs } from "../lib/prefs";
import "../styles/pip.css";

const SIZE = 92;
const reduced = () => prefersCalm();
const box = () => ({ w: window.innerWidth, h: window.innerHeight, size: SIZE });
const home = () => {
  const narrow = window.innerWidth < 760; // the phone tab bar sits at the bottom
  return { x: window.innerWidth - SIZE - (narrow ? 12 : 28), y: window.innerHeight - SIZE - (narrow ? 92 : 24) };
};

interface Props {
  items: Item[];
  today: string;
  timer: focus.Timer;
  now: number;
  onOpen: (id: string) => void;
  onStartFocus: () => void;
  onPause: () => void;
  onFocusPage: () => void;
}

/**
 * Pip floats over every page. Drag it anywhere, or throw it and it bounces off
 * the edges; its eyes follow your pointer. Tap it for what's next and the
 * focus timer, wherever you are. Tuck it away and it waits at the edge.
 */
export function PipPal({ items, today, timer, now, onOpen, onStartFocus, onPause, onFocusPage }: Props) {
  const saved = useMemo(loadPip, []);
  const [pos, setPos] = useState(() => (saved ? inside(saved, box()) : home()));
  const [tucked, setTucked] = useState(saved?.tucked ?? true);
  const [open, setOpen] = useState(false);
  const [held, setHeld] = useState(false);
  const [squish, setSquish] = useState<"x" | "y" | null>(null);
  const [hop, setHop] = useState(0);
  const [act, setAct] = useState<"walk" | "hop" | "wave" | null>(null);
  const [faceLeft, setFaceLeft] = useState(false);
  const { pip: wanted } = usePrefs();

  const el = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const body = useRef<Body>({ ...pos, vx: 0, vy: 0 });
  const frame = useRef(0);
  const dragged = useRef(false);
  const drag = useRef<{ dx: number; dy: number; sx: number; sy: number; moved: boolean; trail: { x: number; y: number; t: number }[] } | null>(null);

  const place = (p: { x: number; y: number }) => {
    if (el.current) el.current.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`;
  };
  const settle = () => {
    const p = { x: body.current.x, y: body.current.y };
    setPos(p);
    savePip({ ...p, tucked: false });
  };

  function glide() {
    cancelAnimationFrame(frame.current);
    let last = performance.now();
    const tick = (t: number) => {
      const dt = Math.min(0.032, (t - last) / 1000);
      last = t;
      const r = step(body.current, box(), dt);
      body.current = r.body;
      place(r.body);
      if (r.hit) { setSquish(r.hit); window.setTimeout(() => setSquish(null), 160); }
      if (r.resting) { settle(); return; }
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }

  // Stay inside the window when it changes size.
  useEffect(() => {
    let last = box();
    const fit = () => {
      const next = box();
      const p = refit(body.current, last, next);
      last = next;
      body.current = { ...body.current, ...p };
      place(p);
      setPos(p);
    };
    window.addEventListener("resize", fit);
    return () => { window.removeEventListener("resize", fit); cancelAnimationFrame(frame.current); };
  }, []);

  // Eyes follow the pointer (once a frame at most).
  useEffect(() => {
    if (reduced() || tucked) return;
    let pending = 0;
    const onMove = (e: PointerEvent) => {
      if (pending) return;
      pending = requestAnimationFrame(() => {
        pending = 0;
        const centre = { x: body.current.x + SIZE / 2, y: body.current.y + SIZE * 0.42 };
        const l = look(centre, { x: e.clientX, y: e.clientY });
        el.current?.style.setProperty("--look-x", `${l.x.toFixed(2)}px`);
        el.current?.style.setProperty("--look-y", `${l.y.toFixed(2)}px`);
      });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => { window.removeEventListener("pointermove", onMove); cancelAnimationFrame(pending); };
  }, [tucked]);

  // Close the panel on Escape or a tap somewhere else.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!panel.current?.contains(target) && !el.current?.contains(target)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("pointerdown", onDown); };
  }, [open]);

  // Left alone, Pip keeps itself busy: a short walk, a hop or a wave every few seconds.
  const busy = useRef(false);
  busy.current = held || open || tucked;
  useEffect(() => {
    if (reduced()) return;
    let timer = 0, walking = 0;
    const next = () => { timer = window.setTimeout(doSomething, 5000 + Math.random() * 8000); };
    const doSomething = () => {
      if (busy.current || document.hidden || drag.current) { next(); return; }
      const roll = Math.random();
      if (roll < 0.55) {
        const b = box(), room = b.w - b.size;
        let dir = Math.random() < 0.5 ? -1 : 1;
        if (body.current.x + dir * 120 < 0 || body.current.x + dir * 120 > room) dir = -dir;
        const target = Math.min(room, Math.max(0, body.current.x + dir * (90 + Math.random() * 170)));
        setFaceLeft(dir < 0);
        setAct("walk");
        let last = performance.now();
        const stepFrame = (t: number) => {
          const dt = Math.min(0.05, (t - last) / 1000);
          last = t;
          if (busy.current || drag.current) { setAct(null); return; }
          const x = body.current.x + dir * 64 * dt;
          const done = dir > 0 ? x >= target : x <= target;
          body.current = { ...body.current, x: done ? target : x, vx: 0, vy: 0 };
          place(body.current);
          if (done) { setAct(null); settle(); next(); return; }
          walking = requestAnimationFrame(stepFrame);
        };
        walking = requestAnimationFrame(stepFrame);
        return;
      }
      setAct(roll < 0.82 ? "hop" : "wave");
      window.setTimeout(() => setAct(null), 1600);
      next();
    };
    next();
    return () => { window.clearTimeout(timer); cancelAnimationFrame(walking); };
  }, []);

  function onPointerDown(e: React.PointerEvent) {
    if (e.button !== 0) return;
    cancelAnimationFrame(frame.current);
    e.currentTarget.setPointerCapture(e.pointerId);
    const t = performance.now();
    drag.current = { dx: e.clientX - body.current.x, dy: e.clientY - body.current.y, sx: e.clientX, sy: e.clientY, moved: false,
      trail: [{ x: e.clientX, y: e.clientY, t }] };
  }

  function onPointerMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 5) { d.moved = true; setHeld(true); setOpen(false); }
    if (!d.moved) return;
    const p = inside({ x: e.clientX - d.dx, y: e.clientY - d.dy }, box());
    body.current = { ...p, vx: 0, vy: 0 };
    place(p);
    const t = performance.now();
    d.trail = [...d.trail.filter((s) => t - s.t < 90), { x: e.clientX, y: e.clientY, t }];
  }

  function onPointerUp() {
    const d = drag.current;
    drag.current = null;
    if (!d?.moved) return;
    dragged.current = true; // the click that follows isn't a tap
    setHeld(false);
    const first = d.trail[0], last = d.trail[d.trail.length - 1];
    const dt = Math.max(0.016, (last.t - first.t) / 1000);
    const cap = (v: number) => Math.max(-3200, Math.min(3200, v));
    body.current = { ...body.current, vx: cap((last.x - first.x) / dt), vy: cap((last.y - first.y) / dt) };
    if (reduced() || Math.hypot(body.current.vx, body.current.vy) < 60) settle();
    else glide();
  }

  function onClick() {
    if (dragged.current) { dragged.current = false; return; }
    setOpen((o) => !o);
    setHop((n) => n + 1);
  }

  /** Double-tap: Pip jumps somewhere for fun. */
  function boing() {
    if (reduced()) return;
    const angle = Math.random() * Math.PI * 2;
    body.current = { ...body.current, vx: Math.cos(angle) * 2200, vy: Math.sin(angle) * 2200 };
    setOpen(false);
    glide();
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const move = { ArrowLeft: [-32, 0], ArrowRight: [32, 0], ArrowUp: [0, -32], ArrowDown: [0, 32] }[e.key];
    if (!move) return;
    e.preventDefault();
    const p = inside({ x: body.current.x + move[0], y: body.current.y + move[1] }, box());
    body.current = { ...p, vx: 0, vy: 0 };
    place(p);
    settle();
  }

  function tuck() {
    setOpen(false);
    setTucked(true);
    savePip({ x: body.current.x, y: body.current.y, tucked: true });
  }

  function untuck() {
    const p = home();
    body.current = { ...p, vx: 0, vy: 0 };
    setPos(p);
    setTucked(false);
    savePip({ ...p, tucked: false });
    setHop((n) => n + 1);
  }

  // "Pip" in the phone's More menu brings Pip back out.
  useEffect(() => {
    const wake = () => { if (tucked) untuck(); else setOpen(true); };
    window.addEventListener("axiom:pip-wake", wake);
    return () => window.removeEventListener("axiom:pip-wake", wake);
  });

  const note = pipNote(items, today, timer, now);
  const { holiday } = useHoliday();
  const isRunning = focus.running(timer);
  const aside = note.aside ?? (isRunning ? undefined : holiday?.pip);
  const left = focus.remaining(timer, now);
  const paused = !isRunning && timer.left !== timer.length;
  const mood: Mood = held ? "surprised" : open ? note.mood : act === "hop" || act === "wave" || timer.phase !== "focus" ? "happy" : "calm";

  if (!wanted) return null;
  if (tucked) {
    // Tucked away: Pip waits in a little pocket on the edge (laptops), or in More (phones).
    return (
      <button className="pip-peek" onClick={untuck} aria-label="Bring Pip back" title="Bring Pip back">
        <span className="pip-pocket-art"><Axi mood="curious" size={56} /></span>
      </button>
    );
  }

  // The panel opens above Pip, or below it near the top of the window.
  const at = open ? body.current : pos; // where Pip really is, even right after a throw
  const above = at.y > (window.innerHeight - SIZE) / 2;
  const available = (above ? at.y : window.innerHeight - at.y - SIZE) - 16;
  const panelLeft = Math.max(8, Math.min(at.x + SIZE / 2 - 136, window.innerWidth - 284));

  return (
    <>
      <div ref={el} className={cx("pip", held && "is-held", squish && `squish-${squish}`, open && "is-open", act && `is-${act}`, faceLeft && "face-left")}
        style={{ transform: `translate3d(${body.current.x}px, ${body.current.y}px, 0)` }}>
        <button className="pip-hit" onPointerDown={onPointerDown} onPointerMove={onPointerMove}
          onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onClick={onClick} onDoubleClick={boing} onKeyDown={onKeyDown}
          aria-expanded={open} aria-label="Pip. Tap for what's next. Drag to move, or use the arrow keys.">
          <span className="pip-art" key={hop}><span className="pip-face"><Axi mood={mood} size={SIZE} /></span></span>
        </button>
        {isRunning && !open && (
          <span className={cx("pip-badge mono", timer.phase !== "focus" && "is-break")} aria-hidden="true">{focus.clock(left)}</span>
        )}
      </div>

      {open && (
        <div ref={panel} className={cx("pip-panel", above ? "is-above" : "is-below")} role="dialog" aria-label="Pip"
          style={{ left: panelLeft, maxHeight: available, ...(above ? { bottom: window.innerHeight - at.y + 6 } : { top: at.y + SIZE + 6 }) }}>
          <div className="pip-caption">
            <b>{note.label}</b>
            <button onClick={tuck}>Tuck away</button>
          </div>
          <p className="pip-say" tabIndex={0} role="region" aria-label="Pip’s message">{note.text}</p>
          {aside && <p className="pip-aside">{aside}</p>}
          {note.itemId && (
            <button className="pip-link" onClick={() => { onOpen(note.itemId!); setOpen(false); }}>
              Open it<Icon name="chevron" size={14} className="turn-right" />
            </button>
          )}
          <div className="pip-row">
            {isRunning ? (
              <button className="pip-btn is-main" onClick={onPause}><Icon name="pause" size={16} />Pause · <span className="mono">{focus.clock(left)}</span></button>
            ) : (
              <button className="pip-btn is-main" onClick={onStartFocus}>
                <Icon name="play" size={16} />{paused ? "Resume" : `Focus ${focus.spoken(focus.planOf(timer).focus)}`}
              </button>
            )}
            <button className="pip-btn" onClick={() => { setOpen(false); onFocusPage(); }}>Timer</button>
          </div>
        </div>
      )}
    </>
  );
}
