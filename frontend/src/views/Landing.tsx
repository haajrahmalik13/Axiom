import { useEffect, useRef, useState, type MouseEvent } from "react";
import { LOGIN_URL } from "../api";
import { Icon, Logo } from "../components/Icon";
import { Board, HallPass, Lockers } from "../components/LandingBoard";
import { PairDevice } from "../components/PairDevice";
import { Doorway, FOCUS, reducedMotion } from "../components/Intro";
import { Building, Foreground, Hallway, Sky } from "../components/SchoolScene";
import "../styles/landing.css";
import "../styles/landing-board.css";

/* The sign-in page: the front of the school at dusk, drawn in code.
   - Scrolling walks you up to the doors; they open and you step inside,
     where everything the app does is pinned to a board you can play with,
     and your locker (with the sign-in inside) waits at the end.
   - The words sit on a paper hall pass, not a template hero.
   - Things to play with: click a window to switch its light, click the sky
     for a shooting star, point at the doors and they open a crack.
   - On a mouse or trackpad, the cursor is a little firefly.
   Reduced motion turns every bit of movement off: the page just scrolls. */

const motionOK = () => !reducedMotion();
const finePointer = () => typeof window.matchMedia === "function" && window.matchMedia("(pointer: fine)").matches;
const clamp = (n: number) => Math.min(1, Math.max(0, n));

/** Scroll walks you to the doors: --p is how far (0–1), --door how open. */
function useWalk() {
  const ref = useRef<HTMLDivElement>(null);
  const [moving] = useState(motionOK);
  useEffect(() => {
    const el = ref.current;
    if (!el || !moving) return;
    let frame = 0;
    const update = () => {
      const box = el.getBoundingClientRect();
      const p = clamp(-box.top / Math.max(1, box.height - window.innerHeight));
      el.style.setProperty("--p", p.toFixed(4));
      el.style.setProperty("--door", clamp((p - 0.3) / 0.35).toFixed(4));
      el.style.setProperty("--inside", clamp((p - 0.68) / 0.2).toFixed(4));
    };
    const onScroll = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); };
  }, [moving]);
  return { ref, moving };
}

/** Slow parallax that follows the pointer, on a mouse or trackpad only. */
function useParallax() {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !motionOK() || !finePointer()) return;
    let frame = 0;
    const onMove = (event: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        el.style.setProperty("--px", (event.clientX / window.innerWidth - 0.5).toFixed(3));
        el.style.setProperty("--py", (event.clientY / window.innerHeight - 0.5).toFixed(3));
      });
    };
    window.addEventListener("pointermove", onMove);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("pointermove", onMove); };
  }, []);
  return ref;
}

/** The cursor: a firefly that drifts after the pointer, leaving a few sparks.
    It grows into a soft ring over anything you can click. */
function Firefly() {
  const fly = useRef<HTMLDivElement>(null);
  const [on] = useState(() => motionOK() && finePointer());
  useEffect(() => {
    if (!on) return;
    const el = fly.current!;
    document.documentElement.classList.add("has-firefly");
    let x = -100, y = -100, tx = -100, ty = -100, frame = 0, lastSpark = 0, sparks = 0;
    const loop = () => {
      x += (tx - x) * 0.22; y += (ty - y) * 0.22;
      el.style.translate = `${x}px ${y}px`;
      frame = requestAnimationFrame(loop);
    };
    const onMove = (event: PointerEvent) => {
      const moved = Math.hypot(event.clientX - tx, event.clientY - ty);
      tx = event.clientX; ty = event.clientY;
      el.classList.toggle("is-hover", !!(event.target as Element).closest?.("a, button, .sc-pane, label, summary, [role=button]"));
      el.classList.remove("is-hidden");
      const now = performance.now();
      if (moved > 6 && now - lastSpark > 45 && sparks < 18) {
        lastSpark = now; sparks++;
        const s = document.createElement("span");
        s.className = "firefly-spark";
        s.style.left = `${tx + (Math.random() - 0.5) * 10}px`;
        s.style.top = `${ty + (Math.random() - 0.5) * 10}px`;
        s.addEventListener("animationend", () => { s.remove(); sparks--; });
        document.body.appendChild(s);
      }
    };
    const onLeave = () => el.classList.add("is-hidden");
    const onDown = () => el.classList.add("is-press");
    const onUp = () => el.classList.remove("is-press");
    window.addEventListener("pointermove", onMove);
    document.addEventListener("pointerleave", onLeave);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      document.documentElement.classList.remove("has-firefly");
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      document.querySelectorAll(".firefly-spark").forEach(s => s.remove());
    };
  }, [on]);
  return on ? <div className="firefly is-hidden" ref={fly} aria-hidden="true"><span /></div> : null;
}

export function Landing({ native = false }: { native?: boolean }) {
  const walk = useWalk();
  const hero = useParallax();
  const [wishes, setWishes] = useState<{ id: number; x: number; y: number }[]>([]);
  const [played, setPlayed] = useState(false);

  // Click a window to switch its light; click the sky for a shooting star.
  const play = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target as Element;
    if (target.closest("a, button")) return;
    const pane = target.closest(".sc-pane");
    setPlayed(true);
    if (pane) { pane.classList.toggle("is-flipped"); return; }
    if (!motionOK()) return;
    const box = event.currentTarget.getBoundingClientRect();
    const id = Date.now() + Math.random();
    setWishes(w => [...w.slice(-4), { id, x: event.clientX - box.left, y: event.clientY - box.top }]);
    window.setTimeout(() => setWishes(w => w.filter(s => s.id !== id)), 1400);
  };

  return <div className="lp">
    <Firefly />
    <div className={`lp-walk${walk.moving ? " is-moving" : ""}`} ref={walk.ref}>
      <section className="lp-hero" ref={hero} style={FOCUS}>
        <div className="lp-scene" onClick={play} aria-hidden="true">
          <div className="lp-stage">
            <div className="lp-layer is-sky"><Sky /><span className="lp-shooting" /></div>
            <div className="lp-layer is-clouds"><span /><span /><span /></div>
            <div className="lp-layer is-building">
              <Building />
              <Doorway>
                {!native && <a className="lp-door-link" href={LOGIN_URL} tabIndex={-1}>
                  <span className="lp-door-tag">Sign in to step inside</span>
                </a>}
              </Doorway>
            </div>
            <div className="lp-layer is-front"><Foreground /></div>
          </div>
          <div className="lp-vignette" />
          <Hallway className="lp-hall" />
          {wishes.map(w => <span key={w.id} className="lp-wish" style={{ left: w.x, top: w.y }} />)}
        </div>

        <header className="lp-header">
          <div className="lp-brand"><Logo size={32}/>PETHS BULLETIN</div>
          <a href="/privacy"><Icon name="shield" size={17}/>Privacy</a>
        </header>

        <div className="lp-copy">
          {native ? <div className="lp-pair"><PairDevice/></div> : <>
            <HallPass googleMark={<GoogleMark />} />
          </>}
        </div>

        <p className={`lp-tip${played ? " is-done" : ""}`} aria-hidden="true">
          <Icon name="sparkle" size={14}/>Psst… click a window, or the sky
        </p>
        <div className="lp-bottom">
          {!native && <small className="lp-fine">Read-only access to Classroom and Calendar. Email stays off unless you turn it on. <a href="/privacy">See what PETHS Bulletin saves</a></small>}
          <p className="lp-unofficial">A student project. Not made or approved by Pierre Elliott Trudeau HS or YRDSB.</p>
          {walk.moving && <p className="lp-scroll" aria-hidden="true"><span />Scroll to walk in</p>}
        </div>
      </section>
    </div>

    <Board />

    {!native && <Lockers googleMark={<GoogleMark />} />}

    <footer className="lp-footer">
      <span><Logo size={20}/>PETHS BULLETIN</span>
      <a href="/privacy">Privacy</a>
      <span>A student project. Not made or approved by Pierre Elliott Trudeau HS or YRDSB.</span>
    </footer>
  </div>;
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
