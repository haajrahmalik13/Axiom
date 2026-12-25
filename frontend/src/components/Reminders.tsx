import { LOCAL } from "../lib/mode";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api";
import { addDays, formatTime, todayISO } from "../lib/time";
import { defaults, dueReminders, nextReminders, planReminders, type Preferences, type Reminder } from "../lib/reminders";
import { clearReminders, isAppleApp, notifyBrowser, permission, schedule, testAlert } from "../lib/notificationDevice";
import type { GoogleEvent } from "../lib/gcal";
import type { Item } from "../types";
import { Icon } from "./Icon";
import "../styles/reminders.css";

interface Props {
  account: string;
  items: Item[];
  open: boolean;
  close: () => void;
  onSelect: (r: Reminder) => void;
}

function read(key: string): Preferences {
  try { return { ...defaults, ...JSON.parse(localStorage.getItem(key) ?? "{}") }; }
  catch { return defaults; }
}

export function Reminders({ account, items, open, close, onSelect }: Props) {
  const key = "axiom:alerts:" + account;
  const dialog = useRef<HTMLDialogElement>(null);
  const [prefs, setPrefs] = useState(() => read(key));
  const [status, setStatus] = useState("checking");
  const [error, setError] = useState("");
  const [tested, setTested] = useState(false);
  const [google, setGoogle] = useState<GoogleEvent[]>([]);
  const [unavailable, setUnavailable] = useState(false);
  const [tick, setTick] = useState(0);
  const select = useRef(onSelect);
  select.current = onSelect;
  const native = isAppleApp();
  const enabled = prefs.enabled && status === "granted";
  const plans = useMemo(() => planReminders(items, google, prefs), [items, google, prefs]);
  const next = nextReminders(plans, Date.now())[0];
  const failed = () => setError("Couldn’t set reminders here. Check notification permissions and try again.");

  function update(change: Partial<Preferences>) {
    const settings = { ...prefs, ...change };
    try { localStorage.setItem(key, JSON.stringify(settings)); }
    catch { setError("Allow device storage to save your settings."); return; }
    setPrefs(settings);
    setError("");
    setTested(false);
  }
  async function enable() {
    try {
      const value = await permission(true);
      setStatus(value);
      if (value === "granted") update({ enabled: true });
    } catch { failed(); }
  }
  useEffect(() => {
    const el = dialog.current!;
    if (open) el.showModal(); else el.close();
    permission().then(setStatus).catch(failed);
    setTested(false);
  }, [open]);

  useEffect(() => {
    const refresh = () => {
      if (document.hidden) return;
      setTick(n => n + 1);
      permission().then(setStatus).catch(failed);
    };
    const changed = (e: StorageEvent) => { if (e.key === key || !e.key) setPrefs(read(key)); };
    const timer = window.setInterval(refresh, 15 * 60_000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("storage", changed);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("storage", changed);
    };
  }, [key]);

  useEffect(() => {
    if (LOCAL || !enabled || !prefs.google) { setGoogle([]); setUnavailable(false); return; }
    let live = true;
    const today = todayISO();
    api.googleCalendar(today, addDays(today, 30), -new Date().getTimezoneOffset()).then(result => {
      if (!live) return;
      setUnavailable(result.status !== "ok");
      setGoogle(result.status === "ok" ? result.events : []);
    }).catch(() => { if (live) setUnavailable(true); });
    return () => { live = false; };
  }, [enabled, prefs.google, tick]);

  useEffect(() => {
    if (status === "checking") return;
    if (!enabled) { clearReminders().catch(failed); return; }
    if (native) {
      schedule(nextReminders(plans, Date.now()))?.catch(failed);
      return;
    }
    function check() {
      for (const alert of dueReminders(plans, Date.now())) {
        notifyBrowser(alert, key + ":recent", r => select.current(r)).catch(failed);
      }
    }
    check();
    const timer = window.setInterval(check, 15_000);
    return () => clearInterval(timer);
  }, [enabled, plans, native, key, status, tick]);

  return <dialog className="reminder-dialog" ref={dialog} aria-labelledby="alerts-heading" onClose={close}>
    <div className="alerts-panel">
      <header><Icon name="bell" size={25}/><h2 id="alerts-heading">Reminders</h2>
        <button className="icon-btn" onClick={close} aria-label="Close reminders"><Icon name="x" /></button>
      </header>
      <p>{native ? "Your device can deliver the next 48 alerts even after you close PETHS Bulletin. Reopen and sync to pick up changes."
        : "Get notifications on this computer while PETHS Bulletin is open. Use the Apple app for reminders after closing."}</p>
      <label>Timed events
        <select value={prefs.lead} onChange={e => update({ lead: Number(e.target.value) })}>
          {[0,5,10,15,30,60].map(n => <option key={n} value={n}>{n === 0 ? "At start" : n + " min before"}</option>)}
        </select>
      </label>
      <label>Day before a deadline
        <select value={prefs.deadlineHour} onChange={e => update({ deadlineHour: Number(e.target.value) })}>
          {[8,12,16,17,18,19,20,21].map(h => <option key={h} value={h}>{formatTime(h * 60)}</option>)}
        </select>
      </label>
      <p>All-day events get an 8 AM alert. Times follow this device.</p>
      {!LOCAL && <label>Include Google Calendar <input type="checkbox" checked={prefs.google} onChange={e => update({ google: e.target.checked })}/></label>}
      <label>Show titles on the lock screen <input type="checkbox" checked={prefs.titles} onChange={e => update({ titles: e.target.checked })}/></label>
      {!LOCAL && prefs.google && <p>Includes all connected calendars for 30 days. Turn off overlapping Google alerts to avoid duplicates.</p>}
      {unavailable && <p role="status">Google Calendar couldn’t refresh. Check the connection in Calendar.</p>}
      {enabled && <p className="alerts-next">{next ? "Next alert · " + new Date(next.at).toLocaleString([], {weekday:"short",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}) : "On · No upcoming alerts"}</p>}
      {status === "unsupported" ? <p role="status">This browser can’t send alerts here. Use HTTPS on desktop or the Apple app.</p> :
        status === "denied" ? <p role="status">Notifications are blocked. Allow them in system or site settings, then reopen this panel.</p> :
        enabled ? <div className="alerts-buttons">
          <button className="btn btn-primary" onClick={() => testAlert().then(() => setTested(true)).catch(failed)}>Test alert</button>
          <button className="btn" onClick={() => update({ enabled: false })}>Turn off</button>
        </div> : <button disabled={status === "checking"} className="btn btn-primary" onClick={enable}>Enable on this device</button>}
      {tested && <p role="status">Test requested. Check your notification centre.</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  </dialog>;
}
