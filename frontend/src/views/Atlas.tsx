import { Component, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Item } from "../types";
import { Icon } from "../components/Icon";
import { Empty, ItemLine, cx } from "../components/ui";
import type { CameraCommand } from "../components/AtlasScene";
import { EFFORT, HEAVY_DAY, buildAtlas, type AtlasDay } from "../lib/atlas";
import { fromISO, shortDate } from "../lib/time";
import { timeRange } from "../lib/present";

// Three.js is large: load it only when someone opens Atlas.
const AtlasScene = lazy(() => import("../components/AtlasScene"));

interface Props {
  items: Item[];
  today: string;
  selectedId: string | null;
  openId: string | null;
  onOpen: (id: string) => void;
}

function webglAvailable(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return !!(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

const prefersReducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** If the 3D scene crashes, fall back to the 2D view instead of a blank page. */
class SceneBoundary extends Component<{ onError: () => void; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}

/** True while the window is wider than `min` pixels (the panel sits beside the scene). */
function useWide(min: number) {
  const [wide, setWide] = useState(() => window.innerWidth > min);
  useEffect(() => {
    const onResize = () => setWide(window.innerWidth > min);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [min]);
  return wide;
}

const fmtEffort = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export function Atlas({ items, today, selectedId, openId, onOpen }: Props) {
  const canUse3D = useMemo(webglAvailable, []);
  const [mode, setMode] = useState<"3d" | "2d">(() => (canUse3D ? "3d" : "2d"));
  const [weeks, setWeeks] = useState(4);
  const [quality, setQuality] = useState<"high" | "low">(() => (navigator.hardwareConcurrency <= 4 ? "low" : "high"));
  const [selectedDate, setSelectedDate] = useState<string>(today);
  const [panelOpen, setPanelOpen] = useState(true);
  const [sceneFailed, setSceneFailed] = useState(false);
  const [command, setCommand] = useState<CameraCommand>({ type: "fit", nonce: 0 });
  const frame = useRef<HTMLDivElement>(null);
  const reducedMotion = useMemo(prefersReducedMotion, []);
  const wide = useWide(1100);

  const days = useMemo(() => buildAtlas(items, today, weeks), [items, today, weeks]);
  const selected = days.find((d) => d.date === selectedDate) ?? null;
  const send = useCallback((type: CameraCommand["type"]) => setCommand((c) => ({ type, nonce: c.nonce + 1 })), []);

  // Re-frame when the number of weeks changes.
  useEffect(() => { send("fit"); }, [weeks, send]);

  const selectDay = useCallback((date: string) => { setSelectedDate(date); setPanelOpen(true); }, []);

  // Arrow keys walk across days (left/right) and weeks (up/down).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest("input, textarea, [role=dialog]") || event.metaKey || event.ctrlKey) return;
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
      if (step !== undefined) {
        event.preventDefault();
        const index = days.findIndex((d) => d.date === selectedDate);
        const next = days[Math.min(Math.max(index + step, 0), days.length - 1)];
        if (next) { selectDay(next.date); send("focus"); }
      } else if (event.key === "Enter" && selected?.markers[0] && !openId) {
        onOpen(selected.markers[0].item.id);
      } else if (event.key === "f") {
        send("fit");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [days, selectedDate, selected, openId, onOpen, selectDay, send]);

  const totals = useMemo(() => {
    const ahead = days.filter((d) => !d.isPast);
    const markers = ahead.flatMap((d) => d.markers.filter((m) => !m.done));
    const heaviest = [...ahead].sort((a, b) => b.effort - a.effort)[0];
    return {
      deadlines: markers.filter((m) => m.kind === "deadline").length,
      events: markers.filter((m) => m.kind === "event").length,
      free: ahead.filter((d) => d.isFree).length,
      heaviest: heaviest && heaviest.effort > 0 ? heaviest : null,
    };
  }, [days]);

  const show3D = mode === "3d" && canUse3D && !sceneFailed;

  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else frame.current?.requestFullscreen?.();
  };

  return (
    <div className="atlas" ref={frame}>
      <header className="atlas-head">
        <div className="stamp">ATLAS · {weeks} WEEKS FROM {shortDate(days[0].date).toUpperCase()}</div>
        <h1 className="display">Atlas</h1>
        <p className="atlas-summary">
          <b>{totals.deadlines}</b> {totals.deadlines === 1 ? "deadline" : "deadlines"} and <b>{totals.events}</b> {totals.events === 1 ? "event" : "events"} ahead
          {totals.heaviest && <> · heaviest day <b>{fromISO(totals.heaviest.date).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}</b></>}
          {totals.free > 0 && <> · <b>{totals.free}</b> free days</>}
        </p>
      </header>

      <div className="atlas-toolbar">
        <div className="segmented" role="group" aria-label="Range">
          {[2, 4, 6].map((n) => (
            <button key={n} className={cx(weeks === n && "is-active")} onClick={() => setWeeks(n)}>{n} weeks</button>
          ))}
        </div>
        <div className="segmented" role="group" aria-label="View">
          <button className={cx(show3D && "is-active")} disabled={!canUse3D || sceneFailed} onClick={() => setMode("3d")}>3D</button>
          <button className={cx(!show3D && "is-active")} onClick={() => setMode("2d")}>2D</button>
        </div>
        {show3D && (
          <button className="btn btn-ghost atlas-quality" onClick={() => setQuality(quality === "high" ? "low" : "high")} title="Shadows and smoothing cost more on slower laptops">
            {quality === "high" ? "High quality" : "Light mode"}
          </button>
        )}
      </div>

      <div className="atlas-stage" aria-label={`Atlas of ${weeks} weeks. ${totals.deadlines} deadlines, ${totals.events} events.`}>
        {show3D ? (
          <SceneBoundary onError={() => setSceneFailed(true)}>
            <Suspense fallback={<div className="atlas-loading mono">Building your atlas…</div>}>
              <AtlasScene
                days={days}
                weeks={weeks}
                selectedDate={selectedDate}
                openItemId={openId ?? selectedId}
                quality={quality}
                reducedMotion={reducedMotion}
                command={command}
                onSelectDay={selectDay}
                onOpenItem={onOpen}
                coveredRight={selected && panelOpen && wide ? 372 : 0}
              />
            </Suspense>
          </SceneBoundary>
        ) : (
          <Atlas2D days={days} selectedDate={selectedDate} onSelectDay={selectDay} />
        )}
      </div>

      {sceneFailed && <p className="atlas-note">3D couldn't start on this device, so you're seeing the 2D view.</p>}
      {!canUse3D && <p className="atlas-note">This browser can't draw 3D graphics, so you're seeing the 2D view.</p>}

      {show3D && (
        <div className="atlas-camera" role="toolbar" aria-label="Camera">
          <button className="icon-btn" onClick={() => send("zoomIn")} title="Zoom in"><span aria-hidden>+</span></button>
          <button className="icon-btn" onClick={() => send("zoomOut")} title="Zoom out"><span aria-hidden>−</span></button>
          <span className="atlas-camera-sep" />
          <button className="text-chip" onClick={() => send("fit")} title="Show everything (f)">Fit</button>
          <button className="text-chip" onClick={() => send("top")} title="Look straight down">Top</button>
          <button className="text-chip" onClick={() => send("focus")} title="Fly to the selected day">Focus</button>
          <span className="atlas-camera-sep" />
          <button className="icon-btn" onClick={toggleFullscreen} title="Full screen"><Icon name="external" size={15} /></button>
        </div>
      )}

      <Legend />

      {selected && panelOpen && (
        <DayPanel day={selected} today={today} selectedId={selectedId} onOpen={onOpen} onClose={() => setPanelOpen(false)} />
      )}
    </div>
  );
}

function Legend() {
  return (
    <div className="atlas-legend">
      <span><i className="key key-deadline" />Deadline</span>
      <span><i className="key key-event" />Event</span>
      <span><i className="key key-free" />Free day</span>
      <span><i className="key key-heavy" />Heavy day</span>
      <span className="muted">Height = estimated effort</span>
    </div>
  );
}

function DayPanel({ day, today, selectedId, onOpen, onClose }: {
  day: AtlasDay; today: string; selectedId: string | null; onOpen: (id: string) => void; onClose: () => void;
}) {
  const date = fromISO(day.date);
  const label = day.isToday ? "Today" : date.toLocaleDateString("en-US", { weekday: "long" });
  return (
    <aside className="atlas-panel card">
      <div className="card-head">
        <div className="card-label">{label}</div>
        <button className="icon-btn" onClick={onClose} title="Hide"><Icon name="x" size={16} /></button>
      </div>
      <h3 className="cal-day-title">{date.toLocaleDateString("en-US", { month: "long", day: "numeric" })}</h3>
      <div className="atlas-effort">
        <span className="mono">{fmtEffort(day.effort)}</span>
        <span>effort points{day.isHeavy ? " · heavy day" : day.isFree ? " · free day" : ""}</span>
      </div>

      {day.markers.length === 0 ? (
        <Empty icon="today" title={day.isPast ? "Nothing was on this day" : "Free day"}>
          {day.isPast ? undefined : "Nothing Axiom has read lands here."}
        </Empty>
      ) : day.markers.map((m) => (
        <div key={`${m.kind}-${m.item.id}`} className="cal-day-row">
          <span className={cx("agenda-time", m.kind === "deadline" ? "tone-amber" : "tone-iris")}>
            {m.kind === "deadline" ? "DUE" : timeRange(m.item) ?? "ALL DAY"}
          </span>
          <ItemLine item={m.item} today={today} selected={selectedId === m.item.id} onOpen={onOpen} aside={<span className="mono muted">+{fmtEffort(m.effort)}</span>} showSnippet={false} />
        </div>
      ))}

      <p className="atlas-rule">
        Effort points: assignments and tests {EFFORT.bigTask}, other deadlines {EFFORT.deadline}, events {EFFORT.event}.
        A day with {HEAVY_DAY} or more is heavy. Done items don't count.
      </p>
    </aside>
  );
}

/** The complete 2D alternative: the same days, as a grid of cards. */
function Atlas2D({ days, selectedDate, onSelectDay }: {
  days: AtlasDay[]; selectedDate: string; onSelectDay: (date: string) => void;
}) {
  const max = Math.max(4, ...days.map((d) => d.effort));
  return (
    <div className="atlas-2d">
      {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="cal-dow">{d}</div>)}
      {days.map((day) => (
        <button
          key={day.date}
          className={cx("a2-day", day.isPast && "is-past", day.isToday && "is-today", day.isFree && "is-free", day.isHeavy && "is-heavy", selectedDate === day.date && "is-selected")}
          onClick={() => onSelectDay(day.date)}
          aria-label={`${shortDate(day.date)}: ${day.markers.length} items, effort ${fmtEffort(day.effort)}`}
        >
          <span className="a2-date mono">{fromISO(day.date).getDate()}</span>
          <span className="a2-bar">
            <span style={{ height: `${(day.effort / max) * 100}%` }} />
          </span>
          <span className="a2-dots">
            {day.markers.map((m) => <i key={`${m.kind}-${m.item.id}`} className={cx(m.kind, m.done && "done")} />)}
          </span>
        </button>
      ))}
    </div>
  );
}
