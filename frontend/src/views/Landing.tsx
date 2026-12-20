import { useState } from "react";
import { LOGIN_URL } from "../api";
import { Icon, Logo, type IconName } from "../components/Icon";
import { DayScene } from "../components/DayScene";
import { PairDevice } from "../components/PairDevice";
import "../styles/today.css";
import "../styles/landing.css";

const sample: [string, string, IconName, string][] = [
  ["Hand in the lab report", "Science · Due today", "classroom", "jade"],
  ["Robotics club", "Room 204 · 3:15 PM", "building", "iris"],
  ["Review poetry terms", "English · 15 min", "book", "amber"],
];

// A sandbox for first-time visitors. Nothing here is saved to their account.
function ExampleDay() {
  const [done, setDone] = useState([false, false, false]);
  const count = done.filter(Boolean).length;
  return <section className="example-day" aria-label="Try an example schedule">
    <div className="day-header">
      <DayScene mood={count === sample.length ? "happy" : "calm"} />
      <div className="day-intro">
        <div className="stamp">Sample day</div>
        <h2>Hi Alex!</h2>
        <p aria-live="polite">{count === 0 ? "Try checking off a task." : count === sample.length ? "All done. Nice work!" : `${count} done, ${sample.length - count} to go.`}</p>
      </div>
    </div>
    <div className="sample-heading">My schedule <progress value={count} max={sample.length} aria-label="Example day progress" /></div>
    {sample.map(([title, detail, icon, tone], i) =>
      <button key={title} aria-pressed={done[i]} onClick={() => setDone(done.map((v, j) => j === i ? !v : v))}>
        <span style={{ color: `var(--${tone})`, background: `var(--${tone}-soft)` }}><Icon name={icon} size={20}/></span>
        <div><b>{title}</b><small>{detail}</small></div>
        <span>{done[i] && <Icon name="check" size={17} />}</span>
      </button>
    )}
  </section>;
}

export function Landing({ native = false }: { native?: boolean }) {
  return <div className="landing">
    <header>
      <div><Logo size={36}/>YR BULLETIN</div>
      <a href="/privacy"><Icon name="shield" size={17}/>Privacy</a>
    </header>
    <main>
      {native ? <PairDevice/> : <section className="landing-copy">
        <h1>Your school day,<br/><em>in one place.</em></h1>
        <p>See what’s due, find your next classroom and make time to study. YR Bulletin brings your classes, email and calendar together.</p>
        <a className="google-btn" href={LOGIN_URL}><GoogleMark />Continue with Google</a>
        <small>Google will ask for read-only access to Classroom and Calendar. Email stays off unless you turn it on. <a href="/privacy">See what YR Bulletin saves</a></small>
        <small className="landing-unofficial">A student project. Not made or approved by Pierre Elliott Trudeau HS or YRDSB.</small>
      </section>}
      <ExampleDay />
    </main>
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
