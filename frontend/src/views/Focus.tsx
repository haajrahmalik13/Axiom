import { useMemo } from "react";
import type { FocusSummary, Item } from "../types";
import { Icon } from "../components/Icon";
import { Axi } from "../components/Axi";
import { cx } from "../components/ui";
import { PRESETS, clock, fresh, remaining, running, type PresetId, type Timer } from "../lib/focus";
import { daySlots } from "../lib/day";
import { ideasFor } from "../lib/dayview";
import { presentTitle } from "../lib/present";
import { fromISO } from "../lib/time";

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
  const preset = PRESETS[timer.preset];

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
            {(Object.keys(PRESETS) as PresetId[]).map((id) => (
              <button key={id} role="radio" aria-checked={timer.preset === id} disabled={!idle}
                className={cx(timer.preset === id && "is-on")}
                onClick={() => onChange(fresh(id, timer.itemId, timer.rounds))}>
                {PRESETS[id].label}
              </button>
            ))}
          </div>
        </section>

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
