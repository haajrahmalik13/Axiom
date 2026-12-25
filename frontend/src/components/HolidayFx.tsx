/**
 * What moves on a holiday: snow, petals, bats, lanterns, fireworks. One small
 * canvas engine, used gently behind Today's banner and once, bigger, when you
 * tap the greeting. Fireworks fade in and out and never go off more than
 * three times a second. With calm motion there is one still picture.
 */
import { useEffect, useRef, useState } from "react";
import type { Fx, Holiday } from "../lib/holidays";
import { prefersCalm, usePrefs } from "../lib/prefs";
import { PATHS } from "./festiveShapes";
import "../styles/holiday.css";

const EVENT = "pb:holiday";
/** The tap on the greeting. */
export const party = (holiday: Holiday) => window.dispatchEvent(new CustomEvent<Holiday>(EVENT, { detail: holiday }));

const SHAPES: Partial<Record<Fx, keyof typeof PATHS>> = {
  petals: "petal", leaves: "leaf", maple: "maple", hearts: "heart", shamrocks: "shamrock", bats: "bat", stars: "star",
};
interface Bit { x: number; y: number; vx: number; vy: number; r: number; turn: number; spin: number; color: string; phase: number; life: number; max: number; trail?: boolean }

const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const between = (a: number, b: number) => a + Math.random() * (b - a);

class Show {
  bits: Bit[] = [];
  next = 0;
  shells = 0;
  time = 0;
  paths: Path2D | null;
  constructor(readonly fx: Fx, readonly colors: readonly string[], public w: number, public h: number, readonly big: boolean) {
    const shape = SHAPES[fx];
    this.paths = shape ? new Path2D(PATHS[shape]) : null;
    const wide = Math.min(1.6, w / 900);
    const count = { snow: 70, stars: 26, glow: 26, bats: 7, lanterns: 9, fireworks: 0, confetti: 26, powder: 16, petals: 22, leaves: 18, maple: 18, hearts: 16, shamrocks: 18 }[fx];
    const total = Math.round(count * Math.max(0.5, wide) * (big ? 2.4 : 1));
    for (let i = 0; i < total; i++) this.bits.push(this.bit(!big || fx === "stars" || fx === "glow"));
  }

  /** A new piece: anywhere to begin with, then from the edge it comes in at. */
  bit(anywhere: boolean): Bit {
    const { fx, w, h, big } = this;
    const up = fx === "lanterns" || fx === "glow", still = fx === "stars", across = fx === "bats";
    const size = big ? 1.35 : 1;
    const speed = { snow: 34, confetti: 60, petals: 36, leaves: 42, maple: 42, hearts: 34, shamrocks: 40, lanterns: -20, glow: -12, bats: 0, stars: 0, powder: -10, fireworks: 0 }[fx] * (big ? 3.4 : 1);
    return {
      x: across && !anywhere ? -30 - Math.random() * w * 0.6 : Math.random() * w,
      y: still || across || anywhere || fx === "powder" ? Math.random() * h * (still || across ? 0.62 : 1) : up ? h + 20 + Math.random() * h * 0.6 : -20 - Math.random() * h * (big ? 0.9 : 0.1),
      vx: across ? between(50, 110) * (big ? 2.4 : 1) : between(-8, 8), vy: speed * between(0.6, 1.4),
      r: size * (fx === "snow" ? between(1, 3) : fx === "glow" ? between(1.5, 3.5) : fx === "stars" ? between(3, 8) : fx === "lanterns" ? between(9, 17) : fx === "powder" ? between(24, 60) : fx === "bats" ? between(16, 28) : between(6, 11)),
      turn: Math.random() * 6.28, spin: between(-1.4, 1.4), color: fx === "snow" ? "#ffffff" : fx === "bats" ? "#120c22" : pick(this.colors),
      phase: Math.random() * 6.28, life: 0, max: 0,
    };
  }

  shell(x = between(0.12, 0.92) * this.w, y = between(0.1, 0.46) * this.h) {
    const color = pick(this.colors), other = pick(this.colors), n = this.big ? 88 : 44;
    const reach = (this.big ? 0.5 : 0.55) * Math.min(this.h, this.w) * between(0.7, 1.1);
    for (let i = 0; i < n; i++) {
      const angle = (i / n) * Math.PI * 2, ring = [1, 0.9, 0.55, 0.75][i % 4] * between(0.94, 1.06);
      this.bits.push({ x, y, vx: Math.cos(angle) * reach * ring, vy: Math.sin(angle) * reach * ring, r: this.big ? 2.8 : 1.8, turn: 0, spin: 0, color: i % 4 < 2 ? color : other, phase: Math.random() * 6.28, life: 0, max: between(1.3, 1.9), trail: true });
    }
  }

  step(dt: number) {
    this.time += dt;
    const { fx, w, h, big } = this;
    if (fx === "fireworks") {
      this.next -= dt;
      if (this.next <= 0 && (!big || this.shells < 9)) { this.shell(); this.shells++; this.next = big ? 0.38 : between(0.7, 1.5); }
    }
    this.bits = this.bits.filter((b) => {
      b.life += dt;
      b.turn += b.spin * dt;
      if (b.trail) {
        const drag = Math.pow(0.16, dt);
        b.vx *= drag; b.vy = b.vy * drag + 26 * dt;
        b.x += b.vx * dt; b.y += b.vy * dt;
        return b.life < b.max;
      }
      b.x += (b.vx + Math.sin(this.time * 1.1 + b.phase) * (fx === "stars" ? 0 : 12)) * dt;
      b.y += b.vy * dt + (fx === "bats" ? Math.sin(this.time * 3 + b.phase) * 0.6 : 0);
      if (b.y > h + 40 || b.y < -60 || b.x > w + 40) {
        if (big) return false;
        Object.assign(b, this.bit(false));
        if (b.y < 0 && b.vy < 0) b.y = h + 20;
      }
      return true;
    });
  }

  draw(g: CanvasRenderingContext2D, fade = 1) {
    const { fx } = this;
    g.clearRect(0, 0, this.w, this.h);
    for (const b of this.bits) {
      let alpha = fade;
      if (b.trail) alpha *= Math.max(0, 1 - (b.life / b.max) ** 2) * Math.min(1, b.life * 8);
      else if (fx === "stars" || fx === "glow") alpha *= 0.45 + 0.4 * Math.sin(this.time * 1.6 + b.phase);
      else if (fx === "powder") alpha *= 0.2;
      else if (fx === "snow") alpha *= 0.85;
      g.globalAlpha = Math.max(0, Math.min(1, alpha));
      g.fillStyle = b.color;
      if (b.trail) {
        g.strokeStyle = b.color; g.lineWidth = b.r; g.lineCap = "round";
        g.globalAlpha *= 0.55;
        g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(b.x - b.vx * 0.22, b.y - b.vy * 0.22 + 2); g.stroke();
        g.globalAlpha = Math.min(1, g.globalAlpha / 0.55);
        g.beginPath(); g.arc(b.x, b.y, b.r * 1.25, 0, 6.3); g.fill();
      } else if (fx === "snow" || fx === "powder" || fx === "glow") {
        if (fx !== "snow") {
          const glow = g.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r * (fx === "glow" ? 4 : 1));
          glow.addColorStop(0, b.color); glow.addColorStop(1, b.color + "00");
          g.fillStyle = glow;
        }
        g.beginPath(); g.arc(b.x, b.y, b.r * (fx === "glow" ? 4 : 1), 0, 6.3); g.fill();
      } else if (fx === "confetti") {
        g.save(); g.translate(b.x, b.y); g.rotate(b.turn); g.scale(1, Math.cos(this.time * 3 + b.phase));
        g.fillRect(-b.r / 2, -b.r / 3, b.r, b.r * 0.66); g.restore();
      } else if (fx === "lanterns") {
        const glow = g.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r * 2.6);
        glow.addColorStop(0, b.color + "88"); glow.addColorStop(1, b.color + "00");
        g.fillStyle = glow; g.fillRect(b.x - b.r * 3, b.y - b.r * 3, b.r * 6, b.r * 6);
        g.fillStyle = b.color;
        g.beginPath(); g.moveTo(b.x - b.r * 0.6, b.y - b.r * 0.8); g.quadraticCurveTo(b.x, b.y - b.r * 1.3, b.x + b.r * 0.6, b.y - b.r * 0.8);
        g.lineTo(b.x + b.r * 0.45, b.y + b.r * 0.8); g.lineTo(b.x - b.r * 0.45, b.y + b.r * 0.8); g.fill();
        g.fillStyle = "#fff6d0"; g.beginPath(); g.ellipse(b.x, b.y + b.r * 0.4, b.r * 0.2, b.r * 0.32, 0, 0, 6.3); g.fill();
      } else if (this.paths) {
        g.save(); g.translate(b.x, b.y);
        const flap = fx === "bats" ? 0.7 + 0.3 * Math.sin(this.time * 11 + b.phase) : 1;
        if (fx !== "bats" && fx !== "stars") g.rotate(fx === "hearts" ? Math.sin(this.time + b.phase) * 0.4 : b.turn);
        const k = (b.r * 2) / 32;
        g.scale(k, k * flap); g.translate(-16, -16); g.fill(this.paths); g.restore();
      }
    }
    g.globalAlpha = 1;
  }

  /** One frame for calm motion. */
  still(g: CanvasRenderingContext2D) {
    if (this.fx === "fireworks") for (const [x, y] of [[0.52, 0.24], [0.7, 0.36], [0.86, 0.2]]) this.shell(this.w * x, this.h * y);
    for (let i = 0; i < 14; i++) this.step(1 / 30);
    this.draw(g);
  }
}

/** Runs a show on a canvas. Stops when the page is hidden or the canvas scrolls away. */
function play(canvas: HTMLCanvasElement, holiday: Holiday, options: { big: boolean; calm: boolean; seconds?: number; done?: () => void }) {
  const g = canvas.getContext("2d");
  if (!g) return () => {};
  let show: Show | null = null, frame = 0, last = 0, visible = true;
  const fit = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h || (show && show.w === w && Math.abs(show.h - h) < 2)) return;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    show = new Show(holiday.fx, holiday.colors, w, h, options.big);
    if (options.calm) show.still(g);
  };
  const tick = (now: number) => {
    frame = 0;
    if (!visible || document.hidden || !show) return;
    show.step(Math.min(0.05, last ? (now - last) / 1000 : 0.016));
    last = now;
    const left = options.seconds ? options.seconds - show.time : 1;
    if (left <= 0) { options.done?.(); return; }
    show.draw(g, Math.min(1, left));
    frame = requestAnimationFrame(tick);
  };
  const wake = () => { if (!options.calm && !frame) { last = 0; frame = requestAnimationFrame(tick); } };
  fit(); wake();
  const resize = new ResizeObserver(() => { fit(); wake(); });
  resize.observe(canvas);
  const seen = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake(); });
  seen.observe(canvas);
  document.addEventListener("visibilitychange", wake);
  return () => { cancelAnimationFrame(frame); resize.disconnect(); seen.disconnect(); document.removeEventListener("visibilitychange", wake); };
}

/** Gentle, behind Today's banner and at the school doors. */
export function HolidayAmbient({ holiday }: { holiday: Holiday }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const calm = prefersCalm(usePrefs());
  useEffect(() => play(ref.current!, holiday, { big: false, calm }), [holiday, calm]);
  return <canvas className="holiday-ambient" ref={ref} aria-hidden="true" />;
}

/** The full-window moment after tapping the greeting. */
export function HolidayParty() {
  const [now, setNow] = useState<{ holiday: Holiday; id: number } | null>(null);
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const go = (event: Event) => { if (!prefersCalm()) setNow({ holiday: (event as CustomEvent<Holiday>).detail, id: Date.now() }); };
    window.addEventListener(EVENT, go);
    return () => window.removeEventListener(EVENT, go);
  }, []);
  useEffect(() => now ? play(ref.current!, now.holiday, { big: true, calm: false, seconds: 5, done: () => setNow(null) }) : undefined, [now]);
  return now && <canvas key={now.id} className="holiday-party" ref={ref} aria-hidden="true" />;
}
