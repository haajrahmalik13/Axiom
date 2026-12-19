import { Icon, Logo } from "../components/Icon";
import "../styles/account.css";

/** Shown at /privacy, signed in or not. Google's review asks for this page.
 *  Every sentence here has to stay true of the code: update it with the code. */
const CONTACT = import.meta.env.VITE_CONTACT_EMAIL as string | undefined;

export function Privacy() {
  return (
    <div className="privacy">
      <main className="privacy-inner">
        <a className="privacy-home" href="/"><Logo size={28} /><span>AXIOM</span></a>
        <h1>Privacy</h1>
        <p className="privacy-lede">
          Axiom is a student project in a small pilot. This page says what it reads, what it keeps,
          and how to delete it. Last updated December 19, 2026.
        </p>

        <section>
          <h2>What Axiom reads</h2>
          <p>With your permission, and read-only. Axiom can't send, change or delete anything in your Google account.</p>
          <ul>
            <li><b>Google Classroom:</b> your classes, their announcements and assignments, and your own hand-in status and marks.</li>
            <li><b>Gmail:</b> messages from the last 30 days (60 days for mail from your school), leaving out the Promotions and Social tabs, drafts and sent mail.</li>
            <li><b>Google Calendar:</b> the list of calendars you show and their events, only for the weeks you're looking at. They're read live each time and never saved by Axiom. Classroom's own class calendars are skipped, because those dates are already in Axiom.</li>
            <li><b>Public school pages:</b> TSAC's club list and the school's public calendars, which anyone can open without signing in. Axiom's server reads them, not your browser, and nothing about you is sent to those sites.</li>
            <li><b>Your Google profile:</b> your name, email address and profile picture, to sign you in.</li>
          </ul>
        </section>

        <section>
          <h2>What it keeps, and where</h2>
          <ul>
            <li>On Axiom's server: copies of the messages and posts it read (sender, subject, date and up to 5,000 characters of text), what it worked out from them (dates, places, categories), and what you do in Axiom: tasks you add, things you mark done or dismiss, focus sessions, the Study Hub flashcards you write with how well you know each one, and how many cards you answered each day.</li>
            <li>Your Google sign-in token is stored encrypted. Your sign-in cookie is stored only as a one-way hash.</li>
            <li>In your browser only: saved opportunities, checklist ticks, a running focus timer, your custom timer lengths, any music you add for focusing, and your best Match times. Your music is never uploaded.</li>
            <li>The school map and Walk with camera process phone location, motion and camera images on your device. Axiom never saves or uploads these readings or scans. Hiding or leaving the page stops tracking. The starting place and destination you choose on the map appear in the walking link and may appear in browser history or server logs.</li>
          </ul>
        </section>

        <section>
          <h2>Who can see it</h2>
          <ul>
            <li>Only you, when you're signed in. Each account's data is kept separate.</li>
            <li>The person running Axiom does not read your messages. They look at stored data only to fix a problem you report, with your permission, or if the law requires it.</li>
            <li>Nothing is sold, shared with advertisers or used for ads.</li>
            <li>If AI reading is switched on, the text of a message is sent to Anthropic's Claude to pick out dates and categories. It's used only to give you that result. Otherwise Axiom reads messages with its own rules and nothing leaves the server.</li>
          </ul>
          <p>
            Axiom's use and transfer of information received from Google APIs adheres to
            the <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer">Google API Services User Data Policy</a>,
            including the Limited Use requirements.
          </p>
        </section>

        <section>
          <h2>Deleting your data</h2>
          <p>
            Signed in, open your account (your name at the bottom of the sidebar, or More on a phone) and
            choose <b>Delete my data</b>. Axiom erases everything it keeps for your account straight away and
            cancels its access to your Google account. You can also remove Axiom at any time
            from <a href="https://myaccount.google.com/connections" target="_blank" rel="noreferrer">your Google account's third-party connections</a>.
          </p>
          <p>Until you delete it, your data stays so your history, streaks and recap keep working.</p>
        </section>

        {CONTACT && (
          <section>
            <h2>Questions</h2>
            <p>Email <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.</p>
          </section>
        )}

        <a className="btn" href="/"><Icon name="chevronLeft" size={15} />Back to Axiom</a>
      </main>
    </div>
  );
}
