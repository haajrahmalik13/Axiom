import { LOCAL } from "../lib/mode";
import { sweepPoints } from "../lib/recap";
import { Sticker } from "../components/Sticker";
import { useEffect, useMemo, useState } from "react";
import type { FocusWeek, Item } from "../types";
import { api } from "../api";
import { Icon } from "../components/Icon";
import { ItemLine, cx } from "../components/ui";
import { buildRecap, nextWeek, weekStart, type Recap as RecapData } from "../lib/recap";
import { duration } from "../lib/dayview";
import { presentTitle } from "../lib/present";
import { addDays, dayName, fromISO, shortDate } from "../lib/time";
import { XP, type Progress } from "../lib/xp";
import { useCountUp } from "../lib/countUp";
import "../styles/game.css";

interface Props {
  items: Item[];
  today: string;
  selectedId: string | null;
  onOpen: (id: string) => void;
  onSpace: (id: string) => void;
  onFocusPage: () => void;
  onCalendar: (day: string) => void;
  progress: Progress;
}

export function Recap({ items, today, selectedId, onOpen, onSpace, onFocusPage, onCalendar, progress }: Props) {
  const thisWeek = weekStart(today);
  const [start, setStart] = useState(thisWeek);
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const [focus, setFocus] = useState<FocusWeek | null>(null);

  useEffect(() => {
    let live = true;
    setFailed(false);
    setFocus(null);
    api.focusWeek(start, today).then((week) => { if (live) setFocus(week); }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [start, today, attempt]);

  const recap = useMemo(() => buildRecap(items, focus, start, today), [items, focus, start, today]);
  const next = useMemo(() => nextWeek(items, addDays(start, 7)), [items, start]);
  const maxMinutes = Math.max(1, ...recap.days.map((d) => d.minutes));
  const due = recap.met.length + recap.missed.length;
  const stillOpen = [...recap.missed, ...recap.ahead];
  const taskPoints = recap.finished.length * XP.task;
  const focusPoints = recap.focusMinutes * XP.focusMinute + recap.focusDays * XP.focusDay;
  const bonus = sweepPoints(recap.days);
  const weekXp = taskPoints + focusPoints + bonus;
  const xpShown = useCountUp(weekXp);
  const finishedShown = useCountUp(recap.finished.length, 700);
  const minutesShown = useCountUp(recap.focusMinutes, 900);

  return (
    <div className="view recap">
      <header className="view-head compact recap-head">
        <div>
          <h1 className="display"><Sticker page="recap" />{recap.isCurrent ? "Your week" : start === addDays(thisWeek, -7) ? "Last week" : `Week of ${shortDate(start)}`}</h1>
        </div>
        <div className="week-nav" role="group" aria-label="Choose a week">
          <button className="icon-btn" onClick={() => setStart(addDays(start, -7))} title="Week before"><Icon name="chevron" size={16} className="turn-left" /></button>
          <span className="mono">{shortDate(start)} – {shortDate(recap.end)}</span>
          <button className="icon-btn" onClick={() => setStart(addDays(start, 7))} disabled={recap.isCurrent} title="Week after"><Icon name="chevron" size={16} className="turn-right" /></button>
        </div>
      </header>


      {!focus ? <p role="status">{failed ? <>Couldn’t load focus history. <button className="btn" onClick={() => retry(n => n + 1)}>Retry</button></> : "Loading week…"}</p> : <>
      <section className="recap-hero" aria-label="Week score">
        <div className="rh-score">
          <small>{recap.isCurrent ? "XP this week" : "XP that week"}</small>
          <b>{xpShown.toLocaleString()}</b>
          <span className="rh-sub">Tasks +{taskPoints} · Focus +{focusPoints}{bonus > 0 && ` · Sweeps +${bonus}`}</span>
        </div>
        <div className="rh-side">
          <div className="player-ring" style={{ "--pct": Math.round(progress.into / progress.size * 100) } as React.CSSProperties}><b>{progress.level}</b></div>
          <div><small title={`${progress.xp.toLocaleString()} XP this school year`}>Level {progress.level}</small><b>{progress.title}</b><span>{progress.size - progress.into} XP to go</span></div>
          <div className={progress.streak ? "rh-streak is-lit" : "rh-streak"}><Icon name="flame" size={22} /><b>{progress.streak}</b><span>day streak</span></div>
        </div>
      </section>

      <div className="recap-stats">
        <div className="recap-stat">
          <Icon name="check" size={18} />
          <b className="mono">{finishedShown}</b>
          <span>Finished</span>
        </div>
        <div className="recap-stat is-iris">
          <Icon name="timer" size={18} />
          <b className="mono">{duration(minutesShown)}</b>
          <span>Focus time</span>
        </div>
        <div className={cx("recap-stat", recap.missed.length ? "is-rose" : "is-jade")}>
          <Icon name="flag" size={18} />
          <b className="mono">{due ? `${recap.met.length}/${due}` : "–"}</b>
          <span>{due ? "Deadlines met" : "No deadlines due"}</span>
        </div>
        <div className="recap-stat is-amber">
          <Icon name="award" size={18} />
          <b className="mono">{focus?.streak ?? 0}<small>{(focus?.streak ?? 0) === 1 ? " day" : " days"}</small></b>
          <span>Focus streak · Best {focus?.best_streak ?? 0}</span>
        </div>
      </div>

      <section className={cx("recap-week", recap.isCurrent && !recap.focusMinutes && !recap.finished.length && "is-empty")} aria-label="Day by day">
        {recap.days.map((d) => (
          <button key={d.date} onClick={() => onCalendar(d.date)} className={cx("rw-day", d.isToday && "is-today", d.isFuture && "is-future")}
            title="Open in calendar"
            aria-label={`${fromISO(d.date).toLocaleDateString("en-US", { weekday: "short" })} ${fromISO(d.date).getDate()} ${d.minutes ? `${d.minutes}m` : "–"}${d.done ? ` ${d.done}` : ""}: ${d.minutes} min focus, ${d.done} done. Open ${shortDate(d.date)} in calendar`}>
            <b>{fromISO(d.date).toLocaleDateString("en-US", { weekday: "short" })}</b>{" "}
            <span className="rw-stamp">
              <svg viewBox="0 0 48 48" fill="none" strokeWidth="3.5" aria-hidden="true">
                <circle cx="24" cy="24" r="21" stroke="var(--line-2)" />
                {d.minutes > 0 && <circle cx="24" cy="24" r="21" stroke="var(--iris)" strokeLinecap="round"
                  pathLength="100" strokeDasharray={`${100*d.minutes/maxMinutes} 100`} transform="rotate(-90 24 24)" />}
              </svg>
              <span className="mono">{fromISO(d.date).getDate()}</span>
            </span>
            {" "}<span className="rw-min mono">{d.minutes ? `${d.minutes}m` : "–"}</span>
            {" "}<span className="rw-done">{d.done > 0 && <><Icon name="check" size={13} />{d.done}</>}</span>
          </button>
        ))}
        {recap.isCurrent && !recap.focusMinutes && !recap.finished.length && (
          <div className="rw-empty">
            <p>Your days fill in here as you focus and tick things off.</p>
            <button className="btn btn-primary" onClick={onFocusPage}><Icon name="timer" size={15} />Start focusing</button>
          </div>
        )}
        <p className="rw-legend"><span className="rw-key is-bar" />Focus minutes <span className="rw-key is-dot" />Finished</p>
      </section>

      <section className="recap-badges" aria-label="Badges">
        <h3 className="group-label">Badges · {progress.badges.filter((b) => b.earned).length}/{progress.badges.length}</h3>
        <div className="rb-shelf">
          {progress.badges.map((b) => (
            <div key={b.id} className={b.earned ? "rb is-earned" : "rb"}>
              <span className={b.earned ? "badge is-earned" : "badge"}><Icon name={b.icon} size={20} /></span>
              <b>{b.name}</b>
              <small>{b.earned ? "Unlocked" : b.goal}</small>
            </div>
          ))}
        </div>
      </section>

      {recap.missed.length > 0 && <p className="recap-buddy" aria-live="polite">{axiLine(recap)}</p>}
      <div className="recap-cols">
        <div>
          <section className="recap-card">
            <h3 className="group-label">Wins</h3>
            {recap.wins.length ? (
              <ul className="wins">
                {recap.wins.map((w) => <li key={w.text}><span><Icon name={w.icon} size={15} /></span>{w.text}</li>)}
              </ul>
            ) : (
              <p className="recap-quiet">
                {!recap.isCurrent ? "No wins recorded that week." : recap.finished.length || recap.focusMinutes ? "You’ve made a start. Bigger wins, like a deadline met, show up here." : "None yet. Finish something or run a focus session to get going."}
              </p>
            )}
          </section>

          {stillOpen.length > 0 && (
            <section className="recap-card">
              <h3 className="group-label">Still open from this week</h3>
              <div className="recap-list">
                {stillOpen.map((item) => (
                  <ItemLine key={item.id} item={item} today={today} selected={selectedId === item.id} onOpen={onOpen} showSnippet={false} />
                ))}
              </div>
            </section>
          )}

          {recap.finished.length > 0 && (
            <section className="recap-card">
              <h3 className="group-label">Finished</h3>
              <div className="recap-list">
                {recap.finished.map((item) => (
                  <ItemLine key={item.id} item={item} today={today} selected={selectedId === item.id} onOpen={onOpen} showSnippet={false}
                    aside={<span className="mono muted">{fromISO(item.done_on!).toLocaleDateString("en-US", { weekday: "short" })}</span>} />
                ))}
              </div>
            </section>
          )}
        </div>

        <div>
          {recap.isCurrent && (
            <section className="recap-card next-week">
              <h3 className="group-label">Next week</h3>
              <div className="nw-counts">
                <div><b className="mono" style={{ color: "var(--amber)" }}>{next.deadlines}</b><span>{next.deadlines === 1 ? "deadline" : "deadlines"}</span></div>
                <div><b className="mono" style={{ color: "var(--iris)" }}>{next.events}</b><span>{next.events === 1 ? "event" : "events"}</span></div>
              </div>
              {next.busiest && (
                <p className="nw-busiest">Busiest day: <b>{fromISO(next.busiest.date).toLocaleDateString("en-US", { weekday: "long" })}</b>, with {next.busiest.count} things.</p>
              )}
              {next.first.length ? (
                <ul className="nw-list">
                  {next.first.map((s) => (
                    <li key={s.item.id + s.kind}>
                      <button onClick={() => onOpen(s.item.id)}>
                        <span className="mono">{dayName(s.date, today)}</span>
                        {s.kind === "deadline" ? "Due: " : ""}{presentTitle(s.item).title}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : <p className="recap-quiet">Nothing on the calendar yet. A clear week.</p>}
            </section>
          )}

          {!LOCAL && <section className="recap-card">
            <h3 className="group-label">Most active classes & clubs</h3>
            {recap.spaces.length ? (
              <ul className="busy-spaces">
                {recap.spaces.map((s) => (
                  <li key={s.id}>
                    <button onClick={() => onSpace(s.id)}>
                      <span>{s.name}</span>
                      <span className="mono muted">{s.count} {s.count === 1 ? "post" : "posts"}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="recap-quiet">No posts from your classes or clubs this week.</p>}
            {recap.posts + recap.filtered > 0 && (
              <p className="recap-note">
                PETHS Bulletin read {recap.posts + recap.filtered} new {recap.posts + recap.filtered === 1 ? "message" : "messages"} this week
                {recap.filtered ? ` and filtered out ${recap.filtered}` : ""}.
              </p>
            )}
          </section>}
        </div>
      </div>
    </>}
    </div>
  );
}

/** One line from Axi, built only from the recap's numbers. */
export function axiLine(r: RecapData): string {
  const when = r.isCurrent ? "So far this week" : "That week";
  const parts: string[] = [];
  if (r.finished.length) parts.push(`finished ${r.finished.length} ${r.finished.length === 1 ? "thing" : "things"}`);
  if (r.focusMinutes) parts.push(`focused for ${duration(r.focusMinutes)}`);
  if (!parts.length) {
    return r.isCurrent
      ? "A quiet week so far. Tick things off or run a focus session, and I'll keep score here."
      : "Nothing was ticked off or timed that week.";
  }
  let line = `${when} you ${parts.join(" and ")}.`;
  if (r.missed.length) line += ` ${r.missed.length === 1 ? "One deadline" : `${r.missed.length} deadlines`} slipped by. Worth a look below.`;
  else if (r.met.length) line += " Every deadline met!";
  return line;
}
