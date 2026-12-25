import { LOCAL } from "./lib/mode";
import { STORE_KEY } from "./lib/localServer";
import "./styles/preview.css";
import type { SkyLight } from "./lib/daylight";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, ServerUnreachable, summarizeSync, type Account } from "./api";
import type { FocusSessionLog, FocusSummary, Item, Proposal, ReconcileAction, Status, StudyBlock, TaskInput } from "./types";
import { fromISO, todayISO } from "./lib/time";
import { isNoise } from "./lib/present";
import { isActive, workload } from "./lib/reasons";
import { VIEWS, pathFor, spaceFromPath, viewFromPath, type View } from "./lib/routes";
import { buildSpaces } from "./lib/spaces";
import { Sidebar } from "./components/Sidebar";
import { Inspector } from "./components/Inspector";
import { PipPal } from "./components/PipPal";
import { DisplaySettings } from "./components/DisplaySettings";
import { CommandPalette } from "./components/CommandPalette";
import { Composer, type ComposerStart } from "./components/Composer";
import { ServerDown, Splash, Toast, type ToastState } from "./components/ui";
import { Landing } from "./views/Landing";
import { Intro, SchoolBackdrop } from "./components/Intro";
import { AccountDialog } from "./components/AccountDialog";
import { Reminders } from "./components/Reminders";
import { clearReminders, isAppleApp } from "./lib/notificationDevice";
// Pages load when opened. Their styles stay here so the cascade order never changes.
import "./styles/voice.css";
import type { Place } from "./lib/school";
import { Today } from "./views/Today";
import { Inbox, inboxList, type InboxFilters } from "./views/Inbox";
import "./styles/calendar.css";
import "./styles/discover.css";
import "./styles/trudeau.css";
import { Reconcile } from "./views/Reconcile";
import { Spaces } from "./views/Spaces";
import "./styles/game.css";
import * as focus from "./lib/focus";
import { chime } from "./lib/chime";
import { savedMessage } from "./lib/reconcile";
import { SEASON_START, XP, focusXp, levelFor, progress, sweptDay, taskXp, type DayTally } from "./lib/xp";
import { Celebrate, celebrate } from "./components/Celebrate";
import { HolidayParty } from "./components/HolidayFx";
import { refreshHoliday } from "./lib/holidays";

const pages = {
  Study: () => import("./views/Study"),
  SchoolMap: () => import("./views/SchoolMap"),
  Calendar: () => import("./views/Calendar"),
  Focus: () => import("./views/Focus"),
  Recap: () => import("./views/Recap"),
  Horizon: () => import("./views/Horizon"),
  SchoolInfo: () => import("./views/SchoolInfo"),
  Voice: () => import("./views/Voice"),
};
const Study = lazy(() => pages.Study().then(m => ({ default: m.Study })));
const SchoolMap = lazy(() => pages.SchoolMap().then(m => ({ default: m.SchoolMap })));
const Calendar = lazy(() => pages.Calendar().then(m => ({ default: m.Calendar })));
const Focus = lazy(() => pages.Focus().then(m => ({ default: m.Focus })));
const Recap = lazy(() => pages.Recap().then(m => ({ default: m.Recap })));
const Horizon = lazy(() => pages.Horizon().then(m => ({ default: m.Horizon })));
const SchoolInfo = lazy(() => pages.SchoolInfo().then(m => ({ default: m.SchoolInfo })));
const Voice = lazy(() => pages.Voice().then(m => ({ default: m.Voice })));

export default function App() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [deciding, setDeciding] = useState<string | null>(null);
  const [connected, setConnected] = useState<boolean | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const [sky, previewSky] = useState<SkyLight>();
  const [accountOpen, setAccountOpen] = useState(false);
  const [displayOpen, setDisplayOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [signedOut, setSignedOut] = useState(false);
  const [name, setName] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [historyError, setHistoryError] = useState(false);
  const [syncProblem, setSyncProblem] = useState("Showing saved items. Sync to check for updates.");
  const [serverDown, setServerDown] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [lastSynced, setLastSynced] = useState<number | null>(null);
  const [view, setView] = useState<View>(() => viewFromPath(window.location.pathname));
  const [spaceId, setSpaceId] = useState<string | null>(() => spaceFromPath(window.location.pathname));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mapTarget, setMapTarget] = useState<Place>();
  const [calendarDate, setCalendarDate] = useState<string | undefined>(() => {
    const day = new URLSearchParams(window.location.search).get("day");
    return day && /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)) ? day : undefined;
  });
  const [studyCourse, setStudyCourse] = useState<string>();
  const [openId, setOpenId] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [composer, setComposer] = useState<ComposerStart | null>(null);
  const [timer, setTimer] = useState<focus.Timer>(() => focus.fresh());
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [focusStats, setFocusStats] = useState<FocusSummary | null>(null);
  const [sessions, setSessions] = useState<FocusSessionLog[]>([]);
  const sessionsRef = useRef(sessions);
  sessionsRef.current = sessions;
  const xpRef = useRef(0);
  const dayRef = useRef<DayTally>({ tasks: 0, minutes: 0, sessions: 0 });
  const [toast, setToast] = useState<ToastState | null>(null);
  const [welcome, setWelcome] = useState(false);
  const [inboxFilters, setInboxFilters] = useState<InboxFilters>({ tab: "active", source: "all", query: "" });
  const [today, setToday] = useState(todayISO);
  useEffect(() => {
    const refresh = () => { setToday(todayISO()); setNowMs(Date.now()); };
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  const clearToast = useCallback(() => setToast(null), []);
  const workspace = useRef<HTMLElement>(null);

  const load = useCallback(async () => {
    try {
      const [loaded, found] = await Promise.all([api.items(), api.proposals().catch(() => [])]);
      setLoadFailed(false);
      setItems(loaded);
      setProposals(found);
    } catch (error) {
      if (error instanceof ServerUnreachable) setServerDown(true);
      else setLoadFailed(true);
      return false;
    }
    return true;
  }, []);

  useEffect(() => {
    if (!LOCAL) return;
    function changed(e: StorageEvent) {
      if (e.key !== STORE_KEY && e.key !== null) return;
      if (e.newValue === null) { window.location.reload(); return; }
      void load();
      setFocusStats(null);
      api.focusSessions(SEASON_START).then(setSessions).catch(() => setLoadFailed(true));
    }
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [load]);

  const runSync = useCallback(async (firstTime = false) => {
    setSyncing(true);
    try {
      const result = await api.sync();
      if (!await load()) return;
      setLastSynced(Date.now());
      const { added, failed, blocked, notSaved } = summarizeSync(result);
      const unavailable = [...blocked, ...failed];
      setSyncProblem(unavailable.length ? "Couldn’t refresh " + unavailable.join(", ") + ". Saved items may be out of date." : "");
      const skipped = notSaved ? ` · ${notSaved} personal or junk ${notSaved === 1 ? "email" : "emails"} not saved` : "";
      if (blocked.length) setToast({ message: SCHOOL_BLOCKED });
      else if (failed.length) setToast({ message: `Couldn't reach ${failed.join(" and ")}. Everything else is up to date.` });
      else if (firstTime) setWelcome(true);
      else setToast({ message: (added ? `${added} new ${added === 1 ? "item" : "items"}` : "You're up to date") + skipped });
    } catch (error) {
      setSyncProblem("Sync failed. Saved items may be out of date.");
      setToast({ message: error instanceof Error ? error.message : "Sync failed" });
    } finally {
      setSyncing(false);
    }
  }, [load]);

  // First load, and the return trip from Google sign-in.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      try {
        const status = await api.authStatus();
        if (!status.signed_in) {
          void clearReminders().catch(() => {});
          setSignedOut(true);
          const params = new URLSearchParams(window.location.search);
          const toast = signedOutMessage(params);
          if (toast) setToast({ message: toast });
          return;
        }
        setConnected(status.google_connected);
        setAccount(status.user ?? null);
        if (LOCAL || status.user) setTimer(focus.load(status.user?.email) ?? focus.fresh());
        const profile = await api.profile().catch(() => null);
        if (profile?.name) setName(profile.name);
      } catch {
        setServerDown(true);
        return;
      }
      await load();

      const params = new URLSearchParams(window.location.search);
      const linked = params.get("item");
      if (linked) {
        setSelectedId(linked);
        setOpenId(linked);
      }
      if (import.meta.env.DEV && params.has("palette")) setPaletteOpen(true); // for screenshots
      if (!LOCAL && params.has("connected")) runSync(true);
      if (params.has("auth_error")) setToast({ message: authErrorMessage(params.get("auth_error")) });
    })();
  }, [load, runSync]);

  // Keep the address bar in step: /inbox, /calendar, ... and ?item=<id> for the open item.
  useEffect(() => {
    if (items === null) return;
    const url = pathFor(view, spaceId) + (openId ? `?item=${encodeURIComponent(openId)}` : "");
    if (window.location.pathname + window.location.search !== url) window.history.replaceState(null, "", url);
  }, [view, spaceId, openId, items]);

  useEffect(() => {
    const onPop = () => {
      setCalendarDate(undefined);
      setStudyCourse(undefined);
      setMapTarget(undefined);
      setView(viewFromPath(window.location.pathname));
      setSpaceId(spaceFromPath(window.location.pathname));
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const navigate = useCallback((next: View, space: string | null = null) => {
    if (!VIEWS.some((v) => v.id === next)) next = "today"; // hidden in the no-sign-in version
    setCalendarDate(undefined);
    setStudyCourse(undefined);
    setMapTarget(undefined);
    setView(next);
    setSpaceId(space);
    setSelectedId(null);
    window.history.pushState(null, "", pathFor(next, space));
    workspace.current?.scrollTo({ top: 0 });
  }, []);

  function showMap(destination?: Place) {
    setOpenId(null);
    navigate("map");
    setMapTarget(destination);
  }

  function showCalendar(date?: string) {
    navigate("calendar");
    setCalendarDate(date);
  }

  function showStudy(course: string) {
    setOpenId(null);
    navigate("study");
    setStudyCourse(course);
  }

  // Study Hub's test plan: several study sessions at once, after the student asks.
  const addTasks = useCallback(async (inputs: TaskInput[]) => {
    try {
      const saved = await Promise.all(inputs.map((input) => api.addTask(input)));
      setItems((current) => [...(current ?? []), ...saved]);
      setToast({ message: `Added ${saved.length} study ${saved.length === 1 ? "session" : "sessions"} to your schedule` });
    } catch {
      setToast({ message: "Couldn't add those. Check the server and try again." });
    }
  }, []);

  const saveStudyPlan = useCallback(async (blocks: StudyBlock[]) => {
    const saved = await api.saveStudyPlan(blocks);
    const ids = new Set(saved.map(item => item.id));
    setItems(current => [...(current ?? []).filter(item => !ids.has(item.id)), ...saved]);
    setToast({ message: `${saved.length} study ${saved.length === 1 ? "session" : "sessions"} on your calendar` });
  }, []);

  const openItem = useCallback((id: string) => {
    setSelectedId(id);
    setOpenId(id);
  }, []);

  const saveTask = useCallback(async (input: TaskInput, editing?: Item) => {
    const saved = editing ? await api.editTask(editing.id, input) : await api.addTask(input);
    setItems((current) => editing
      ? current?.map((item) => (item.id === saved.id ? saved : item)) ?? null
      : [...(current ?? []), saved]);
    const day = fromISO(input.date).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
    setToast({ message: editing ? "Saved" : `Added to ${day}` });
  }, []);

  const deleteItem = useCallback(async (item: Item) => {
    setItems((current) => current?.filter((i) => i.id !== item.id) ?? null);
    setOpenId(null);
    try {
      await api.deleteItem(item.id);
      setToast({ message: `Deleted "${item.title}"` });
    } catch {
      setItems((current) => (current ? [...current, item] : current));
      setToast({ message: "Couldn't delete it. Try again." });
    }
  }, []);

  // Focus timer: saved on every change, ticking only while it runs.
  useEffect(() => {
    if (connected === null || (!LOCAL && !account)) return;
    try { focus.save(timer, account?.email); }
    catch { setToast({ message: "Can’t save the timer. Check browser storage." }); }
  }, [timer, account, connected]);
  useEffect(() => {
    if (!focus.running(timer)) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [timer]);

  const recordFocus = useCallback(async (finished: focus.Finished | null, at = Date.now()) => {
    if (!finished) return;
    try {
      const day = todayISO(new Date(at));
      const result = await api.finishFocus(day, finished.minutes, finished.itemId);
      setFocusStats(day === todayISO() ? result : null);
      const firstToday = !sessionsRef.current.some((s) => s.day === day);
      const xpBefore = xpRef.current;
      setSessions((current) => [...current, { day, minutes: finished.minutes, item_id: finished.itemId ?? null, finished_at: new Date(at).toISOString() }]);
      const t = dayRef.current;
      const sweep = sweepBonus(t, { ...t, minutes: t.minutes + finished.minutes, sessions: t.sessions + 1 });
      const gained = focusXp(finished.minutes, firstToday) + sweep;
      celebrate({ xp: gained, label: sweep ? "Daily sweep!" : `${finished.minutes} min focus`, level: levelUp(xpBefore, gained) });
      setToast({ message: "Break time!" });
    } catch {
      setToast({ message: LOCAL ? "Couldn’t save that session. Check site storage." : "Couldn’t save that session. Check your connection." });
    }
  }, []);

  // A phase ending (even one that ended while the tab was closed) moves the timer on.
  useEffect(() => {
    if (items === null) return; // wait until signed in and loaded, so the session can be saved
    const { timer: next, finished } = focus.tick(timer, nowMs);
    if (next === timer) return;
    setTimer(next);
    chime();
    recordFocus(finished, timer.endsAt ?? nowMs);
  }, [nowMs, timer, items, recordFocus]);

  useEffect(() => {
    let live = true;
    if (items !== null && focusStats === null) api.focusSummary(today).then(result => { if (live) setFocusStats(result); }).catch(() => null);
    return () => { live = false; };
  }, [items, focusStats, today]);

  useEffect(() => setFocusStats(null), [today]);

  // Once the first page is up, fetch the everyday pages so switching stays instant.
  useEffect(() => {
    if (items === null) return;
    const id = window.setTimeout(() => {
      for (const page of [pages.Calendar, pages.Study, pages.Focus, pages.Recap, pages.Horizon, pages.SchoolInfo]) page().catch(() => null);
    }, 2500);
    return () => window.clearTimeout(id);
  }, [items === null]);

  // XP, levels and streaks, worked out from finished tasks and focus sessions.
  const loadedItems = items !== null;
  useEffect(() => {
    if (loadedItems) api.focusSessions(SEASON_START).then(setSessions).catch(() => setHistoryError(true));
  }, [loadedItems]);
  const prog = useMemo(() => progress(items ?? [], sessions, today), [items, sessions, today]);
  xpRef.current = prog.xp;
  dayRef.current = prog.day;

  useEffect(() => {
    document.title = focus.running(timer)
      ? `${focus.clock(focus.remaining(timer, nowMs))} · ${timer.phase === "focus" ? "Focus" : "Break"} · PETHS Bulletin`
      : "PETHS Bulletin";
  }, [timer, nowMs]);

  const focusOn = useCallback((itemId: string) => {
    setTimer((t) => (focus.running(t) || t.left !== t.length ? t : { ...t, itemId }));
    setOpenId(null);
    navigate("focus");
  }, [navigate]);

  const signOut = useCallback(async () => {
    try { if (account) localStorage.removeItem("axiom:alerts:" + account.email); } catch { /* storage disabled */ }
    await clearReminders().catch(() => {});
    await api.signOut().catch(() => null);
    window.location.assign("/"); // a fresh page, so nothing of this account stays in memory
  }, [account]);

  // The day can change (or the sun go down) while the app is open.
  useEffect(() => {
    refreshHoliday();
    const timer = window.setInterval(refreshHoliday, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const celebrated = useRef(new Set<string>());
  const setStatus = useCallback(async (id: string, status: Status) => {
    const original = items?.find(item => item.id === id);
    const previous = original?.status ?? "open";
    const xpBefore = xpRef.current;
    const doneOn = status === "done" ? todayISO() : undefined;
    setItems((current) => current?.map((item) => (item.id === id ? { ...item, status, done_on: doneOn } : item)) ?? null);
    if (status !== "open") setOpenId((current) => (current === id ? null : current));
    try {
      await api.setStatus(id, status, todayISO());
      if (status === "done" && previous !== "done" && !celebrated.current.has(id)) {
        celebrated.current.add(id);
        const t = dayRef.current;
        const gained = taskXp() + sweepBonus(t, { ...t, tasks: t.tasks + 1 });
        celebrate({ xp: gained, label: gained > taskXp() ? "Daily sweep!" : "Done!", level: levelUp(xpBefore, gained) });
      }
      if (status !== "open") {
        setToast({
          message: status === "done" ? "Nice, that's off your list" : "Dismissed",
          action: { label: "Undo", run: () => setStatus(id, previous) },
        });
      }
    } catch {
      setItems((current) => current?.map((item) => (item.id === id ? { ...item, status: previous, done_on: original?.done_on } : item)) ?? null);
      setToast({ message: LOCAL ? "Couldn’t save that. Check browser storage." : "Couldn’t save that. Try again." });
    }
  }, [items]);

  const undoDecision = useCallback(async (decisionId: string) => {
    try {
      await api.undoDecision(decisionId);
      await load();
      setToast({ message: "Change undone" });
    } catch {
      setToast({ message: "Couldn't undo that. Is the server running?" });
    }
  }, [load]);

  const decide = useCallback(async (proposal: Proposal, action: ReconcileAction) => {
    setDeciding(proposal.id);
    try {
      await api.decide(proposal.id, action);
      await load();
      setToast({ message: savedMessage(proposal, action), action: { label: "Undo", run: () => undoDecision(proposal.id) } });
    } catch (error) {
      setToast({ message: error instanceof Error ? error.message : "Couldn't save that" });
    } finally {
      setDeciding(null);
    }
  }, [load, undoDecision]);

  const all = useMemo(() => items ?? [], [items]);
  const counts = useMemo(() => {
    const [day] = workload(all, today, 1);
    return {
      today: new Set([...day.deadlines, ...day.events].map((i) => i.id)).size,
      inbox: all.filter((item) => isActive(item) && item.source !== "me").length,
      reconcile: proposals.length,
    };
  }, [all, today, proposals]);

  const spaces = useMemo(() => buildSpaces(all, today), [all, today]);
  const openSpace = useCallback((id: string | null) => navigate("spaces", id), [navigate]);

  // j/k move through the Inbox list.
  const order = useMemo(() => (view === "inbox" ? inboxList(all, inboxFilters) : []), [view, all, inboxFilters]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (document.querySelector("dialog[open]")) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((open) => !open);
        return;
      }
      const target = event.target as HTMLElement;
      if (view === "study" && document.querySelector(".study-layout.in-session")) return;
      if (paletteOpen || composer || target.closest("input, textarea, select") || event.metaKey || event.ctrlKey || event.altKey) return;

      const index = order.findIndex((item) => item.id === selectedId);
      const move = (step: number) => {
        const next = order[Math.min(Math.max(index + step, 0), order.length - 1)];
        if (!next) return;
        setSelectedId(next.id);
        document.getElementById(`item-${next.id}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
        if (openId) setOpenId(next.id);
      };
      const current = openId ?? selectedId;
      const shortcut = VIEWS.find((v) => v.key === event.key);

      if (shortcut) { navigate(shortcut.id); return; }
      switch (event.key) {
        case "/": event.preventDefault(); setPaletteOpen(true); break;
        case "n": event.preventDefault(); setComposer({ date: today }); break;
        case "j": case "ArrowDown": if (order.length) { event.preventDefault(); move(index < 0 ? 0 : 1); } break;
        case "k": case "ArrowUp": if (order.length) { event.preventDefault(); move(index < 0 ? 0 : -1); } break;
        case "Enter": if (selectedId && !openId) setOpenId(selectedId); break;
        case "Escape": setOpenId(null); break;
        case "e": if (current) setStatus(current, "done"); break;
        case "x": if (current) setStatus(current, "dismissed"); break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [order, selectedId, openId, paletteOpen, composer, today, navigate, setStatus]);

  if (import.meta.env.DEV && new URLSearchParams(window.location.search).has("landing")) return <Landing />;
  if (loadFailed) return <main className="view">
    <h1>Couldn’t load your planner</h1>
    <p role="alert">{LOCAL ? "Check that this browser allows site storage. If saved data is damaged, keep a copy before clearing it." : "Check your connection and try again."}</p>
    <button className="btn" onClick={() => window.location.reload()}>Retry</button> <a href="/privacy">Privacy</a>
  </main>;
  if (serverDown) return <ServerDown />;
  if (signedOut) return <><Landing native={isAppleApp()} /><Toast toast={toast} onDone={clearToast} /></>;
  // The welcome at the school doors plays only once signed in. It sits first
  // in both returns below, so it keeps playing while the app finishes loading.
  const doors = connected !== null && <Intro name={name || account?.name} />;
  if (items === null || connected === null) return <>{doors}<Splash /></>;

  const syncNotice = syncing ? "Refreshing school sources…" : syncProblem ||
    (lastSynced && nowMs - lastSynced > 3600000 ? "Showing older results. Sync to refresh." : "");
  const shared = { items: all, today, selectedId, onOpen: openItem };

  return (
    <>
    {doors}
    <div className="app" data-preview={LOCAL || undefined} data-section={view}>
      {view !== "today" && <SchoolBackdrop light={sky ?? "evening"} />}
      <Sidebar
        view={view}
        counts={counts}
        connected={connected}
        account={account}
        focusPill={focus.running(timer) && view !== "focus"
          ? `${timer.phase === "focus" ? "Focus" : "Break"} · ${focus.clock(focus.remaining(timer, nowMs))}` : null}
        onSignOut={signOut}
        onAccount={() => setAccountOpen(true)}
        syncing={syncing}
        lastSynced={lastSynced}
        onNavigate={navigate}
        spaces={spaces}
        spaceId={view === "spaces" ? spaceId : null}
        onSpace={openSpace}
        onSync={() => runSync()}
        onSearch={() => setPaletteOpen(true)}
        onDisplay={() => setDisplayOpen(true)}
      />

      <main className="workspace" ref={workspace}>
        {LOCAL ? <details className="preview-notice">
          <summary>Student project · Public preview · Saved in this browser</summary>
          <p>School accounts and live feeds are off. Anyone using this browser profile can see your planner. <a href="/privacy">Privacy &amp; deletion</a></p>
          <p>A student project. Not made or approved by Pierre Elliott Trudeau HS or YRDSB.</p>
        </details> : syncNotice && ["spaces", "inbox", "horizon", "study", "reconcile"].includes(view) &&
          <div role="status" className="preview-notice">{syncNotice}</div>}
        {historyError && <p role="status" className="preview-notice">Couldn’t load focus history. XP may be incomplete. Reload to retry.</p>}
        <Suspense fallback={<div className="view" role="status">Loading…</div>}>
        {view === "today" && (
          <Today syncNotice={syncNotice} onSavePlan={saveStudyPlan} sky={sky} previewSky={previewSky} progress={prog} lastSynced={lastSynced} onDirections={showMap} onCalendar={showCalendar} onStudy={showStudy}
            {...shared}
            name={name}
            welcome={welcome ? { read: all.length, filtered: all.filter(isNoise).length } : null}
            onDismissWelcome={() => setWelcome(false)}
            onNavigate={navigate}
            onSpace={openSpace}
            onStatus={setStatus}
            onAdd={setComposer}
            onFocus={focusOn}
            proposals={proposals}
            deciding={deciding}
            onDecide={decide}
            onReviewFiltered={() => { setInboxFilters({ tab: "filtered", source: "all", query: "" }); navigate("inbox"); }}
          />
        )}
        {view === "inbox" && <Inbox {...shared} filters={inboxFilters} onFilters={setInboxFilters} />}
        {view === "spaces" && <Spaces onNavigate={navigate} onCalendar={showCalendar} onStudy={showStudy} onDirections={showMap} {...shared} spaces={spaces} spaceId={spaceId} onSpace={openSpace} />}
        {view === "map" && <Suspense fallback={<p role="status">Loading school map…</p>}><SchoolMap key={mapTarget?.id} destination={mapTarget} account={account?.email} /></Suspense>}
        {view === "calendar" && <Calendar key={calendarDate} {...shared} initialDate={calendarDate} onStatus={setStatus} onReminders={() => setAlertsOpen(true)}
          onDirections={showMap} onStudy={showStudy} onAdd={(date) => setComposer({ date })} />}
        {view === "focus" && (
          <Focus items={all} today={today} timer={timer} now={nowMs} stats={focusStats} onOpen={openItem}
            onStart={() => { const at = Date.now(); setNowMs(at); setTimer((t) => focus.start(t, at)); }}
            onPause={() => setTimer((t) => focus.pause(t, Date.now()))}
            onFinishEarly={() => { const { timer: next, finished } = focus.finishEarly(timer, Date.now()); setNowMs(Date.now()); setTimer(next); recordFocus(finished); }}
            onChange={setTimer} />
        )}
        {view === "study" && <Suspense fallback={<div className="view" role="status">Opening Study Hub…</div>}>
          <Study key={studyCourse} {...shared} clock={{timer, now: nowMs, onChange: t => { setNowMs(Date.now()); setTimer(t); }}} initialCourse={studyCourse} onFocus={focusOn} onAddTasks={addTasks} />
        </Suspense>}
        {view === "voice" && <Voice today={today} />}
        {view === "school" && <SchoolInfo today={today} onMap={() => navigate("map")} />}
        {view === "recap" && <Recap onCalendar={showCalendar} {...shared} progress={prog} onSpace={openSpace} onFocusPage={() => navigate("focus")} />}
        {view === "horizon" && <Horizon {...shared} account={account?.email} onCalendar={showCalendar} onDirections={showMap} onAdd={setComposer} />}
        {view === "reconcile" && <Reconcile today={today} proposals={proposals} busyId={deciding} onDecide={decide} onOpen={openItem} />}
        </Suspense>
      </main>

      <Inspector account={account?.email} onDirections={showMap} onStudy={showStudy}
        item={all.find((item) => item.id === openId) ?? null}
        today={today}
        onClose={() => setOpenId(null)}
        onStatus={setStatus}
        items={all}
        onOpen={openItem}
        onUndoDecision={undoDecision}
        onEdit={(item) => setComposer({ date: today, editing: item })}
        onFocus={focusOn}
        onDelete={deleteItem}
        onSpace={(id) => { setOpenId(null); openSpace(id); }}
      />
      <PipPal items={all} today={today} timer={timer} now={nowMs} onOpen={openItem}
        onStartFocus={() => { const at = Date.now(); setNowMs(at); setTimer((t) => focus.start(t, at)); }}
        onPause={() => setTimer((t) => focus.pause(t, Date.now()))}
        onFocusPage={() => navigate("focus")} />
      <CommandPalette
        onDirections={showMap}
        open={paletteOpen}
        items={all}
        today={today}
        connected={connected}
        onClose={() => setPaletteOpen(false)}
        onNavigate={navigate}
        onOpenItem={openItem}
        onSync={() => runSync()}
        onSignOut={signOut}
        onAdd={() => setComposer({ date: today })}
        spaces={spaces}
        onSpace={openSpace}
      />
      <Composer start={composer} onClose={() => setComposer(null)} onSave={saveTask} />
      {(LOCAL || account) && <Reminders key={account?.email ?? "public"} account={account?.email ?? "public"} items={all} open={alertsOpen} close={() => setAlertsOpen(false)}
        onSelect={r => { setAlertsOpen(false); if (r.item) openItem(r.item); else showCalendar(r.day); }}/>}
      {account && <AccountDialog account={account} open={accountOpen} onClose={() => setAccountOpen(false)} onSignOut={signOut}
        onReminders={() => { setAccountOpen(false); setAlertsOpen(true); }}/>}
      <DisplaySettings open={displayOpen} onClose={() => setDisplayOpen(false)} />
      <Toast toast={toast} onDone={clearToast} />
      <Celebrate />
      <HolidayParty />
    </div>
    </>
  );
}

/** Why the visitor is looking at the sign-in page, if there's something to say. */
function signedOutMessage(params: URLSearchParams): string | null {
  if (params.has("deleted")) return "Your PETHS Bulletin data is deleted and Google access is cancelled.";
  const error = params.get("auth_error");
  return error ? authErrorMessage(error) : null;
}

const SCHOOL_BLOCKED = "Your school's Google admin hasn't approved PETHS Bulletin, so Google blocked it. "
  + "That's the school's decision: please don't use a personal account or another way around it.";

/** What to tell the student when Google sign-in comes back with an error. */
function authErrorMessage(error: string | null): string {
  if (error === "not_invited") return "PETHS Bulletin is in a small invite-only pilot, and this Google account isn't on the list yet.";
  if (error === "school_blocked") return SCHOOL_BLOCKED;
  if (error === "access_denied") return "Google didn't give PETHS Bulletin access, so nothing was saved. If your school blocks the app, that's expected.";
  return "Google sign-in didn't finish. Try again when you're ready.";
}

/** The new level, if gaining `gained` XP on top of `xp` crosses into one. */
/** The sweep bonus, when this step clears the last of today's quests. */
function sweepBonus(before: DayTally, after: DayTally) {
  return !sweptDay(before) && sweptDay(after) ? XP.sweep : 0;
}

function levelUp(xp: number, gained: number) {
  const after = levelFor(xp + gained);
  return after.level > levelFor(xp).level ? after : undefined;
}
