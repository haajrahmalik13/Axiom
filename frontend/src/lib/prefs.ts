import { useEffect, useState } from "react";

/**
 * Display settings a student picks for this device: how much moves on screen,
 * whether Pip is around, when the welcome at the doors plays, and how much of
 * the XP card shows on Today. Kept in this browser only.
 */
export type Motion = "full" | "calm";
export type IntroWhen = "daily" | "visit" | "off";
export interface Prefs {
  motion: Motion;
  pip: boolean;
  intro: IntroWhen;
  compactGame: boolean;
  /** Decorations on holidays and celebrations. */
  holidays: boolean;
}

export const DEFAULT_PREFS: Prefs = { motion: "full", pip: true, intro: "daily", compactGame: false, holidays: true };
const KEY = "axiom:display";
const EVENT = "axiom:display";

/** Anything unreadable or out of range falls back to the default. */
export function parsePrefs(raw: string | null): Prefs {
  let saved: Partial<Record<keyof Prefs, unknown>> = {};
  try { saved = JSON.parse(raw ?? "{}") ?? {}; } catch { /* keep defaults */ }
  return {
    motion: saved.motion === "calm" ? "calm" : "full",
    pip: saved.pip !== false,
    intro: saved.intro === "visit" || saved.intro === "off" ? saved.intro : "daily",
    compactGame: saved.compactGame === true,
    holidays: saved.holidays !== false,
  };
}

export function readPrefs(): Prefs {
  try { return parsePrefs(localStorage.getItem(KEY)); } catch { return DEFAULT_PREFS; }
}

export function savePrefs(patch: Partial<Prefs>): Prefs {
  const next = { ...readPrefs(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode: lasts this visit */ }
  applyMotion(next);
  window.dispatchEvent(new CustomEvent(EVENT, { detail: next }));
  return next;
}

/** The device asks for less motion, or the student chose Calm. */
export function prefersCalm(prefs: Prefs = readPrefs()): boolean {
  const reduced = typeof window !== "undefined" && typeof window.matchMedia === "function"
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return reduced || prefs.motion === "calm";
}

/** CSS reads `data-motion="calm"` on <html> to settle every animation. */
export function applyMotion(prefs: Prefs = readPrefs()) {
  if (typeof document === "undefined") return;
  if (prefs.motion === "calm") document.documentElement.dataset.motion = "calm";
  else delete document.documentElement.dataset.motion;
}

/** Live settings: every component using this updates when one changes. */
export function usePrefs(): Prefs {
  const [prefs, setPrefs] = useState(readPrefs);
  useEffect(() => {
    const onChange = (event: Event) => setPrefs((event as CustomEvent<Prefs>).detail);
    const onStorage = (event: StorageEvent) => { if (event.key === KEY) setPrefs(readPrefs()); };
    window.addEventListener(EVENT, onChange);
    window.addEventListener("storage", onStorage);
    return () => { window.removeEventListener(EVENT, onChange); window.removeEventListener("storage", onStorage); };
  }, []);
  return prefs;
}
