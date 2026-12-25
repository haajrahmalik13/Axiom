import { useHoliday } from "../lib/holidays";
import { isSchoolDay } from "../lib/schoolInfo";
import { HolidayAmbient } from "./HolidayFx";
import type { SkyLight } from "../lib/daylight";
import { CampusPainting } from "./DayScene";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { prefersCalm, readPrefs, type IntroWhen } from "../lib/prefs";
import { Building, DOOR_FOCUS, DOORWAY, Foreground, Hallway, LEAVES, MULLION, SCENE, Sky } from "./SchoolScene";

/* The welcome, right after signing in. It picks up where the sign-in page
   left off, in front of the school at dusk:
   1. approach: the camera walks up to the main entrance and stops;
   2. ready:    the doors wait, and the student opens them (button, Enter,
                Space, or a tap on the doors);
   3. opening:  the four doors swing open, warm light spills out, and the
                view goes down the front hallway and into the app.
   Once a day by default; students can pick every visit or never in Display
   settings, and replay it from there. "Skip" or Escape goes straight to the app.
   - Reduced motion: no camera moves; the doors fade open instead of swinging.
   - Low-power devices (school Chromebooks, older phones): a shorter trip in.
   Nothing flashes. */

const KEY = "intro-played";
const DAY_KEY = "axiom:intro-day";
const APPROACH_MS = 1700;
const OPEN_MS = { full: 2900, lite: 2100, calm: 900 } as const;

type Mode = "calm" | "lite" | "full";
type Phase = "approach" | "ready" | "opening";

/** Whether the welcome plays now. `seen` reads what this browser remembers. */
export function shouldPlayIntro(when: IntroWhen, seen: { today: string; lastDay: () => string | null; thisVisit: () => boolean },
  search = ""): boolean {
  if (new URLSearchParams(search).has("intro")) return true;
  if (when === "off") return false;
  try {
    return when === "visit" ? !seen.thisVisit() : seen.lastDay() !== seen.today;
  } catch {
    return false; // storage blocked: stay out of the way
  }
}

const localDay = () => new Date().toLocaleDateString("en-CA");

/** Four cores or less, or 4 GB of memory or less: keep the intro light. */
export function isLiteDevice(nav: { hardwareConcurrency?: number; deviceMemory?: number }): boolean {
  return (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4;
}

export function greeting(hour: number): string {
  if (hour < 5) return "Good evening";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

/** "Haajrah Malik" → "Haajrah"; nothing usable → null. */
export function firstName(name: string | null | undefined): string | null {
  const first = (name ?? "").trim().split(/\s+/)[0];
  return first && !first.includes("@") ? first : null;
}

export function reducedMotion(): boolean {
  return prefersCalm();
}

const pct = (n: number, of: number) => `${(n / of) * 100}%`;

/** Where the camera aims, for every layer of the scene. */
export const FOCUS = { "--focus-x": `${DOOR_FOCUS.x * 100}%`, "--focus-y": `${DOOR_FOCUS.y * 100}%` } as CSSProperties;

/** The entrance with its four doors as real 3D leaves over the drawing. */
export function Doorway({ children }: { children?: ReactNode }) {
  return (
    <div className="intro-doorway" style={{
      left: pct(DOORWAY.x, SCENE.w), top: pct(DOORWAY.y, SCENE.h),
      width: pct(DOORWAY.w, SCENE.w), height: pct(DOORWAY.h, SCENE.h),
    }}>
      <Hallway className="intro-hall" />
      <div className="intro-light" />
      {LEAVES.map(leaf => (
        <div key={leaf.x} className={`intro-leaf is-${leaf.hinge}`} style={{
          left: pct(leaf.x - DOORWAY.x, DOORWAY.w), width: pct(leaf.w, DOORWAY.w),
        }}>
          <span className="leaf-window" />
          <span className="leaf-bar" />
        </div>
      ))}
      <div className="intro-mullion" style={{
        left: pct(MULLION.x - DOORWAY.x, DOORWAY.w), width: pct(MULLION.w, DOORWAY.w),
      }} />
      {children}
    </div>
  );
}

export function Intro({ name }: { name?: string | null }) {
  const { holiday } = useHoliday();
  const [shown, setShown] = useState(() => shouldPlayIntro(readPrefs().intro, {
    today: localDay(),
    lastDay: () => localStorage.getItem(DAY_KEY),
    thisVisit: () => sessionStorage.getItem(KEY) === "1",
  }, window.location.search));
  const [mode] = useState<Mode>(() =>
    reducedMotion() ? "calm" : isLiteDevice(navigator as Navigator & { deviceMemory?: number }) ? "lite" : "full");
  const [phase, setPhase] = useState<Phase>(mode === "calm" ? "ready" : "approach");
  const [leaving, setLeaving] = useState(false);
  const [hello] = useState(() => greeting(new Date().getHours()));
  const openButton = useRef<HTMLButtonElement>(null);
  const who = firstName(name);

  const open = useCallback(() => setPhase(p => (p === "opening" ? p : "opening")), []);
  const skip = useCallback(() => setLeaving(true), []);

  // Remember it played, so it greets once a day (or once a visit).
  useEffect(() => {
    if (!shown) return;
    try {
      sessionStorage.setItem(KEY, "1");
      localStorage.setItem(DAY_KEY, localDay());
    } catch { /* private mode: it just plays again */ }
  }, [shown]);

  // Walk up to the doors, then wait.
  useEffect(() => {
    if (!shown || phase !== "approach") return;
    const t = window.setTimeout(() => setPhase("ready"), APPROACH_MS);
    return () => window.clearTimeout(t);
  }, [shown, phase]);

  useEffect(() => {
    if (phase === "ready") openButton.current?.focus({ preventScroll: true });
  }, [phase]);

  // Through the doors and into the app.
  useEffect(() => {
    if (phase !== "opening") return;
    const t = window.setTimeout(() => setShown(false), OPEN_MS[mode]);
    return () => window.clearTimeout(t);
  }, [phase, mode]);

  useEffect(() => {
    if (!leaving) return;
    const t = window.setTimeout(() => setShown(false), 300);
    return () => window.clearTimeout(t);
  }, [leaving]);

  useEffect(() => {
    if (!shown) return;
    const onKey = (event: KeyboardEvent) => {
      // The app's own shortcuts wait until the welcome is over. Tab still works.
      if (event.key !== "Tab") event.stopPropagation();
      if (event.key === "Escape") { event.preventDefault(); skip(); return; }
      if (event.key === "Enter" || event.key === " ") {
        // During the walk up, a key press goes straight to the doors.
        event.preventDefault();
        setPhase(p => (p === "approach" ? "ready" : p === "ready" ? "opening" : p));
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [shown, skip]);

  if (!shown) return null;
  return (
    <div className={`intro is-${mode} is-${phase}${leaving ? " is-leaving" : ""}`} style={FOCUS}
      role="dialog" aria-modal="true" aria-label="Welcome to PETHS Bulletin">
      <div className="intro-stage" aria-hidden="true">
        <div className="intro-layer is-sky"><Sky /></div>
        <div className="intro-layer is-building">
          <Building />
          <Doorway>
            {/* The doors themselves can be tapped once the camera is there. */}
            {phase === "ready" && <button className="intro-door-hit" tabIndex={-1} onClick={open} aria-hidden="true" />}
          </Doorway>
        </div>
        <div className="intro-layer is-front"><Foreground /></div>
      </div>
      {holiday && !holiday.quiet && <HolidayAmbient holiday={holiday} />}
      <Hallway className="intro-inside" />
      <div className="intro-shade" aria-hidden="true" />
      <div className="intro-title">
        <p className="intro-mark">PETHS BULLETIN</p>
        <h1 className="intro-hello">{hello}{who ? `, ${who}` : ""}</h1>
        <p className="intro-sub">{holiday ? holiday.hello : isSchoolDay(localDay()) ? "Your school day is ready inside." : "No classes today. Your planner is inside."}</p>
      </div>
      <div className="intro-cta">
        <button ref={openButton} className="intro-open" onClick={open} disabled={phase !== "ready"}>
          <span className="intro-open-icon" aria-hidden="true" />
          Open the doors
        </button>
      </div>
      <button className="intro-skip" onClick={skip}>Skip</button>
    </div>
  );
}

/** The school at dusk, faint, part of the app's background. */
export function SchoolBackdrop({ light }: { light: SkyLight }) {
  return (
    <div className="school-backdrop" aria-hidden="true" style={FOCUS}>
      <div className="sb-scene">
        <CampusPainting light={light} />
      </div>
    </div>
  );
}
