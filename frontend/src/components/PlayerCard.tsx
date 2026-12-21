/** Your level, XP bar, streak and badges, at a glance. */
import type { Progress } from "../lib/xp";
import { Icon } from "./Icon";
import "../styles/game.css";

export function PlayerCard({ progress, onRecap }: { progress: Progress; onRecap: () => void }) {
  const { level, title, into, size, streak, streakSafe, todayXp, badges, xp } = progress;
  const pct = Math.round((into / size) * 100);
  const earned = badges.filter((b) => b.earned);
  const next = badges.find((b) => !b.earned);
  return (
    <section className="player" aria-label="Your progress">
      <div className="player-top">
        <div className="player-ring" style={{ "--pct": pct } as React.CSSProperties} aria-label={`Level ${level}`}>
          <b>{level}</b>
        </div>
        <div className="player-who">
          <small>Level {level}</small>
          <b>{title}</b>
          <div className="player-bar" role="progressbar" aria-valuemin={0} aria-valuemax={size} aria-valuenow={into}
            aria-label={`${into} of ${size} XP to level ${level + 1}`}>
            <i style={{ width: `${Math.max(4, pct)}%` }} />
          </div>
          <span className="player-next">{size - into} XP to level {level + 1}</span>
        </div>
      </div>

      <div className="player-stats">
        <div className={streak ? "stat is-hot" : "stat"} title="School days in a row with work done. Weekends and days off don't count against you.">
          <span className="stat-flame" aria-hidden="true"><Flame lit={streak > 0} /></span>
          <b>{streak}</b><small>{streak === 1 ? "day streak" : "day streak"}</small>
          {streak > 0 && !streakSafe && <em>Do 1 thing today</em>}
        </div>
        <div className="stat is-xp">
          <span className="stat-bolt" aria-hidden="true"><Icon name="sparkle" size={20} /></span>
          <b>+{todayXp}</b><small>XP today</small>
        </div>
        <div className="stat is-total">
          <span className="stat-trophy" aria-hidden="true"><Icon name="trophy" size={20} /></span>
          <b>{xp.toLocaleString()}</b><small>total XP</small>
        </div>
      </div>

      <div className="player-badges" aria-label={`${earned.length} of ${badges.length} badges`}>
        {badges.map((b) => (
          <span key={b.id} className={b.earned ? "badge is-earned" : "badge"} title={b.earned ? b.name : `${b.name}: ${b.goal}`}>
            <Icon name={b.icon} size={16} />
          </span>
        ))}
      </div>
      {next && <p className="player-goal"><Icon name="locate" size={14} />Next badge: <b>{next.goal}</b></p>}

      <button className="player-recap" onClick={onRecap}>See my week <Icon name="arrow" size={14} /></button>
    </section>
  );
}

function Flame({ lit }: { lit: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <defs>
        <linearGradient id="flame-g" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor={lit ? "#ff3d6e" : "#5b566b"} />
          <stop offset=".6" stopColor={lit ? "#ff8a3d" : "#6d687c"} />
          <stop offset="1" stopColor={lit ? "#ffd23d" : "#7d788c"} />
        </linearGradient>
      </defs>
      <path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 1.5-5 3-6 0 2 1 3 2 3-1-3 0-6 1-9Z" fill="url(#flame-g)" />
      <path d="M12 13c.5 2 3 3 3 5.5a3 3 0 0 1-6 0c0-1.5 1-2.5 1.5-3 0 1 .5 1.5 1 1.5-.3-1.5 0-3 .5-4Z" fill={lit ? "#fff3b0" : "#8e899c"} />
    </svg>
  );
}
