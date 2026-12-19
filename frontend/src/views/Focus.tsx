import { useEffect, useMemo, useRef, useState } from "react";
import type { FocusSessionLog, FocusSummary, Item } from "../types";
import { api } from "../api";
import * as sounds from "../lib/sounds";
import * as music from "../lib/music";
import { byTask } from "../lib/focuslog";
import { duration } from "../lib/dayview";
import { Icon } from "../components/Icon";
import { Axi } from "../components/Axi";
import { cx } from "../components/ui";
import { LIMITS, PRESETS, clock, customPlan, fresh, lastCustom, planOf, rememberCustom, remaining, running, type Timer } from "../lib/focus";
import { daySlots } from "../lib/day";
import { ideasFor } from "../lib/dayview";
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
const RING = 2 * Math.PI * 128;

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
      <div className="sound-options" role="radiogroup" aria-label="Focus sound">
        <button role="radio" aria-checked={off} className={cx("sound-option", off && "is-on")} onClick={() => sounds.stop()}>
          Off
        </button>
        {sounds.SOUNDS.map((s) => (
          <button key={s.id} role="radio" aria-checked={state.playing === s.id}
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
          <ul className="track-list" role="radiogroup" aria-label="Your music">
            {tracks.map((t) => (
              <li key={t.id} className={cx(state.track === t.id && "is-on")}>
                <button role="radio" aria-checked={state.track === t.id} className="track-play"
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

/** Your own focus and break minutes. */
function CustomLengths({ timer, onChange }: { timer: Timer; onChange: (timer: Timer) => void }) {
  const plan = planOf(timer);
  const [focusMin, setFocusMin] = useState(String(plan.focus));
  const [breakMin, setBreakMin] = useState(String(plan.short));
  useEffect(() => { setFocusMin(String(plan.focus)); setBreakMin(String(plan.short)); }, [plan.focus, plan.short]);

  const apply = (f: string, b: string) => {
    const next = customPlan(Number(f), Number(b));
    rememberCustom(next);
    onChange(fresh("custom", timer.itemId, timer.rounds, next));
  };
  return (
    <form className="custom-lengths" onSubmit={(e) => { e.preventDefault(); apply(focusMin, breakMin); }}>
      <label>
        <span>Focus</span>
        <input type="number" inputMode="numeric" min={LIMITS.focus[0]} max={LIMITS.focus[1]} value={focusMin}
          onChange={(e) => setFocusMin(e.target.value)} onBlur={() => apply(focusMin, breakMin)} aria-label="Focus minutes" />
        <span className="muted">min</span>
      </label>
      <label>
        <span>Break</span>
        <input type="number" inputMode="numeric" min={LIMITS.short[0]} max={LIMITS.short[1]} value={breakMin}
          onChange={(e) => setBreakMin(e.target.value)} onBlur={() => apply(focusMin, breakMin)} aria-label="Break minutes" />
        <span className="muted">min</span>
      </label>
    </form>
  );
}

/** The last seven days of finished sessions, and which tasks got the time. */
function FocusLog({ items, today, stats, onOpen }: { items: Item[]; today: string; stats: FocusSummary | null; onOpen: (id: string) => void }) {
  const [log, setLog] = useState<FocusSessionLog[] | null>(null);
  useEffect(() => {
    let live = true;
    api.focusSessions(addDays(today, -6)).then((found) => { if (live) setLog(found); }).catch(() => { if (live) setLog([]); });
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
      {log === null ? null : log.length === 0 ? (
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

/** What Axi says, from the timer's real state. */
function axiLine(timer: Timer, isRunning: boolean, title: string | null): string {
  if (timer.phase !== "focus") return timer.phase === "long" ? "Long break! You earned it. Go stretch, get a snack." : "Break time. Stand up, drink some water, look away from the screen.";
  if (isRunning) return title ? `I'll keep time. You focus on “${title}”.` : "You've got this. I'll tell you when it's break time.";
  if (timer.rounds > 0) return `Nice, that's ${timer.rounds} ${timer.rounds === 1 ? "round" : "rounds"}. Ready for another?`;
  return "Pick something to work on and press start. I'll keep time.";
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
    const seen = new Set<string>();
    return [...todays, ...upcoming].filter((i) => !seen.has(i.id) && seen.add(i.id)).slice(0, 8);
  }, [items, today]);
  const chosen = items.find((i) => i.id === timer.itemId) ?? null;
  const chosenTitle = chosen ? presentTitle(chosen).title : null;

  const best = Math.max(1, ...(stats?.days.map((d) => d.minutes) ?? [0]));
  const fill = 1 - left / timer.length;

  return (
    <div className="view focus-v">
      <div className="focus-layout">
        <div className="focus-left">
        <section className={cx("focus-stage", `phase-${timer.phase}`, isRunning && "is-running")}>
          <div className="focus-ring">
            <svg viewBox="0 0 300 300" aria-hidden="true">
              <circle cx="150" cy="150" r="128" className="fr-track" />
              <circle cx="150" cy="150" r="128" className="fr-fill" strokeDasharray={RING}
                strokeDashoffset={RING * (1 - fill)} transform="rotate(-90 150 150)" />
            </svg>
            <div className="focus-center">
              <span className="focus-phase">{PHASE_LABEL[timer.phase]}</span>
              <b className="focus-clock mono" role="timer" aria-live="off">{clock(left)}</b>
              <span className="focus-rounds" aria-label={`${timer.rounds % preset.every} of ${preset.every} rounds before a long break`}>
                {Array.from({ length: preset.every }, (_, i) => (
                  <i key={i} className={cx(i < timer.rounds % preset.every || (timer.phase === "long" && i < preset.every) ? "is-on" : undefined)} />
                ))}
              </span>
            </div>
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

          <div className="seg focus-presets" role="radiogroup" aria-label="Timer length">
            {(Object.keys(PRESETS) as (keyof typeof PRESETS)[]).map((id) => (
              <button key={id} role="radio" aria-checked={timer.preset === id} disabled={!idle}
                className={cx(timer.preset === id && "is-on")}
                onClick={() => onChange(fresh(id, timer.itemId, timer.rounds))}>
                {PRESETS[id].label}
              </button>
            ))}
            <button role="radio" aria-checked={timer.preset === "custom"} disabled={!idle}
              className={cx(timer.preset === "custom" && "is-on")}
              onClick={() => timer.preset !== "custom" && onChange(fresh("custom", timer.itemId, timer.rounds, lastCustom()))}>
              {timer.preset === "custom" ? preset.label : "Custom"}
            </button>
          </div>
          {timer.preset === "custom" && idle && <CustomLengths timer={timer} onChange={onChange} />}
        </section>

        <div className="focus-extras">
          <SoundsCard />
          <FocusLog items={items} today={today} stats={stats} onOpen={onOpen} />
        </div>
        </div>

        <aside className="focus-side">
          <div className="buddy">
            <Axi mood={timer.phase === "focus" ? (isRunning ? "calm" : "curious") : "happy"} size={84} />
            <p className="bubble" aria-live="polite">{axiLine(timer, isRunning, chosenTitle)}</p>
          </div>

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
              <div><b className="mono" style={{ color: "var(--iris)" }}>{stats?.today_minutes ?? 0}</b><span>min today</span></div>
              <div><b className="mono" style={{ color: "var(--jade)" }}>{stats?.week_minutes ?? 0}</b><span>min this week</span></div>
              <div><b className="mono" style={{ color: "var(--amber)" }}>{stats?.streak ?? 0}</b><span>day streak</span></div>
            </div>
            <div className="focus-bars" aria-label="Minutes focused, last seven days">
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
