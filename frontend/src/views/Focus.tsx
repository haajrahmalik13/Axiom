import { useEffect, useMemo, useRef, useState } from "react";
import type { FocusSessionLog, FocusSummary, Item } from "../types";
import { api } from "../api";
import * as sounds from "../lib/sounds";
import * as music from "../lib/music";
import { byTask } from "../lib/focuslog";
import { duration } from "../lib/dayview";
import { Icon } from "../components/Icon";
import { cx } from "../components/ui";
import { PRESETS, clock, customPlan, fresh, sessionMinutes, planOf, rememberCustom, remaining, running, spoken, type Timer } from "../lib/focus";
import { IceMelt } from "../components/IceMelt";
import { focusXp } from "../lib/xp";
import { daySlots } from "../lib/day";
import { ideasFor } from "../lib/dayview";
import { oncePerTest } from "../lib/sessions";
import { presentTitle } from "../lib/present";
import { addDays, dayName, fromISO } from "../lib/time";

interface Props {
  items: Item[];
  today: string;
  timer: Timer;
  now: number;
  stats: FocusSummary | null;
  onStart: () => void;
  onPause: () => void;
  onFinishEarly: () => void;
  onChange: (timer: Timer) => void;
  onOpen: (id: string) => void;
}

const PHASE_LABEL = { focus: "Focus", short: "Short break", long: "Long break" } as const;

/** Brown noise, pink noise or rain made in the browser, or your own music. */
function SoundsCard() {
  const [state, setState] = useState(sounds.current);
  const [tracks, setTracks] = useState<music.Track[] | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  useEffect(() => sounds.subscribe(() => setState(sounds.current())), []);
  useEffect(() => { music.list().then(setTracks).catch(() => setTracks([])); }, []);

  async function addFiles(files: FileList | null) {
    if (!files?.length) return;
    try {
      const { added, problems } = await music.add([...files]);
      setTracks(await music.list());
      setNote(problems.length ? problems.join(" ") : `Added ${added} ${added === 1 ? "track" : "tracks"}.`);
    } catch {
      setNote("This browser couldn't save the music. Private browsing can block it.");
    }
    if (picker.current) picker.current.value = "";
  }

  async function removeTrack(id: string) {
    if (state.track === id) sounds.stop();
    await music.remove(id).catch(() => {});
    setTracks(await music.list().catch(() => []));
  }

  const ids = tracks?.map((t) => t.id) ?? [];
  const off = !state.playing && !state.track;
  return (
    <section className="focus-card">
      <h3 className="side-label">Focus sounds</h3>
      <div className="sound-options" role="group" aria-label="Focus sound">
        <button aria-pressed={off} className={cx("sound-option", off && "is-on")} onClick={() => sounds.stop()}>
          Off
        </button>
        {sounds.SOUNDS.map((s) => (
          <button key={s.id} aria-pressed={state.playing === s.id}
            className={cx("sound-option", state.playing === s.id && "is-on")} onClick={() => sounds.play(s.id)}>
            {state.playing === s.id && <Wave />}
            {s.label}
          </button>
        ))}
      </div>

      <div className="my-music">
        <div className="my-music-head">
          <h4>Your music</h4>
          <button className="my-music-add" onClick={() => picker.current?.click()}><Icon name="plus" size={14} />Add music</button>
          <input ref={picker} type="file" accept="audio/*" multiple hidden onChange={(e) => addFiles(e.target.files)} />
        </div>
        {tracks && tracks.length > 0 ? (
          <ul className="track-list" role="group" aria-label="Your music">
            {tracks.map((t) => (
              <li key={t.id} className={cx(state.track === t.id && "is-on")}>
                <button aria-pressed={state.track === t.id} className="track-play"
                  onClick={() => (state.track === t.id ? sounds.stop() : sounds.playTrack(t.id, ids))}>
                  {state.track === t.id ? <Wave /> : <Icon name="play" size={13} />}
                  <span>{t.name}</span>
                </button>
                <button className="track-remove" onClick={() => removeTrack(t.id)} aria-label={`Remove ${t.name}`} title="Remove">
                  <Icon name="x" size={13} />
                </button>
              </li>
            ))}
          </ul>
        ) : tracks && (
          <p className="focus-card-note">Add calm songs or a study playlist from your device. They play one after another, on repeat.</p>
        )}
        {note && <p className="focus-card-note" role="status">{note}</p>}
      </div>

      <label className="sound-volume">
        <span>Volume</span>
        <input type="range" min={0} max={1} step={0.05} value={state.volume}
          onChange={(e) => sounds.setVolume(Number(e.target.value))} aria-label="Sound volume" />
      </label>
      <p className="focus-card-note">Sounds are made on your device. Your music stays in this browser and is never uploaded. Keeps playing on other pages until you pick Off.</p>
    </section>
  );
}

function Wave() {
  return <span className="sound-wave" aria-hidden="true"><i /><i /><i /></span>;
}

/**
 * The clock doubles as the time setting: when the timer is idle, tap it and
 * type digits like a phone timer. They fill in from the right: 4 5 is 45 min,
 * 1 3 0 is 1 hr 30 min, anything up to 3 hours. Enter sets it, Escape cancels.
 */
function TypedClock({ timer, left, idle, onChange }: {
  timer: Timer; left: number; idle: boolean; onChange: (timer: Timer) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [digits, setDigits] = useState("");
  const minutes = sessionMinutes(digits);
  const tooLong = digits !== "" && minutes === null && Number(digits) > 0;

  const open = () => { setDigits(""); setEditing(true); };
  const apply = () => {
    if (minutes !== null) {
      const plan = customPlan(minutes);
      rememberCustom(plan);
      onChange(fresh("custom", timer.itemId, timer.rounds, plan));
    }
    setEditing(false);
  };

  if (editing) {
    const shown = digits.padStart(4, "0");
    const typed = digits.length; // the last `typed` of the 4 places are yours
    const place = (i: number) => <span className={cx(4 - i <= typed ? "is-typed" : undefined)}>{shown[i]}</span>;
    return (
      <form className="focus-type" onSubmit={(e) => { e.preventDefault(); apply(); }}>
        <label className={cx("focus-clock focus-entry mono", tooLong && "is-bad")}>
          {place(0)}{place(1)}<small>h</small>{place(2)}{place(3)}<small>m</small>
          <input autoFocus value={digits} inputMode="numeric" pattern="[0-9]*" autoComplete="off"
            aria-label="Type a focus time: digits fill in from the right, so 1 3 0 is 1 hour 30 minutes"
            aria-invalid={tooLong} aria-describedby="focus-type-hint"
            onChange={(e) => setDigits(e.target.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 4))}
            onKeyDown={(e) => { if (e.key === "Escape") setEditing(false); }} onBlur={apply} />
        </label>
        <span id="focus-type-hint" className={cx("focus-type-hint", tooLong && "is-bad")} aria-live="polite">
          {tooLong ? "Up to 3 hours" : minutes ? `${spoken(minutes)} · press Enter` : "Type the time, like 4 5 for 45 min"}
        </span>
      </form>
    );
  }
  return idle ? (
    <>
      <button className="focus-clock focus-clock-btn mono" onClick={open}
        aria-label={`${clock(left)}. Tap to type your own time`}>
        {clock(left)}
      </button>
      <span className="focus-type-hint">Tap the time to set your own</span>
    </>
  ) : (
    <b className="focus-clock mono" role="timer" aria-live="off">{clock(left)}</b>
  );
}

/** The last seven days of finished sessions, and which tasks got the time. */
function FocusLog({ items, today, stats, onOpen }: { items: Item[]; today: string; stats: FocusSummary | null; onOpen: (id: string) => void }) {
  const [logError, setLogError] = useState(false);
  const [log, setLog] = useState<FocusSessionLog[] | null>(null);
  useEffect(() => {
    let live = true;
    setLogError(false);
    setLog(null);
    api.focusSessions(addDays(today, -6)).then((found) => { if (live) setLog(found); }).catch(() => { if (live) setLogError(true); });
    return () => { live = false; };
  }, [today, stats]); // stats change when a session is saved
  const tasks = useMemo(() => byTask(log ?? [], items), [log, items]);
  const most = Math.max(1, ...tasks.map((t) => t.minutes));
  const titleOf = (id: string | null) => {
    const item = id ? items.find((i) => i.id === id) : undefined;
    return item ? presentTitle(item).title : "No task chosen";
  };

  return (
    <section className="focus-card">
      <h3 className="side-label">Where your focus went</h3>
      {logError ? <p role="status">Couldn’t load recent sessions.</p> : log === null ? <p role="status">Loading sessions…</p> : log.length === 0 ? (
        <p className="focus-card-empty">
          No sessions in the last 7 days. Finish a round and it shows up here, with what you worked on.
        </p>
      ) : (
        <>
          <ul className="task-times">
            {tasks.slice(0, 4).map((t) => (
              <li key={t.key}>
                <button disabled={!t.itemId} onClick={() => t.itemId && onOpen(t.itemId)}>
                  <span className="tt-title">{t.title}</span>
                  <span className="tt-min mono">{duration(t.minutes)}</span>
                  <span className="tt-bar"><i style={{ width: `${(t.minutes / most) * 100}%` }} /></span>
                </button>
              </li>
            ))}
          </ul>
          <h4 className="focus-card-sub">Recent sessions</h4>
          <ul className="session-list">
            {log.slice(0, 5).map((s, n) => (
              <li key={`${s.finished_at}-${n}`}>
                <span className="mono">{dayName(s.day, today)} · {new Date(s.finished_at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</span>
                <span className="sl-title">{titleOf(s.item_id)}</span>
                <span className="mono sl-min">{s.minutes} min</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** What Pip says, from the timer's real state. */
function axiLine(timer: Timer, isRunning: boolean, title: string | null): string {
  if (timer.phase !== "focus") return timer.phase === "long" ? "Long break! You earned it. Go stretch, get a snack." : "Break time. Stand up, drink some water, look away from the screen.";
  if (isRunning) return title ? `The ice is melting. You focus on “${title}”.` : "The ice is melting. Keep going until it's gone.";
  if (timer.rounds > 0) return `Nice, that's ${timer.rounds} ${timer.rounds === 1 ? "round" : "rounds"}. The ice is frozen again. Ready?`;
  return "Pick a task or start a free session. The ice melts as you work.";
}

/** Focus: a calm Pomodoro timer, with what you studied and your streak. */
export function Focus({ items, today, timer, now, stats, onStart, onPause, onFinishEarly, onChange, onOpen }: Props) {
  const left = remaining(timer, now);
  const isRunning = running(timer);
  const idle = timer.phase === "focus" && !isRunning && left === timer.length;
  const preset = planOf(timer);

  // Things worth focusing on: today's open items first, then upcoming deadlines.
  const choices = useMemo(() => {
    const todays = daySlots(items, today).filter((s) => !s.done).map((s) => s.item);
    const upcoming = ideasFor(items, today).map((i) => i.item);
    return oncePerTest([...todays, ...upcoming], (i) => i).slice(0, 8);
  }, [items, today]);
  const chosen = items.find((i) => i.id === timer.itemId) ?? null;
  const chosenTitle = chosen ? presentTitle(chosen).title : null;

  const best = Math.max(1, ...(stats?.days.map((d) => d.minutes) ?? [0]));
  const fill = 1 - left / timer.length;
  // The ice melts through a focus round and freezes back over the break.
  const melt = timer.phase === "focus" ? fill : 1 - fill;
  const [aurora, setAurora] = useState(false);
  const prize = focusXp(Math.round(timer.length / 60), !stats?.today_sessions);

  return (
    <div className="view focus-v">
      <div className="focus-layout">
        <div className="focus-left">
        <section className={cx("focus-stage", `phase-${timer.phase}`, isRunning && "is-running")}>
          {chosen && chosenTitle && <button className="focus-target" onClick={() => onOpen(chosen.id)}>{chosenTitle}</button>}
          {timer.phase === "focus" && <span className="focus-prize" title="What you earn when the ice is gone">
            <Icon name="timer" size={15} />Finish for <b>+{prize} XP</b>
          </span>}
          <div className="focus-ice">
            <button className="ice-switch" aria-label="Aurora ice" title="Aurora ice" aria-pressed={aurora}
              onClick={() => setAurora(!aurora)} />
            <IceMelt melt={melt} dripping={isRunning && timer.phase === "focus"} />
          </div>
          <div className="focus-center">
            <h1 className="focus-phase">{PHASE_LABEL[timer.phase]}{!idle && !isRunning ? " · Paused" : ""}</h1>
            <TypedClock timer={timer} left={left} idle={idle} onChange={onChange} />
            {!idle && <progress className="focus-elapsed" aria-label="Session progress" value={fill} max={1} />}
            <span className="focus-rounds" role="img" aria-label={`${timer.rounds % preset.every} of ${preset.every} rounds before a long break`}>
              {Array.from({ length: preset.every }, (_, i) => (
                <i key={i} className={cx(i < timer.rounds % preset.every || (timer.phase === "long" && i < preset.every) ? "is-on" : undefined)} />
              ))}
            </span>
          </div>

          <div className="focus-controls">
            {isRunning ? (
              <button className="focus-main" onClick={onPause}><Icon name="pause" size={20} />Pause</button>
            ) : (
              <button className="focus-main" onClick={onStart}><Icon name="play" size={20} />{idle ? "Start" : "Resume"}</button>
            )}
            {!idle && (
              <button className="btn btn-ghost" onClick={onFinishEarly}>
                {timer.phase === "focus" ? "Finish now" : "Skip break"}
              </button>
            )}
          </div>

          <div className="seg focus-presets" role="group" aria-label="Timer length">
            {(Object.keys(PRESETS) as (keyof typeof PRESETS)[]).map((id) => (
              <button key={id} aria-pressed={timer.preset === id} disabled={!idle}
                className={cx(timer.preset === id && "is-on")}
                onClick={() => onChange(fresh(id, timer.itemId, timer.rounds))}>
                {PRESETS[id].label}
              </button>
            ))}
          </div>
        </section>

        <div className="focus-extras">
          <SoundsCard />
          <FocusLog items={items} today={today} stats={stats} onOpen={onOpen} />
        </div>
        </div>

        <aside className="focus-side">
          <p className="bubble is-tip" aria-live="polite">{axiLine(timer, isRunning, chosenTitle)}</p>

          <section className="focus-block">
            <h3 className="side-label">Working on</h3>
            {chosen ? (
              <div className="focus-chosen">
                <button className="focus-chosen-title" onClick={() => onOpen(chosen.id)}>{chosenTitle}</button>
                <button className="icon-btn" onClick={() => onChange({ ...timer, itemId: null })} title="Clear" aria-label="Clear what you're working on">
                  <Icon name="x" size={15} />
                </button>
              </div>
            ) : choices.length ? (
              <div className="focus-choices">
                {choices.map((item) => (
                  <button key={item.id} className="focus-choice" onClick={() => onChange({ ...timer, itemId: item.id })}>
                    <Icon name="plus" size={13} />{presentTitle(item).title}
                  </button>
                ))}
              </div>
            ) : (
              <p className="muted">Nothing due soon. Just focus, or add a to-do on Today.</p>
            )}
          </section>

          <section className="focus-block">
            <h3 className="side-label">Your focus</h3>
            <div className="glance-row">
              <div><b className="mono" style={{ color: "var(--iris)" }}>{stats?.today_minutes ?? "—"}</b><span>min today</span></div>
              <div><b className="mono" style={{ color: "var(--jade)" }}>{stats?.week_minutes ?? "—"}</b><span>min this week</span></div>
              <div><b className="mono" style={{ color: "var(--amber)" }}>{stats?.streak ?? "—"}</b><span>day streak</span></div>
            </div>
            <div className="focus-bars" role="img" aria-label={`Minutes focused, last seven days: ${(stats?.days ?? []).map(d => `${fromISO(d.day).toLocaleDateString("en-US", { weekday: "short" })} ${d.minutes}`).join(", ")}`}>
              {(stats?.days ?? []).map((d) => (
                <div key={d.day} className={cx("fb", d.day === today && "is-today")} title={`${d.minutes} min`}>
                  <span className="fb-bar"><i style={{ height: `${(d.minutes / best) * 100}%` }} /></span>
                  <span className="fb-day">{fromISO(d.day).toLocaleDateString("en-US", { weekday: "narrow" })}</span>
                </div>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
