import { Sticker } from "./Sticker";
import { useEffect, useRef, useState } from "react";
import { LOGIN_URL, eraseThisDevice, type Account } from "../api";
import { LOCAL } from "../lib/mode";
import { VIEWS, pathFor, type NavGroup, type View } from "../lib/routes";
import { conciseCourse } from "../lib/present";
import { KIND_INFO, type Space } from "../lib/spaces";
import { Icon, Wordmark } from "./Icon";
import { cx } from "./ui";

function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
  return now;
}

function syncedAgo(at: number, now: number): string {
  const minutes = Math.floor((now - at) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  return `${hours} h ago`;
}

interface Props {
  view: View;
  counts: Partial<Record<View, number>>;
  connected: boolean;
  account: Account | null;
  focusPill: string | null;
  onSignOut: () => void;
  onAccount: () => void;
  syncing: boolean;
  lastSynced: number | null;
  onNavigate: (view: View) => void;
  spaces: Space[];
  spaceId: string | null;
  onSpace: (id: string | null) => void;
  onSync: () => void;
  onSearch: () => void;
}

/** The no-sign-in version keeps everything in this browser, so erasing is the student's "delete my account". */
function eraseAll() {
  if (!window.confirm("Erase your to-dos, flashcards and focus history from this device? This can't be undone.")) return;
  eraseThisDevice();
  for (const key of Object.keys(localStorage)) if (key.startsWith("axiom:")) localStorage.removeItem(key);
  window.location.assign("/");
}

export function Sidebar({ view, counts, connected, account, focusPill, onSignOut, onAccount, syncing, lastSynced, onNavigate, spaces, spaceId, onSpace, onSync, onSearch }: Props) {
  const more = useRef<HTMLDivElement>(null);
  const primary: View[] = ["today", "inbox", "calendar", "study"];
  // Updates only matters when two messages disagree, so it hides until then.
  const shown = VIEWS.filter((v) => v.id !== "reconcile" || counts.reconcile || view === "reconcile");
  const groups: NavGroup[] = ["Home", "School", "Study"];
  const now = useNow(30_000);
  return (
    <>
      <nav className="sidebar" aria-label="Main">
        <div className="sidebar-brand"><Wordmark size={42} /></div>

        <button className="search-trigger" onClick={onSearch}>
          <Icon name="search" size={15} />
          <span>Search</span>
          <kbd>⌘K</kbd>
        </button>

        <div className="sidebar-scroll">
        {groups.map((group) => (
          <div key={group} className="nav-group">
            <div className="nav-label">{group}</div>
            <ul className="nav">
              {shown.filter((v) => v.group === group).map((v) => (
                <li key={v.id}>
                  <a
                    data-section={v.id}
                    href={v.id === "today" ? "/" : `/${v.id}`}
                    className={cx("nav-item", view === v.id && !spaceId && "is-active")}
                    aria-current={view === v.id && !spaceId ? "page" : undefined}
                    onClick={(event) => { event.preventDefault(); onNavigate(v.id); }}
                  >
                    <Sticker page={v.id} />
                    <span>{v.label}</span>
                    {counts[v.id] ? <span className="nav-count">{counts[v.id]}</span> : null}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}

        {(["class", "club", "school"] as const).map(kind => {
          const group = spaces.filter(s => s.kind === kind);
          if (!group.length) return null;
          return (
            <details key={kind} open={group.some((s) => s.id === spaceId) || undefined} className="course-nav" data-group={kind}>
              <summary><Icon name={KIND_INFO[kind].icon} size={17} />{KIND_INFO[kind].label}
                <span>{group.length}</span><Icon name="chevron" size={16} />
              </summary>
              <ul className="nav side-spaces">
                {group.map(s => (
                  <li key={s.id}>
                    <a href={pathFor("spaces", s.id)}
                      className={cx("nav-item space-link", spaceId === s.id && "is-active")}
                      aria-current={spaceId === s.id ? "page" : undefined}
                      onClick={event => { event.preventDefault(); onSpace(s.id); }}>
                      <span className="space-dot" style={{ background: s.color }} />
                      <span className="space-name" title={s.name}>{s.kind === "class" ? conciseCourse(s.name) : s.name}</span>
                      {s.upcoming.length > 0 && <span className="nav-count" title="Upcoming dates">{s.upcoming.length}</span>}
                    </a>
                  </li>
                ))}
              </ul>
            </details>
          );
        })}
        </div>

        <div className="sidebar-foot">
          {focusPill && (
            <button className="focus-pill" onClick={() => onNavigate("focus")}>
              <Icon name="timer" size={15} /><span className="mono">{focusPill}</span>
            </button>
          )}
          {account && (
            <div className="account">
              <button className="account-open" onClick={onAccount} title="Account, privacy and your data">
                {account.picture
                  ? <img className="avatar" src={account.picture} alt="" referrerPolicy="no-referrer" />
                  : <span className="avatar">{(account.name ?? account.email).charAt(0).toUpperCase()}</span>}
                <span className="account-text">
                  <span className="account-name">{account.name ?? "Signed in"}</span>
                  <span className="account-email">{account.email}</span>
                </span>
              </button>
              <button className="account-out" onClick={onSignOut} title="Sign out">Sign out</button>
            </div>
          )}
          {LOCAL ? <>
            <a className="source-status is-local" href="/privacy" title="Nothing you add leaves this device">
              <span className="status-dot" />
              <span>Saved on this device · <u>Privacy</u></span>
            </a>
            <button className="sync-btn" onClick={eraseAll}>
              <Icon name="x" size={14} />
              <span>Erase this device's data</span>
            </button>
          </> : <>
          {!connected && (
            <a className="source-status is-off" href={LOGIN_URL}>
              <span className="status-dot" />
              <span>Google disconnected · <u>Reconnect</u></span>
            </a>
          )}
          <button className="sync-btn" onClick={onSync} disabled={syncing || !connected}>
            <Icon name="sync" size={14} className={syncing ? "spin" : undefined} />
            <span>{syncing ? "Syncing…" : "Sync now"}</span>
            {lastSynced && !syncing && <span className="mono muted">{syncedAgo(lastSynced, now)}</span>}
          </button>
          </>}
        </div>
      </nav>

      <nav className="tabbar" aria-label="Main">
        {shown.filter((v) => primary.includes(v.id)).map((v) => (
          <button
            key={v.id}
            aria-current={view === v.id ? "page" : undefined}
            className={cx("tab", view === v.id && "is-active")}
            onClick={() => onNavigate(v.id)}
          >
            <Sticker page={v.id} />
            <span>{v.short ?? v.label}</span>
          </button>
        ))}
        <button className={cx("tab", !primary.includes(view) && "is-active")} popoverTarget="more-tools">
          <Icon name="more" size={20} />
          <span>More</span>
        </button>
        <div id="more-tools" ref={more} popover="auto" className="more-tools"
          onClick={event => { if ((event.target as HTMLElement).closest("button")) more.current?.hidePopover(); }}>
          <button onClick={onSearch}><Icon name="search" />Search</button>
          {shown.filter(v => !primary.includes(v.id)).map(v => (
            <button key={v.id} aria-current={view === v.id ? "page" : undefined} onClick={() => onNavigate(v.id)}>
              <Sticker page={v.id} />{v.label}{v.id === "focus" && focusPill ? " · " + focusPill : ""}
            </button>
          ))}
          {LOCAL && <a href="/privacy"><Icon name="shield" />Privacy</a>}
          {LOCAL ? <button onClick={eraseAll}><Icon name="x" />Erase this device's data</button>
            : connected ? <button disabled={syncing} onClick={onSync}><Icon name="sync" />{syncing ? "Syncing…" : "Sync now"}</button>
            : <a href={LOGIN_URL}><Icon name="sync" />Reconnect Google</a>}
          {account && <button onClick={onAccount}><Icon name="shield" />Account & privacy</button>}
          {account && <button onClick={onSignOut}><Icon name="person" />Sign out</button>}
        </div>
      </nav>
    </>
  );
}
