import { LOGIN_URL } from "../api";
import { Icon, Wordmark } from "../components/Icon";

export function Landing() {
  return (
    <main className="landing">
      <div className="landing-copy">
        <Wordmark size={36} />
        <div className="landing-intro">
          <h1>Turn information<br />into <em>direction.</em></h1>
          <p>Your assignments, school announcements and opportunities, together in one daily planner.</p>
          <a className="google-btn" href={LOGIN_URL}><GoogleMark />Continue with Google <Icon name="arrow" size={17} /></a>
          <p className="fine"><Icon name="shield" size={15} />Read-only access to Classroom and Gmail.</p>
        </div>
        <details className="sign-in-help"><summary>Using a school account?</summary>
          <p>If your school blocks access, connect a personal account and forward your Classroom emails to it.</p>
        </details>
      </div>
      <section className="landing-photo" aria-label="Example schedule">
        <div className="sample-agenda">
          <div className="card-head"><h2 className="section-title">Friday’s agenda</h2><span className="sample-label">Example</span></div>
          <div className="sample-row"><span className="glyph glyph-classroom"><Icon name="classroom" size={18} /></span><span><small>Biology · Assignment</small><b>Lab report</b></span><span className="chip tone-amber">Due today</span></div>
          <div className="sample-row"><span className="glyph"><Icon name="calendar" size={18} /></span><span><small>Robotics club · Event</small><b>Build session</b></span><span className="chip tone-iris">3 PM</span></div>
        </div>
      </section>
    </main>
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
