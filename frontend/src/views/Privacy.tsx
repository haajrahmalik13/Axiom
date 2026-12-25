import { Icon, Logo } from "../components/Icon";
import { LOCAL } from "../lib/mode";
import "../styles/account.css";

/** Shown at /privacy, signed in or not. Google's review asks for this page.
 *  Every sentence here has to stay true of the code: update it with the code. */
const CONTACT = import.meta.env.VITE_CONTACT_EMAIL as string | undefined;

export function Privacy() {
  return LOCAL ? <DevicePrivacy /> : <ServerPrivacy />;
}

/** The no-sign-in web version: no account, no server, nothing leaves the device. */
function DevicePrivacy() {
  return (
    <div className="privacy">
      <main className="privacy-inner">
        <a className="privacy-home" href="/"><Logo size={28} /><span>PETHS BULLETIN</span></a>
        <h1>Privacy</h1>
        <p className="privacy-lede">
          PETHS Bulletin is a student project. It isn't made, approved or run by Pierre Elliott Trudeau HS or YRDSB.
          This is the version with no sign-in. This page says what it keeps and how to delete it. Last updated December 25, 2026.
        </p>

        <section>
          <h2>No account, nothing uploaded</h2>
          <ul>
            <li>There's no sign-in. This version doesn't connect to Google Classroom, Gmail, Google Calendar or Claude.</li>
            <li>Tasks, study cards, bookmarks, focus history, preferences and imported music stay in this browser profile. Anyone using the same profile can see them. Avoid shared devices. Notifications are optional and may appear on the lock screen.</li>
            <li>The map processes location, motion and camera images on your device. New walking links put the route in a URL fragment, which can appear in history and copied links. Older links can also put rooms in server logs.</li>
          </ul>
        </section>

        <section>
          <h2>What other sites see</h2>
          <ul>
            <li>Like any website, the host that serves these pages receives your IP address and the pages you open.</li>
            <li>Study resources and school links open other websites, each with its own privacy practices.</li>
            <li>The planner includes no advertising or analytics SDK. Hosting providers may keep access logs. Netlify, which hosts this site, adds its own “Powered by Netlify” badge and script.</li>
          </ul>
        </section>

        <section>
          <h2>Keeping and deleting your data</h2>
          <p>
            Your data stays only in this browser. It doesn't move to your other devices, and you can lose it if you clear your browsing data or use a private window.
            To delete it, choose <b>Erase this device's data</b> in the sidebar (under <b>More</b> on a phone), or clear this site's data in your browser settings.
          </p>
        </section>

        {CONTACT && (
          <section>
            <h2>Questions</h2>
            <p>Email <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.</p>
          </section>
        )}

        <a className="btn" href="/"><Icon name="chevronLeft" size={15} />Back to PETHS Bulletin</a>
      </main>
    </div>
  );
}

function ServerPrivacy() {
  return (
    <div className="privacy">
      <main className="privacy-inner">
        <a className="privacy-home" href="/"><Logo size={28} /><span>PETHS BULLETIN</span></a>
        <h1>Privacy</h1>
        <p className="privacy-lede">
          PETHS Bulletin is a student project. It isn't made, approved or run by Pierre Elliott Trudeau HS or YRDSB, and school use is proposed and awaits review. This page says what it reads, what it keeps,
          and how to delete it. Last updated December 20, 2026. Your account also shows <b>Your data</b>: a live count of what PETHS Bulletin keeps for you.
        </p>

        <section>
          <h2>What PETHS Bulletin reads</h2>
          <p>With your permission, and read-only. PETHS Bulletin can't send, change or delete anything in your Google account.</p>
          <ul>
            <li><b>Google Classroom:</b> your classes, their announcements and assignments, and your own hand-in status and marks.</li>
            <li><b>Gmail, only if you turn on school email:</b> it's off unless you choose it in your account. Google's Gmail permission covers your whole inbox; PETHS Bulletin reads messages from the last 30 days (60 days for mail from your school), leaving out the Promotions and Social tabs, drafts and sent mail.</li>
            <li><b>Google Calendar:</b> PETHS Bulletin reads the next seven days on Today and the weeks shown in Calendar. If you enable Google reminders, it also reads the next 30 days while PETHS Bulletin is open. The server does not store Google Calendar events.</li>
            <li><b>Public school pages:</b> TSAC's club list and the school's public calendars, which anyone can open without signing in. PETHS Bulletin's server reads them, not your browser, and nothing about you is sent to those sites.</li>
            <li><b>Your Google profile:</b> your name and email address, to sign you in and greet you. Your profile picture isn't saved.</li>
          </ul>
        </section>

        <section>
          <h2>What it keeps, and where</h2>
          <ul>
            <li>On PETHS Bulletin's server: copies of the school messages and posts it read (sender, subject, date, up to 5,000 characters of text and links behind email buttons), what it worked out from them (dates, places, categories), and what you do in PETHS Bulletin: tasks you add, things you mark done or dismiss, focus sessions, the Study Hub flashcards you save with how well you know each one, and how many cards you answered each day, and any Student Voice posts you pin, with the likes and reports you give.</li>
            <li>Your Google sign-in token is stored encrypted. Your sign-in cookie is stored only as a one-way hash.</li>
            <li>Connecting an Apple app creates a separate signed-in session. PETHS Bulletin stores a one-way hash of the pairing code. It works once and expires after two minutes.</li>
            <li>Reminder settings stay on this device. If enabled, your device can keep scheduled times, item identifiers and alert text. Titles in automatic alerts are off by default. Personal Apple reminders can show their text and stay on the device until they fire or you remove them. Signing out clears automatic alerts in that app. Other devices may still show scheduled reminders until they reconnect.</li>
            <li>In your browser only: saved rooms, saved opportunities, checklist ticks, a running focus timer, your custom timer lengths, any music you add for focusing, and your best Match times. Your music is never uploaded.</li>
            <li>Study Hub matches resources and searches topics in your browser. Adding a practice question to a deck saves the question and answer on the server. Opening a resource takes you to a separate site with its own privacy practices.</li>
            <li>The map processes location, motion and camera images on your device. New walking links put the route in a URL fragment, which can appear in history and copied links. Older links can also put rooms in server logs.</li>
          </ul>
        </section>

        <section>
          <h2>What it doesn't keep</h2>
          <p>PETHS Bulletin only keeps what it needs to sort out school.</p>
          <ul>
            <li>Rules try to exclude personal mail and keep a marker, date and Gmail link for skipped messages. Classification can be wrong. School messages may also contain personal information.</li>
            <li>For recognized junk, the filter can keep a subject or a generic label so you can review the filtered list.</li>
            <li>Email saved before these rules existed is cleaned up the same way on your next sync.</li>
            <li>No profile picture, contacts, location history or browsing history.</li>
          </ul>
        </section>

        <section>
          <h2>Who can see it</h2>
          <ul>
            <li>Only you, when you're signed in. Each account's data is kept separate. The one exception is a Student Voice post you choose to pin: other signed-in students see its words, its type and its date, never your name or account.</li>
            <li>Before a Student Voice post or answer goes up, only its text is sent to Anthropic's Claude to check that it's respectful and safe. The text can identify you. Keep personal details out. If the check can't run, the post isn't published. Posts leave the board after a week, and three reports from other students hide a post. You can take down your own post at any time, and deleting your account removes your posts, likes and reports.</li>
            <li>Server operators with database access may be able to read stored content. Use a separate browser profile on shared devices. Music and some settings are shared within a profile.</li>
            <li>Nothing is sold, shared with advertisers or used for ads.</li>
            <li>External processing starts off for each account. In Account &amp; privacy you can separately allow Study Hub requests, message analysis during sync, and Student Voice safety checks. Turning these off stops future submissions. It cannot recall data already sent.</li>
            <li>With sync analysis on, eligible message text goes to Anthropic. Filters try to mask your name and email. They can miss identifiers, including details about other people. Leave sharing off unless authorized.</li>
            <li>When you ask Claude for a quiz, cards, resources, help with a problem or an explanation, PETHS Bulletin sends your selected post, typed topic, pasted study excerpt, or the photo or PDF you chose, and the class name to Anthropic. Photos and PDFs are used once for that answer and aren't saved by PETHS Bulletin. This can include names and email addresses inside the text. Find resources also searches public education websites. Check Claude AI in Account &amp; privacy to see which features are configured.</li>
          </ul>
          <p>
            Connected deployments must be reviewed against the <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer">Google API Services User Data Policy</a>,
            including the Limited Use requirements.
          </p>
        </section>

        <section>
          <h2>Deleting your data</h2>
          <p>
            Signed in, open your account (your name at the bottom of the sidebar, or More on a phone) and
            choose <b>Delete my data</b>. This removes the active account records and attempts to revoke Google access. Clear site data on each device to remove local copies. Ask the operator about logs and backups. You can also remove PETHS Bulletin at any time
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

        <a className="btn" href="/"><Icon name="chevronLeft" size={15} />Back to PETHS Bulletin</a>
      </main>
    </div>
  );
}
