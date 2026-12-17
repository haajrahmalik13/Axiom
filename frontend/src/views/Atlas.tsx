import { Component, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Item } from "../types";
import { ScheduleConflicts } from "../components/ScheduleConflicts";
import { Icon } from "../components/Icon";
import { Empty, ItemLine, cx } from "../components/ui";
import type { CameraCommand } from "../components/AtlasScene";
import { EFFORT, HEAVY_DAY, buildAtlas, type AtlasDay } from "../lib/atlas";
import { fromISO, longDate, shortDate } from "../lib/time";
import { timeRange } from "../lib/present";

// Three.js is large: load it only when someone requests the spatial view.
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

const fmtEffort = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export function Atlas({ items, today, selectedId, openId, onOpen }: Props) {
  const [mode, setMode] = useState<"3d" | "2d">("2d");
  const [weeks, setWeeks] = useState(4);
  const [quality, setQuality] = useState<"high" | "low">(() => (navigator.hardwareConcurrency <= 4 ? "low" : "high"));
  const [selectedDate, setSelectedDate] = useState<string>(today);
  const [sceneFailed, setSceneFailed] = useState(false);
  const [command, setCommand] = useState<CameraCommand>({ type: "fit", nonce: 0 });
  const frame = useRef<HTMLElement>(null);
  const reducedMotion = useMemo(prefersReducedMotion, []);

  const days = useMemo(() => buildAtlas(items, today, weeks), [items, today, weeks]);
  const selected = days.find((d) => d.date === selectedDate) ?? days[0];
  const send = useCallback((type: CameraCommand["type"]) => setCommand((c) => ({ type, nonce: c.nonce + 1 })), []);

  // Re-frame when the number of weeks changes.
  useEffect(() => { send("fit"); }, [weeks, send]);

  const showSpatial = () => {
    if (webglAvailable()) setMode("3d");
    else setSceneFailed(true);
  };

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

  const show3D = mode === "3d" && !sceneFailed;

  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else frame.current?.requestFullscreen?.();
  };

  return (
    <div className="view planner">
      <header className="view-head compact">
        <div className="stamp">{shortDate(days[0].date)} – {shortDate(days[days.length - 1].date)}</div>
        <h1 className="display">Workload atlas</h1>
        <p className="briefing">{totals.deadlines} upcoming {totals.deadlines === 1 ? "deadline" : "deadlines"} · {totals.events} {totals.events === 1 ? "event" : "events"} · {totals.free} unscheduled {totals.free === 1 ? "day" : "days"}</p>
      </header>
      <div className="planner-layout">
        <section className="card planner-map" ref={frame}>
          <div className="card-head">
            <h2 className="section-title">Workload by day</h2>
            <div className="segmented" role="group" aria-label="Range">
              {[2, 4, 6].map(n => <button key={n} aria-pressed={weeks === n} className={cx(weeks === n && "is-active")}
                onClick={() => { setWeeks(n); if (selected.row >= n) setSelectedDate(today); }}>{n} weeks</button>)}
            </div>
          </div>
          {totals.heaviest && <button className="peak-day" onClick={() => setSelectedDate(totals.heaviest!.date)}>
            <Icon name="flag" size={14} /> Heaviest day · {shortDate(totals.heaviest.date)} · {fmtEffort(totals.heaviest.effort)} points <Icon name="arrow" size={14} />
          </button>}
          {show3D ? (
            <div className="spatial-scene" tabIndex={0} aria-label="3D workload view"
              onKeyDown={e => {
                const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
                if (step !== undefined) {
                  e.preventDefault();
                  setSelectedDate(days[Math.max(0, Math.min(days.length - 1, days.indexOf(selected) + step))].date);
                  send("focus");
                } else if (e.key === "f") send("fit");
                else if (e.key === "Enter" && selected.markers[0]) onOpen(selected.markers[0].item.id);
              }}>
              <SceneBoundary onError={() => setSceneFailed(true)}>
                <Suspense fallback={<div className="atlas-loading">Loading spatial view…</div>}>
                  <AtlasScene days={days} weeks={weeks} selectedDate={selected.date} openItemId={openId ?? selectedId}
                    quality={quality} reducedMotion={reducedMotion} command={command} onSelectDay={setSelectedDate}
                    onOpenItem={onOpen} />
                </Suspense>
              </SceneBoundary>
            </div>
          ) : <Atlas2D days={days} selectedDate={selected.date} onSelectDay={setSelectedDate} />}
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

          <div className="map-footer">
            <span>{show3D ? "Height shows estimated effort." : "Bars show estimated effort in points. A dash means zero."}</span>
            <button className="text-btn" disabled={sceneFailed} onClick={show3D ? () => setMode("2d") : showSpatial}>
              <Icon name="atlas" size={14} />{show3D ? "Flat planner" : "Spatial view"}
            </button>
            {show3D && <button className="text-btn" onClick={() => setQuality(quality === "high" ? "low" : "high")}>{quality === "high" ? "High quality" : "Light mode"}</button>}
          </div>
          {show3D && <div className="legend"><span><i className="key key-deadline" />Deadline</span><span><i className="key key-event" />Event</span><span><i className="key key-free" />Free</span><span><i className="key key-heavy" />Heavy</span></div>}
          {sceneFailed && <p role="status" className="small muted">Spatial view is unavailable on this device.</p>}
        </section>
        <DayPanel day={selected} items={items} today={today} selectedId={selectedId} onOpen={onOpen} />
      </div>
    </div>
  );
}

function DayPanel({ day, today, selectedId, onOpen, items }: {
  day: AtlasDay; today: string; selectedId: string | null; onOpen: (id: string) => void; items: Item[];
}) {
  const date = fromISO(day.date);
  const label = day.isToday ? "Today" : date.toLocaleDateString("en-US", { weekday: "long" });
  return (
    <aside className="planner-detail card">
      <div className="card-head">
        <div className="card-label">{label}</div>
      </div>
      <h3 className="cal-day-title">{date.toLocaleDateString("en-US", { month: "long", day: "numeric" })}</h3>
      <div className="atlas-effort">
        <span className="mono">{fmtEffort(day.effort)}</span>
        <span>effort points{day.isHeavy ? " · heavy day" : day.isFree ? " · free day" : ""}</span>
      </div>

      <ScheduleConflicts items={items} date={day.date} onOpen={onOpen} />
      {day.markers.length === 0 ? (
        <Empty icon="today" title={day.isPast ? "Nothing was on this day" : "Free day"}>
          {day.isPast ? undefined : "Nothing Axiom has read lands here."}
        </Empty>
      ) : day.markers.map((m) => (
        <div key={`${m.kind}-${m.item.id}`} className="cal-day-row">
          <span className={cx("agenda-time", m.kind === "deadline" ? "tone-amber" : "tone-iris")}>
            {m.kind === "deadline" ? "DUE" : timeRange(m.item) ?? "ALL DAY"}
          </span>
          <ItemLine item={m.item} today={today} selected={selectedId === m.item.id} onOpen={onOpen} aside={<span className="mono muted">{m.done ? "Done" : `+${fmtEffort(m.effort)}`}</span>} showSnippet={false} />
        </div>
      ))}

      <p className="atlas-rule">
        Effort points: assignments and tests {EFFORT.bigTask}, other deadlines {EFFORT.deadline}, events {EFFORT.event}.
        A day with {HEAVY_DAY} or more is heavy. Done items don't count.
      </p>
    </aside>
  );
}

/** Each bar is scaled against the busiest day in the selected range. */
function Atlas2D({ days, selectedDate, onSelectDay }: {
  days: AtlasDay[]; selectedDate: string; onSelectDay: (date: string) => void;
}) {
  const max = Math.max(HEAVY_DAY, ...days.map(day => day.effort));
  return (
    <div className="workload-map" role="group" aria-label="Daily workload">
      {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(d => <span className="map-weekday" key={d}>{d}</span>)}
      {days.map((day, index) => (
        <button key={day.date} className={cx("map-day", day.isPast && "is-past", day.effort > 0 && "has-work", day.isHeavy && "is-heavy")}
          aria-pressed={day.date === selectedDate} aria-current={day.isToday ? "date" : undefined}
          aria-label={`${longDate(day.date)}, ${day.effort} effort points`}
          onClick={() => onSelectDay(day.date)}
          onKeyDown={e => {
            const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
            if (step === undefined) return;
            e.preventDefault();
            const next = Math.max(0, Math.min(days.length - 1, index + step));
            e.currentTarget.parentElement?.querySelectorAll("button")[next]?.focus();
            onSelectDay(days[next].date);
          }}>
          <span>{index === 0 || day.date.endsWith("-01") ? shortDate(day.date) : fromISO(day.date).getDate()}</span>
          <span className="map-meter" aria-hidden="true"><i style={{ width: `${100 * day.effort / max}%` }} /></span>
          <b>{day.effort ? fmtEffort(day.effort) : "–"}</b>
        </button>
      ))}
    </div>
  );
}
