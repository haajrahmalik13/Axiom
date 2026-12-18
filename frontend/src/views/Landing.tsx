import { LOGIN_URL } from "../api";
import { Icon, Logo, type IconName } from "../components/Icon";

/**
 * The illustration on the sign-in page. Scattered messages drift in; the junk
 * dissolves and the rest settle onto a week, the way Axiom sorts real mail.
 * Every message here is made up and labelled as an example.
 */
const PIECES: {
  text: string; icon: IconName; keep?: { day: number; slot: number; tone: "amber" | "iris" | "jade" };
  x: number; y: number; r: number;
}[] = [
  { text: "Lab report due Fri", icon: "classroom", keep: { day: 4, slot: 0, tone: "amber" }, x: 30, y: 18, r: -6 },
  { text: "Your order has shipped", icon: "gmail", x: 250, y: 6, r: 5 },
  { text: "Clash of Clubs · 3 PM", icon: "announcements", keep: { day: 1, slot: 0, tone: "iris" }, x: 300, y: 92, r: 7 },
  { text: "50% off this weekend", icon: "gmail", x: 12, y: 112, r: 4 },
  { text: "Security alert", icon: "gmail", x: 180, y: 160, r: -4 },
  { text: "Unit 4 quiz", icon: "classroom", keep: { day: 2, slot: 0, tone: "amber" }, x: 60, y: 214, r: 6 },
  { text: "Hackathon closes Dec 31", icon: "gmail", keep: { day: 3, slot: 0, tone: "jade" }, x: 270, y: 236, r: -7 },
  { text: "New sign-in on Mac", icon: "gmail", x: 140, y: 290, r: 3 },
  { text: "Robotics · Rm 204", icon: "announcements", keep: { day: 1, slot: 1, tone: "iris" }, x: 8, y: 318, r: -3 },
  { text: "Weekly newsletter", icon: "gmail", x: 290, y: 334, r: 5 },
];

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const COLUMN = 92;

export function Landing() {
  // Development only: ?landing&frame=6 pauses the illustration at 6 s, for screenshots.
  const frame = import.meta.env.DEV ? new URLSearchParams(window.location.search).get("frame") : null;
  return (
    <div className="landing">
      <div className="landing-grid" aria-hidden="true" />

      <main className="landing-inner">
        <section className="landing-copy">
          <div className="landing-mark">
            <Logo size={56} />
            <span className="landing-wordmark">AXIOM</span>
          </div>
          <h1 className="landing-title">Turn information<br />into <em>direction.</em></h1>
          <p className="landing-lede">
            Axiom reads your Google Classroom, your school's announcements and your email.
            It throws out the noise and lays every deadline and event on one clear timeline.
          </p>

          <a className="google-btn" href={LOGIN_URL}>
            <GoogleMark />
            Continue with Google
          </a>
          <p className="fine">
            <Icon name="shield" size={14} />
            Read-only. Axiom can't send, edit or delete anything. Only you see what it reads for you.
          </p>
          <p className="fine">
            School account blocked by your board? Sign in with a personal account and forward your Classroom emails to it.
          </p>
          <p className="fine"><a href="/privacy">Privacy: what Axiom reads, keeps and how to delete it</a></p>

          <ol className="landing-steps">
            <li><span className="mono">01</span><b>Reads</b> Classroom posts, slide announcements and email</li>
            <li><span className="mono">02</span><b>Filters</b> receipts, promos and alerts, and shows you why</li>
            <li><span className="mono">03</span><b>Arranges</b> every date on your week, in order of what matters</li>
          </ol>
        </section>

        <section
          className="landing-demo"
          aria-label="Illustration: scattered messages being sorted onto a week"
          data-frozen={frame ? "" : undefined}
          style={frame ? { ["--freeze" as string]: `-${frame}s` } : undefined}
        >
          <div className="demo-frame">
            <div className="demo-caption mono">
              <span className="demo-cap-a">72 messages</span>
              <span className="demo-cap-b">5 that matter, this week</span>
            </div>
            <div className="demo-stage">
              <div className="demo-week">
                {DAYS.map((d, i) => (
                  <div key={d} className="demo-col" style={{ left: i * COLUMN }}>
                    <span className="mono">{d}</span>
                  </div>
                ))}
              </div>
              {PIECES.map((p, i) => (
                <div
                  key={p.text}
                  className={`demo-piece ${p.keep ? `is-keep tone-${p.keep.tone}` : "is-noise"}`}
                  style={{
                    ["--x0" as string]: `${p.x}px`,
                    ["--y0" as string]: `${p.y}px`,
                    ["--r0" as string]: `${p.r}deg`,
                    ["--x1" as string]: p.keep ? `${p.keep.day * COLUMN + 4}px` : `${p.x + 40}px`,
                    ["--y1" as string]: p.keep ? `${44 + p.keep.slot * 98}px` : `${p.y}px`,
                    ["--i" as string]: i,
                  }}
                >
                  <Icon name={p.icon} size={13} />
                  <span>{p.text}</span>
                </div>
              ))}
            </div>
            <div className="demo-label mono">Illustration · example messages</div>
          </div>
        </section>
      </main>
    </div>
  );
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
