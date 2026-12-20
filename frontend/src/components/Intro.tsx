import { useEffect, useState, type CSSProperties } from "react";

/* The opening: the real front of the school. The camera moves toward the
   main entrance, the four doors swing open onto the front hallway, and the
   view goes through them into the app. About 3.6 seconds, once per browser
   session. A tap, click or key skips it. With reduced motion, the photo
   shows for a moment and fades. */

const KEY = "intro-played";
const LENGTH_MS = 3600;
const CALM_MS = 1100;
const GIVE_UP_MS = 2500; // photos too slow to load: skip rather than wait

export const FRONT = "/school/front.jpg";
export const HALLWAY = "/school/hallway.jpg";
const PHOTO = { w: 2000, h: 1334 };

// Measured on the photo, in its pixels: two pairs of doors, four leaves.
const DOORWAY = { x: 998, y: 809, w: 244, h: 111 };
const LEAVES = [
  { x: 998, w: 58, hinge: "left" },
  { x: 1056, w: 56, hinge: "right" },
  { x: 1128, w: 56, hinge: "left" },
  { x: 1184, w: 58, hinge: "right" },
] as const;
const MULLION = { x: 1112, w: 16 };

const pct = (n: number, of: number) => `${(n / of) * 100}%`;

/** A box placed over the photo at these pixels. */
function place(x: number, y: number, w: number, h: number): CSSProperties {
  return { left: pct(x, PHOTO.w), top: pct(y, PHOTO.h), width: pct(w, PHOTO.w), height: pct(h, PHOTO.h) };
}

/** The same box, showing exactly that piece of the photo. */
export function cutout(x: number, y: number, w: number, h: number): CSSProperties {
  return {
    ...place(x, y, w, h),
    backgroundImage: `url(${FRONT})`,
    backgroundSize: `${(PHOTO.w / w) * 100}% ${(PHOTO.h / h) * 100}%`,
    backgroundPosition: `${(x / (PHOTO.w - w)) * 100}% ${(y / (PHOTO.h - h)) * 100}%`,
  };
}

export function shouldPlayIntro(storage: Pick<Storage, "getItem"> | null, search = ""): boolean {
  if (new URLSearchParams(search).has("intro")) return true;
  try {
    return storage?.getItem(KEY) !== "1";
  } catch {
    return false;
  }
}

function reducedMotion(): boolean {
  return typeof window.matchMedia === "function"
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function load(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve();
    img.onerror = reject;
    img.src = src;
  });
}

export function Intro() {
  const [open, setOpen] = useState(() => shouldPlayIntro(sessionStorage, window.location.search));
  const [ready, setReady] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const calm = reducedMotion();

  // Wait for the photos, so the doors never open on an empty screen.
  useEffect(() => {
    if (!open) return;
    try { sessionStorage.setItem(KEY, "1"); } catch { /* private mode: it just plays again */ }
    let live = true;
    const giveUp = window.setTimeout(() => live && setOpen(false), GIVE_UP_MS);
    Promise.all([load(FRONT), load(HALLWAY)])
      .then(() => { if (live) { window.clearTimeout(giveUp); setReady(true); } })
      .catch(() => live && setOpen(false));
    return () => { live = false; window.clearTimeout(giveUp); };
  }, [open]);

  useEffect(() => {
    if (!open || !ready) return;
    const skip = () => setLeaving(true);
    const end = window.setTimeout(() => setOpen(false), calm ? CALM_MS : LENGTH_MS);
    window.addEventListener("keydown", skip);
    return () => { window.clearTimeout(end); window.removeEventListener("keydown", skip); };
  }, [open, ready, calm]);

  useEffect(() => {
    if (!leaving) return;
    const t = window.setTimeout(() => setOpen(false), 250);
    return () => window.clearTimeout(t);
  }, [leaving]);

  if (!open) return null;
  return (
    <div className={`intro${ready ? " is-ready" : ""}${calm ? " is-calm" : ""}${leaving ? " is-leaving" : ""}`}
      onClick={() => setLeaving(true)} aria-hidden="true">
      <div className="intro-stage">
        <div className="intro-camera" style={{ backgroundImage: `url(${FRONT})` }}>
          <div className="intro-inside" style={place(DOORWAY.x, DOORWAY.y, DOORWAY.w, DOORWAY.h)}>
            <div className="intro-hall" style={{ backgroundImage: `url(${HALLWAY})` }} />
          </div>
          <div className="intro-doors" style={place(DOORWAY.x, DOORWAY.y, DOORWAY.w, DOORWAY.h)}>
            {LEAVES.map(leaf => (
              <div key={leaf.x} className={`intro-leaf is-${leaf.hinge}`}
                style={{
                  ...cutout(leaf.x, DOORWAY.y, leaf.w, DOORWAY.h),
                  left: pct(leaf.x - DOORWAY.x, DOORWAY.w), top: 0,
                  width: pct(leaf.w, DOORWAY.w), height: "100%",
                }} />
            ))}
            <div className="intro-mullion" style={{
              ...cutout(MULLION.x, DOORWAY.y, MULLION.w, DOORWAY.h),
              left: pct(MULLION.x - DOORWAY.x, DOORWAY.w), top: 0,
              width: pct(MULLION.w, DOORWAY.w), height: "100%",
            }} />
          </div>
        </div>
      </div>
      <div className="intro-shade" />
      <p className="intro-mark">YR BULLETIN</p>
      <p className="intro-skip">Tap or press any key to skip</p>
    </div>
  );
}

/** Real photos of the school, side by side and faint, behind the app. */
export function SchoolBackdrop() {
  return (
    <div className="school-backdrop" aria-hidden="true">
      <div className="sb-panel is-iris" style={{ backgroundImage: `url(${FRONT})`, backgroundPosition: "55% 62%" }} />
      {/* Cropped low, so the banner with the school crest stays out of view. */}
      <div className="sb-panel is-rose" style={{ backgroundImage: `url(${HALLWAY})`, backgroundSize: "auto 165%", backgroundPosition: "50% 100%" }} />
      <div className="sb-panel is-jade" style={{ backgroundImage: "url(/school/winter.jpg)", backgroundPosition: "40% 50%" }} />
    </div>
  );
}
