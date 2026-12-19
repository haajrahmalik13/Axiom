import { useEffect, useRef, useState } from "react";
import { api, type Account } from "../api";
import * as music from "../lib/music";
import * as sounds from "../lib/sounds";
import { Icon } from "./Icon";
import "../styles/account.css";

interface Props {
  account: Account;
  open: boolean;
  onClose: () => void;
  onSignOut: () => void;
}

const CONFIRM_WORD = "delete";
// Where pilot testers send feedback (a form or a mailto: link). No setting, no button.
const FEEDBACK_URL = import.meta.env.VITE_FEEDBACK_URL as string | undefined;

/** Your account: privacy, sign out, and "Delete my data" (typed confirmation). */
export function AccountDialog({ account, open, onClose, onSignOut }: Props) {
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
      // The server has forgotten this account; forget the browser copies too.
      try { localStorage.clear(); } catch { /* storage blocked: nothing to clear */ }
      sounds.stop();
      await music.clearAll();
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
          <a className="ad-row" href="/privacy">
            <Icon name="shield" size={16} /><span>Privacy: what Axiom reads and keeps</span><Icon name="chevronRight" size={14} />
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
            Erases everything Axiom keeps for this account: the messages and posts it read, your tasks,
            done and dismissed items, focus sessions and recap history. It also cancels Axiom's access to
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
