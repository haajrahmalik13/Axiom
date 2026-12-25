import { useEffect, useRef, useState } from "react";
import { api, GMAIL_LOGIN_URL, type Account } from "../api";
import type { MyData } from "../types";
import * as music from "../lib/music";
import * as sounds from "../lib/sounds";
import { Icon } from "./Icon";
import { clearReminders, isAppleApp } from "../lib/notificationDevice";
import { DeviceCode } from "./PairDevice";
import "../styles/account.css";

interface Props {
  account: Account;
  open: boolean;
  onClose: () => void;
  onSignOut: () => void;
  onReminders: () => void;
}

const CONFIRM_WORD = "delete";
// Where pilot testers send feedback (a form or a mailto: link). No setting, no button.
const FEEDBACK_URL = import.meta.env.VITE_FEEDBACK_URL as string | undefined;

function AIStatus() {
  const [ai, setAI] = useState<Awaited<ReturnType<typeof api.aiStatus>> | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function change(key: "study" | "sync" | "moderation", enabled: boolean) {
    if (!ai?.choices || busy) return;
    setBusy(true);
    try {
      const choices = await api.setAIChoices({ ...ai.choices, [key]: enabled });
      setAI({ ...ai, choices });
      window.dispatchEvent(new Event("axiom:ai-changed"));
      setMessage("Saved for future requests on this account.");
    } catch { setMessage("Couldn’t save. Reopen settings to check."); }
    finally { setBusy(false); }
  }
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    api.aiStatus().then(result => { if (active) setAI(result); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);
  return <details className="pair-code">
    <summary>Claude AI · {failed ? "Status unavailable" : !ai ? "Checking…" : ai.paused ? "Paused" :
      ai.configured && ai.choices && Object.values(ai.choices).some(Boolean) ? "Review sharing" : "Off"}</summary>
    <p>Optional sharing with Anthropic. Leave these off to use built-in practice and planner tools. Only share material you have permission to send. Avoid personal details.</p>
    {ai && !ai.configured && <p>External tools are unavailable on this server.</p>}
    {ai?.choices && (["study", "sync", "moderation"] as const).map(key =>
      <label key={key} style={{display: "block", paddingBlock: 8}}>
        <input type="checkbox" checked={ai.choices![key]}
          disabled={busy || (!ai.choices![key] && (!ai.configured || ai.paused || (key === "sync" && !ai.message_analysis)))}
          onChange={e => change(key, e.target.checked)} /> {key === "study" ? "Study Hub · Send selected posts, topics, courses, notes, answers, photos or PDFs when I request help. Resources can use web search." :
            key === "sync" ? "Sync · Automatically send eligible school messages for date and task analysis. Text may identify people." :
            "Student Voice · Send my posts and replies for safety checks. Required to publish."}
      </label>)}
    <p role="status">{message}</p>
    {ai?.configured && ai.remaining && <p>Available across this server today · {ai.remaining.quiz} quizzes, {ai.remaining.challenge} challenges, {ai.remaining.cards} card drafts and {ai.remaining.resources} searches.</p>}
    {import.meta.env.DEV && ["localhost", "127.0.0.1"].includes(location.hostname) &&
      <p>On the Mac running Axiom, open <b>Set up Axiom AI.command</b> in the project folder to change these settings. Reopen this panel to refresh.</p>}
    {failed && <p>Reopen your account to try again.</p>}
  </details>;
}

/** School email is off unless the student turns it on: Google's Gmail permission covers the whole inbox. */
function SchoolEmail() {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    api.authStatus().then(s => { if (active) setOn(!!s.gmail); }).catch(() => {});
    return () => { active = false; };
  }, []);
  return <details className="pair-code">
    <summary>School email · {on === null ? "Checking…" : on ? "On" : "Off"}</summary>
    {on ? <>
      <p>PETHS Bulletin reads your school Gmail, read-only, to find announcements and due dates. It keeps only mail from the last 30 days (60 for school mail), skipping Promotions, Social, drafts and sent mail.</p>
      <p>Google's permission lets an app read your whole inbox, not just school mail. To turn it off, remove PETHS Bulletin in <a href="https://myaccount.google.com/connections" target="_blank" rel="noreferrer">your Google account's connections</a>, then sign in again: PETHS Bulletin won't ask for email next time.</p>
    </> : on === false ? <>
      <p>Off. PETHS Bulletin reads Classroom and Calendar only.</p>
      <p>Turning it on lets PETHS Bulletin find club and school announcements in your email. Google's permission covers your whole inbox, read-only. PETHS Bulletin never sends, changes or deletes mail.</p>
      <a className="btn" href={GMAIL_LOGIN_URL}>Turn on school email</a>
    </> : null}
  </details>;
}

const count = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

/** Your data: what PETHS Bulletin keeps for this account, counted live, and what it never keeps. */
function YourData() {
  const [data, setData] = useState<MyData | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    api.myData().then(d => { if (active) setData(d); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);
  return <details className="pair-code your-data">
    <summary>Your data · {failed ? "Unavailable" : !data ? "Checking…" : "What PETHS Bulletin keeps"}</summary>
    {failed && <p>Couldn't load this. Reopen your account to try again.</p>}
    {data && <>
      <p><b>Kept, to sort out school for you:</b></p>
      <ul>
        <li>Your name and email address, to sign you in. No profile picture.</li>
        <li>{count(data.class_posts, "Classroom post or assignment", "Classroom posts and assignments")}, with your own hand-in status and marks</li>
        <li>{count(data.school_emails, "school email")}{data.announcement_slides ? ` and ${count(data.announcement_slides, "announcement slide")}` : ""}</li>
        <li>{count(data.own_tasks, "task")} you added, {count(data.flashcards, "flashcard")}, {count(data.focus_sessions, "focus session")}{data.voice_posts ? `, ${count(data.voice_posts, "Student Voice post")}` : ""}</li>
      </ul>
      <p><b>Not kept:</b> {count(data.emails_not_saved, "personal or junk email")} {data.emails_not_saved === 1 ? "was" : "were"} left out. PETHS Bulletin saved only a marker and a link to open each one in Gmail, never the text.</p>
      <p><b>Sent to Claude:</b> {data.sent_to_claude
        ? `${count(data.sent_to_claude, "school message")}, to find dates and tasks. Your name and email were replaced with “[student]” first.`
        : "nothing from your messages."}</p>
      <p>PETHS Bulletin never sells your data, shows ads, or stores your Google Calendar. <a href="/privacy">Full privacy details</a></p>
    </>}
  </details>;
}

/** Your account: privacy, sign out, and "Delete my data" (typed confirmation). */
export function AccountDialog({ account, open, onClose, onSignOut, onReminders }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
    if (!open) { setConfirming(false); setTyped(""); setError(null); }
  }, [open]);

  async function erase() {
    setBusy(true);
    setError(null);
    try {
      await api.deleteAccount();
      await clearReminders().catch(() => {});
      // The server has forgotten this account; forget the browser copies too.
      try {
        for (const key of Object.keys(localStorage)) {
          if (key.startsWith("axiom:") && (key.endsWith(":" + account.email) || key === "axiom:alerts:" + account.email + ":recent")) localStorage.removeItem(key);
        }
      } catch { window.alert("Account deleted. Clear site data to remove browser copies."); }
      sounds.stop();
      await music.clearAll().catch(() => window.alert("Account deleted. Clear site data to remove saved music."));
      window.location.assign("/?deleted=1");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't delete your data. Nothing was deleted, try again.");
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} className="account-dialog" onClose={onClose} aria-labelledby="account-title"
      onClick={(event) => { if (event.target === dialog.current) onClose(); }}>
      <div className="ad-body">
        <header className="ad-head">
          {account.picture
            ? <img className="avatar" src={account.picture} alt="" referrerPolicy="no-referrer" />
            : <span className="avatar">{(account.name ?? account.email).charAt(0).toUpperCase()}</span>}
          <div>
            <h2 id="account-title">{account.name ?? "Your account"}</h2>
            <p className="muted">{account.email}</p>
          </div>
          <button className="ad-close" onClick={onClose} aria-label="Close"><Icon name="x" size={16} /></button>
        </header>

        <div className="ad-actions">
          {open && <YourData/>}
          {open && <SchoolEmail/>}
          {open && <AIStatus/>}
          {open && !isAppleApp() && <DeviceCode/>}
          <button className="ad-row" onClick={onReminders}>
            <Icon name="bell" size={16}/><span>Reminders on this device</span><Icon name="chevronRight" size={14}/>
          </button>
          <a className="ad-row" href="/privacy">
            <Icon name="shield" size={16} /><span>Privacy: what PETHS Bulletin reads and keeps</span><Icon name="chevronRight" size={14} />
          </a>
          {FEEDBACK_URL && (
            <a className="ad-row" href={FEEDBACK_URL} target="_blank" rel="noreferrer">
              <Icon name="sparkle" size={16} /><span>Send feedback: what's broken or missing</span><Icon name="external" size={14} />
            </a>
          )}
          <button className="ad-row" onClick={onSignOut}>
            <Icon name="person" size={16} /><span>Sign out on this device</span><Icon name="chevronRight" size={14} />
          </button>
        </div>

        <section className="ad-danger" aria-labelledby="delete-title">
          <h3 id="delete-title">Delete my data</h3>
          <p>
            Erases everything PETHS Bulletin keeps for this account: the messages and posts it read, your tasks,
            done and dismissed items, focus sessions and recap history. It also cancels PETHS Bulletin's access to
            your Google account. This can't be undone. Your Gmail and Classroom aren't touched.
          </p>
          {!confirming ? (
            <button className="btn ad-delete" onClick={() => setConfirming(true)}>
              <Icon name="trash" size={15} />Delete my data…
            </button>
          ) : (
            <form className="ad-confirm" onSubmit={(event) => { event.preventDefault(); if (typed.trim().toLowerCase() === CONFIRM_WORD) erase(); }}>
              <label htmlFor="delete-confirm">Type <b>{CONFIRM_WORD}</b> to confirm</label>
              <div className="ad-confirm-row">
                <input id="delete-confirm" autoFocus autoComplete="off" value={typed}
                  onChange={(event) => setTyped(event.target.value)} disabled={busy} />
                <button className="btn ad-delete" type="submit"
                  disabled={busy || typed.trim().toLowerCase() !== CONFIRM_WORD}>
                  {busy ? "Deleting…" : "Delete everything"}
                </button>
              </div>
              <button type="button" className="btn btn-ghost" onClick={() => { setConfirming(false); setTyped(""); }} disabled={busy}>
                Keep my data
              </button>
            </form>
          )}
          {error && <p className="ad-error" role="alert">{error}</p>}
        </section>
      </div>
    </dialog>
  );
}
