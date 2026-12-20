import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { LOGIN_URL } from "../api";
import { Axi } from "./Axi";
import { Icon } from "./Icon";
import { IceMelt } from "./IceMelt";
import { reducedMotion } from "./Intro";

/* The sign-in page's own objects, the kind you find on a real school board:
   a hall pass, a notebook page, a flyer with tear-off tabs, a polaroid, sticky
   notes, a flashcard and a row of lockers. Everything on the board can be
   picked up and moved. Nothing here is saved anywhere. */

const today = () => new Date().toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const clockNow = () => new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

/* ——— The hall pass, pinned over the school ——— */

export function HallPass({ googleMark }: { googleMark: ReactNode }) {
  const [name, setName] = useState("");
  const [time, setTime] = useState(clockNow);
  useEffect(() => {
    const id = window.setInterval(() => setTime(clockNow()), 15_000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div className="pass">
      <span className="pass-pin" aria-hidden="true" />
      <div className="pass-band">
        <span>HALL PASS</span>
        <span className="pass-no">Nº 0001</span>
      </div>
      <div className="pass-body">
        <h1>Walk in <span>ready.</span></h1>
        <p className="pass-lede">Your assignments, clubs, school news and calendar on one board, read from Classroom, Calendar and the announcements.</p>
        <dl className="pass-fields">
          <div className="is-name">
            <dt>Name</dt>
            <dd><input value={name} maxLength={22} onChange={(e) => setName(e.target.value)} placeholder="write your name" aria-label="Your name (just for fun, not saved)" /></dd>
          </div>
          <div><dt>Going to</dt><dd>{name.trim() ? `${name.trim().split(" ")[0]}'s day` : "Your day"}</dd></div>
          <div><dt>Time out</dt><dd>{time}</dd></div>
        </dl>
        <div className="pass-foot">
          <a className="google-btn" href={LOGIN_URL}>{googleMark}Sign in with Google</a>
          <span className="pass-stamp" aria-hidden="true">PETHS<br /><b>APPROVED</b><br />✦ ✦ ✦</span>
        </div>
      </div>
    </div>
  );
}

/* ——— The board ——— */

interface Spot { id: string; x: string; y: number; w: number; tilt: number; children: ReactNode; className?: string }

/** Pick things up off the board and put them somewhere else. Buttons inside still work. */
function useBoard() {
  const board = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = board.current;
    if (!el) return;
    let z = 10;
    const moved = new Map<HTMLElement, { x: number; y: number }>();
    const onDown = (e: PointerEvent) => {
      const item = (e.target as Element).closest<HTMLElement>(".bb-item");
      if (!item || e.button !== 0 || (e.target as Element).closest("button, a, input, label, textarea")) return;
      if (window.matchMedia("(max-width: 900px)").matches) return; // stacked on phones: just scroll
      e.preventDefault();
      item.setPointerCapture(e.pointerId);
      item.style.zIndex = String(++z);
      const start = moved.get(item) ?? { x: 0, y: 0 };
      const sx = e.clientX, sy = e.clientY;
      const box = el.getBoundingClientRect(), it = item.getBoundingClientRect();
      const lim = { l: box.left - it.left + start.x, r: box.right - it.right + start.x, t: box.top - it.top + start.y, b: box.bottom - it.bottom + start.y };
      let lastX = sx, swing = 0;
      item.classList.add("is-lifted");
      const onMove = (m: PointerEvent) => {
        const x = Math.min(lim.r, Math.max(lim.l, start.x + m.clientX - sx));
        const y = Math.min(lim.b, Math.max(lim.t, start.y + m.clientY - sy));
        swing = Math.max(-14, Math.min(14, swing * 0.7 + (m.clientX - lastX) * 0.6));
        lastX = m.clientX;
        item.style.translate = `${x}px ${y}px`;
        item.style.setProperty("--swing", `${swing.toFixed(1)}deg`);
        moved.set(item, { x, y });
      };
      const onUp = () => {
        item.classList.remove("is-lifted");
        item.style.setProperty("--swing", "0deg");
        item.removeEventListener("pointermove", onMove);
        item.removeEventListener("pointerup", onUp);
        item.removeEventListener("pointercancel", onUp);
      };
      item.addEventListener("pointermove", onMove);
      item.addEventListener("pointerup", onUp);
      item.addEventListener("pointercancel", onUp);
    };
    el.addEventListener("pointerdown", onDown);
    return () => el.removeEventListener("pointerdown", onDown);
  }, []);
  return board;
}

function Notebook() {
  const tasks = [["Hand in the chem lab report", "Science · due 11:59 PM"], ["Robotics meeting", "Room 204 · 3:15 PM"], ["Review poetry terms", "English · 15 min"]];
  const [done, setDone] = useState([false, false, false]);
  const all = done.every(Boolean);
  return (
    <div className="nb">
      <div className="nb-holes" aria-hidden="true"><i /><i /><i /></div>
      <p className="nb-date">{today()}</p>
      <h3>today ✎</h3>
      <ul>
        {tasks.map(([t, d], i) => (
          <li key={t}>
            <button aria-pressed={done[i]} onClick={() => setDone(done.map((v, j) => (j === i ? !v : v)))}>
              <span className="nb-box" aria-hidden="true">{done[i] && <Icon name="check" size={15} />}</span>
              <span><b>{t}</b><small>{d}</small></span>
            </button>
          </li>
        ))}
      </ul>
      <p className="nb-note" aria-live="polite">{all ? "all done!! ☺" : "tick them off →"}</p>
    </div>
  );
}

function Flyer() {
  const clubs = ["Robotics", "DECA", "Drama", "Coding", "Badminton", "Art club"];
  const [torn, setTorn] = useState<string[]>([]);
  return (
    <div className="fly">
      <p className="fly-kicker">every club. every team.</p>
      <h3>Never miss a<br />meeting again</h3>
      <p>Meetings, tryouts and spirit days, pulled out of the announcements and sorted by club.</p>
      <div className="fly-tabs">
        {clubs.map((c) => (
          <button key={c} className={torn.includes(c) ? "is-torn" : undefined} onClick={() => setTorn((t) => (t.includes(c) ? t : [...t, c]))}
            aria-label={`Tear off the ${c} tab`}>
            <span>{c}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Polaroid() {
  return (
    <figure className="pol">
      <svg viewBox="0 0 220 170" aria-label="A school floor plan with a dotted path to room 204">
        <rect width="220" height="170" fill="#232036" />
        <g fill="#2f2a47" stroke="#4a4370" strokeWidth="1.5">
          {[10, 60, 110, 160].map((x) => <rect key={`t${x}`} x={x} y="10" width="44" height="40" rx="3" />)}
          {[10, 60, 160].map((x) => <rect key={`b${x}`} x={x} y="118" width="44" height="42" rx="3" />)}
        </g>
        <rect x="110" y="118" width="44" height="42" rx="3" fill="#A99BFF" opacity="0.9" />
        <text x="132" y="144" textAnchor="middle" fontSize="13" fontWeight="800" fill="#1B1433">204</text>
        <path d="M20 86 H120 Q132 86 132 98 V116" fill="none" stroke="#FFC37A" strokeWidth="3" strokeDasharray="2 7" strokeLinecap="round" />
        <circle cx="20" cy="86" r="6" fill="#8BE3B5" />
        <circle cx="20" cy="86" r="11" fill="none" stroke="#8BE3B5" opacity="0.4" />
      </svg>
      <figcaption>rm 204 before the bell ✓</figcaption>
    </figure>
  );
}

function IceNote() {
  const [melt, setMelt] = useState(0.35);
  return (
    <div className="stk is-ice">
      <h3>study till it melts</h3>
      <div className="stk-ice"><IceMelt melt={melt} dripping={false} /></div>
      <label className="stk-slide">
        <input type="range" min={0} max={1} step={0.01} value={melt} onChange={(e) => setMelt(Number(e.target.value))} aria-label="Melt the ice" />
        <span>{melt >= 0.99 ? "done! break time" : `${Math.round(25 * (1 - melt))} min left`}</span>
      </label>
    </div>
  );
}

function VoiceNote() {
  const [liked, setLiked] = useState(false);
  return (
    <div className="stk is-voice">
      <p className="stk-label">student voice</p>
      <p className="stk-quote">can we get a 2nd microwave in the caf? the lunch line is crazy</p>
      <div className="stk-row">
        <span>anonymous · gr 10</span>
        <button aria-pressed={liked} onClick={() => setLiked(!liked)} aria-label={liked ? "Unlike" : "Like"}>
          {liked ? "♥" : "♡"} {41 + (liked ? 1 : 0)}
        </button>
      </div>
      <p className="stk-fine">Every post is checked for kindness first. No names, no gossip.</p>
    </div>
  );
}

function Flashcard() {
  const [flipped, setFlipped] = useState(false);
  return (
    <div className="fc-wrap">
      <button className={`fc${flipped ? " is-flipped" : ""}`} onClick={() => setFlipped(!flipped)} aria-label={flipped ? "Flashcard answer. Tap to flip back" : "Flashcard: photosynthesis. Tap to flip"}>
        <span className="fc-face is-front"><small>bio · tap to flip</small><b>Photosynthesis</b></span>
        <span className="fc-face is-back"><small>answer</small>Plants turn light, water and CO₂ into sugar and oxygen.</span>
      </button>
      <p className="fc-cap">flashcards & practice from <i>your</i> courses</p>
    </div>
  );
}

function PrivacyCard() {
  return (
    <div className="idx">
      <h3><Icon name="shield" size={17} /> read-only. yours.</h3>
      <p>Classroom and Calendar are read-only. Email stays off unless you turn it on. Nothing is sold, ever.</p>
      <a href="/privacy">See what it saves →</a>
    </div>
  );
}

export function Board() {
  const board = useBoard();
  const spots: Spot[] = [
    { id: "nb", x: "2%", y: 70, w: 360, tilt: -2.5, children: <Notebook /> },
    { id: "fly", x: "35%", y: 40, w: 290, tilt: 1.8, children: <Flyer /> },
    { id: "pol", x: "66%", y: 64, w: 250, tilt: 4, children: <Polaroid /> },
    { id: "ice", x: "36%", y: 500, w: 250, tilt: -3, children: <IceNote /> },
    { id: "voice", x: "5%", y: 560, w: 260, tilt: 2.5, children: <VoiceNote /> },
    { id: "fc", x: "68%", y: 420, w: 290, tilt: -1.5, children: <Flashcard /> },
    { id: "idx", x: "62%", y: 700, w: 300, tilt: 1.2, children: <PrivacyCard /> },
  ];
  return (
    <section className="bb-section" id="tour" aria-labelledby="bb-title">
      <div className="letterboard" aria-hidden="true">
        <div><span>WHAT'S</span> <span>ON</span> <span>THE</span> <span>BOARD</span></div>
      </div>
      <h2 id="bb-title" className="sr-only">What's on the board</h2>
      <p className="bb-hint"><Icon name="sparkle" size={14} />Everything here is real. Pick it up, move it, tap it.</p>
      <div className="bb-frame">
        <div className="bb-pip" aria-hidden="true"><Axi mood="happy" size={120} /></div>
        <div className="bb" ref={board}>
          {spots.map((s) => (
            <div key={s.id} className={`bb-item is-${s.id}`}
              style={{ "--x": s.x, "--y": `${s.y}px`, "--w": `${s.w}px`, "--tilt": `${s.tilt}deg` } as CSSProperties}>
              <span className="bb-tack" aria-hidden="true" />
              {s.children}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ——— The lockers: spin the dial, the door swings open, sign in inside ——— */

export function Lockers({ googleMark }: { googleMark: ReactNode }) {
  const [state, setState] = useState<"shut" | "spinning" | "open">("shut");
  const open = () => {
    if (state !== "shut") return;
    if (reducedMotion()) { setState("open"); return; }
    setState("spinning");
    window.setTimeout(() => setState("open"), 900);
  };
  const numbers = [1185, 1186, 1187, 1188, 1189];
  return (
    <section className="lk-section" aria-labelledby="lk-title">
      <h2 id="lk-title">Your locker's ready.</h2>
      <p>Spin the dial. Everything for school is inside.</p>
      <div className="lk-row">
        {numbers.map((n, i) => i === 2 ? (
          <div key={n} className={`lk is-yours is-${state}`}>
            <div className="lk-inside">
              <div className="lk-note">
                <Axi mood="happy" size={70} />
                <p>Sign in with your school Google account.</p>
                <a className="google-btn" href={LOGIN_URL} tabIndex={state === "open" ? 0 : -1}>{googleMark}Sign in with Google</a>
              </div>
            </div>
            <button className="lk-door" onClick={open} aria-label="Open your locker" aria-expanded={state === "open"} disabled={state === "open"}>
              <span className="lk-plate">{n}</span>
              <span className="lk-vents" aria-hidden="true" />
              <span className="lk-sticker" aria-hidden="true">YOURS ★</span>
              <span className="lk-dial" aria-hidden="true"><i /></span>
              <span className="lk-cta">{state === "shut" ? "spin to open" : "…"}</span>
            </button>
          </div>
        ) : (
          <div key={n} className="lk" aria-hidden="true">
            <span className="lk-plate">{n}</span>
            <span className="lk-vents" />
            <span className="lk-dial is-small"><i /></span>
          </div>
        ))}
      </div>
    </section>
  );
}
