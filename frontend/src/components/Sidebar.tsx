import { useEffect, useState } from "react";
import { LOGIN_URL, type Account } from "../api";
import { VIEWS, pathFor, type View } from "../lib/routes";
import type { Space } from "../lib/spaces";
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
  syncing: boolean;
  lastSynced: number | null;
  onNavigate: (view: View) => void;
  spaces: Space[];
  spaceId: string | null;
  onSpace: (id: string | null) => void;
  onSync: () => void;
  onSearch: () => void;
}

export function Sidebar({ view, counts, connected, account, focusPill, onSignOut, syncing, lastSynced, onNavigate, spaces, spaceId, onSpace, onSync, onSearch }: Props) {
  const now = useNow(30_000);
  return (
    <>
      <nav className="sidebar" aria-label="Main">
        <div className="sidebar-brand"><Wordmark size={26} /></div>

        <button className="search-trigger" onClick={onSearch}>
          <Icon name="search" size={15} />
          <span>Search</span>
          <kbd>⌘K</kbd>
        </button>

        <div className="nav-label">Workspace</div>
        <ul className="nav">
          {VIEWS.map((v) => (
            <li key={v.id}>
              <a
                href={v.id === "today" ? "/" : `/${v.id}`}
                className={cx("nav-item", view === v.id && "is-active")}
                aria-current={view === v.id ? "page" : undefined}
                onClick={(event) => { event.preventDefault(); onNavigate(v.id); }}
              >
                <Icon name={v.icon} size={17} />
                <span>{v.label}</span>
                {counts[v.id] ? <span className="nav-count">{counts[v.id]}</span> : null}
              </a>
            </li>
          ))}
        </ul>

        {spaces.length > 0 && (
          <>
            <div className="nav-label">Spaces</div>
            <ul className="nav side-spaces">
              {spaces.map((s) => (
                <li key={s.id}>
                  <a
                    href={pathFor("spaces", s.id)}
                    className={cx("nav-item space-link", spaceId === s.id && "is-active")}
                    aria-current={spaceId === s.id ? "page" : undefined}
                    onClick={(event) => { event.preventDefault(); onSpace(s.id); }}
                    title={s.name}
                  >
                    <span className="space-dot" style={{ background: s.color }} />
                    <span className="space-name">{s.name}</span>
                    {s.upcoming.length > 0 && <span className="nav-count">{s.upcoming.length}</span>}
                  </a>
                </li>
              ))}
            </ul>
          </>
        )}

        <div className="sidebar-foot">
          {focusPill && (
            <button className="focus-pill" onClick={() => onNavigate("focus")}>
              <Icon name="timer" size={15} /><span className="mono">{focusPill}</span>
            </button>
          )}
          {account && (
            <div className="account">
              {account.picture
                ? <img className="avatar" src={account.picture} alt="" referrerPolicy="no-referrer" />
                : <span className="avatar">{(account.name ?? account.email).charAt(0).toUpperCase()}</span>}
              <span className="account-text">
                <span className="account-name">{account.name ?? "Signed in"}</span>
                <span className="account-email">{account.email}</span>
              </span>
              <button className="account-out" onClick={onSignOut} title="Sign out">Sign out</button>
            </div>
          )}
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
        </div>
      </nav>

      <nav className="tabbar" aria-label="Main">
        {VIEWS.filter((v) => v.phone !== false).map((v) => (
          <button
            key={v.id}
            className={cx("tab", view === v.id && "is-active")}
            onClick={() => onNavigate(v.id)}
          >
            <Icon name={v.icon} size={20} />
            <span>{v.short ?? v.label}</span>
          </button>
        ))}
        <button className="tab" onClick={onSearch}>
          <Icon name="search" size={20} />
          <span>Search</span>
        </button>
      </nav>
    </>
  );
}
