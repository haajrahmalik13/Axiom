import { useEffect, useState, type CSSProperties } from "react";
import { Building, DOOR_FOCUS, DOORWAY, Foreground, Hallway, LEAVES, MULLION, SCENE, Sky } from "./SchoolScene";

/* The opening: the school at dusk. The camera moves to the main entrance,
   the four doors swing open with warm light spilling out, and the view goes
   into the front hallway and on into the app. About 3.8 seconds, once per
   browser session. A tap, click or key skips it.
   - Reduced motion: the drawing, still, then a fade.
   - Low-power devices (school Chromebooks, older phones): a shorter version
     that stops at the open doors.
   Nothing flashes, and screen readers skip it (it's decoration). */

const KEY = "intro-played";
const LENGTH_MS = 3800;
const LITE_MS = 3000;
const CALM_MS = 1100;

export function shouldPlayIntro(storage: Pick<Storage, "getItem"> | null, search = ""): boolean {
  if (new URLSearchParams(search).has("intro")) return true;
  try {
    return storage?.getItem(KEY) !== "1";
  } catch {
    return false;
  }
}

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

function reducedMotion(): boolean {
  return typeof window.matchMedia === "function"
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const pct = (n: number, of: number) => `${(n / of) * 100}%`;

/** Where the camera aims, for every layer of the scene. */
const FOCUS = { "--focus-x": `${DOOR_FOCUS.x * 100}%`, "--focus-y": `${DOOR_FOCUS.y * 100}%` } as CSSProperties;

export function Intro() {
  const [open, setOpen] = useState(() => shouldPlayIntro(sessionStorage, window.location.search));
  const [leaving, setLeaving] = useState(false);
  const [mode] = useState<"calm" | "lite" | "full">(() =>
    reducedMotion() ? "calm" : isLiteDevice(navigator as Navigator & { deviceMemory?: number }) ? "lite" : "full");
  const [hello] = useState(() => greeting(new Date().getHours()));

  useEffect(() => {
    if (!open) return;
    try { sessionStorage.setItem(KEY, "1"); } catch { /* private mode: it just plays again */ }
    const skip = () => setLeaving(true);
    const end = window.setTimeout(() => setOpen(false),
      mode === "calm" ? CALM_MS : mode === "lite" ? LITE_MS : LENGTH_MS);
    window.addEventListener("keydown", skip);
    return () => { window.clearTimeout(end); window.removeEventListener("keydown", skip); };
  }, [open, mode]);

  useEffect(() => {
    if (!leaving) return;
    const t = window.setTimeout(() => setOpen(false), 250);
    return () => window.clearTimeout(t);
  }, [leaving]);

  if (!open) return null;
  return (
    <div className={`intro is-${mode}${leaving ? " is-leaving" : ""}`} style={FOCUS}
      onClick={() => setLeaving(true)} aria-hidden="true">
      <div className="intro-stage">
        <div className="intro-layer is-sky"><Sky /></div>
        <div className="intro-layer is-building">
          <Building />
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
          </div>
        </div>
        <div className="intro-layer is-front"><Foreground /></div>
      </div>
      <Hallway className="intro-inside" />
      <div className="intro-shade" />
      <div className="intro-title">
        <p className="intro-mark">YR BULLETIN</p>
        <p className="intro-hello">{hello}</p>
      </div>
      <p className="intro-skip">Tap or press any key to skip</p>
    </div>
  );
}

/** The school at dusk, faint, part of the app's background. */
export function SchoolBackdrop() {
  return (
    <div className="school-backdrop" aria-hidden="true" style={FOCUS}>
      <div className="sb-scene">
        <Building ground={false} />
        <Foreground />
      </div>
    </div>
  );
}
