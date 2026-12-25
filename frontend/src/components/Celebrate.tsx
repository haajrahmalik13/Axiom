/**
 * The little party when you finish something: a "+25 XP" pill with a burst of
 * confetti, and a bigger banner when you level up. Short, never flashing, and
 * with reduced motion it is just the pill.
 */
import { useEffect, useState } from "react";
import { currentHoliday } from "../lib/holidays";
import "../styles/game.css";

export interface Cheer { xp: number; label: string; level?: { level: number; title: string } }

const EVENT = "pb:celebrate";

export function celebrate(cheer: Cheer) {
  window.dispatchEvent(new CustomEvent<Cheer>(EVENT, { detail: cheer }));
}

const COLORS = ["#ff4f86", "#ffc23d", "#3ee6a4", "#5ac8ff", "#a77bff", "#ff8a3d"];

function burst(seed: number) {
  const holiday = currentHoliday();
  const colors = holiday && !holiday.quiet ? holiday.colors : COLORS;
  return Array.from({ length: 22 }, (_, i) => {
    const angle = (i / 22) * Math.PI * 2 + ((seed * 7 + i * 13) % 10) / 20;
    const reach = 70 + ((seed + i * 37) % 60);
    return {
      dx: Math.round(Math.cos(angle) * reach),
      dy: Math.round(Math.sin(angle) * reach * 0.8 - 30),
      spin: ((i * 97) % 540) - 270,
      color: colors[i % colors.length],
      round: i % 3 === 0,
    };
  });
}

export function Celebrate() {
  const [shown, setShown] = useState<(Cheer & { id: number }) | null>(null);
  useEffect(() => {
    let timer = 0;
    const on = (event: Event) => {
      const cheer = (event as CustomEvent<Cheer>).detail;
      window.clearTimeout(timer);
      setShown({ ...cheer, id: Date.now() });
      timer = window.setTimeout(() => setShown(null), cheer.level ? 3200 : 1700);
    };
    window.addEventListener(EVENT, on);
    return () => { window.removeEventListener(EVENT, on); window.clearTimeout(timer); };
  }, []);
  if (!shown) return null;
  return (
    <div className="cheer" key={shown.id} role="status" aria-live="polite">
      <div className="cheer-burst" aria-hidden="true">
        {burst(shown.id % 97).map((p, i) => (
          <i key={i} className={p.round ? "is-round" : undefined} style={{
            "--dx": `${p.dx}px`, "--dy": `${p.dy}px`, "--spin": `${p.spin}deg`, background: p.color,
          } as React.CSSProperties} />
        ))}
      </div>
      <div className="cheer-pill"><b>+{shown.xp} XP</b><span>{shown.label}</span></div>
      {shown.level && (
        <div className="cheer-level">
          <small>Level up</small>
          <b>{shown.level.level}</b>
          <span>{shown.level.title}</span>
        </div>
      )}
    </div>
  );
}
