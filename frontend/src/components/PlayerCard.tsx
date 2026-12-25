import { XP, type Progress } from "../lib/xp";
import { Icon } from "./Icon";
import { Sticker } from "./Sticker";
import { savePrefs, usePrefs } from "../lib/prefs";
import "../styles/game.css";

/** A ticket to the full badge collection in Recap. */
export function PlayerCard({ progress, onRecap }: { progress: Progress; onRecap: () => void }) {
  const { level, title, into, size, streak, todayXp, badges, quests } = progress;
  const cleared = quests.filter(q => q.done).length;
  const swept = cleared === quests.length;
  const compact = usePrefs().compactGame;
  return (
    <section className={compact ? "player is-compact" : "player"} aria-label="Your progress">
      <div className="pass-heading">
        <Sticker page="recap" />
        <div><small>Level {level}</small><b>{title}</b></div>
        <span>+{todayXp} XP today</span>
        <button className="pass-fold" aria-expanded={!compact} onClick={() => savePrefs({ compactGame: !compact })}
          title={compact ? "Show quests and badges" : "Show less"}>
          <Icon name="chevronRight" size={16} />
          <span className="sr-only">{compact ? "Show quests and badges" : "Show less"}</span>
        </button>
      </div>
      <progress value={into} max={size} aria-label={`${size - into} XP to level ${level + 1}`} />
      <div className="pass-status">
        <span>{into} / {size} XP</span>
        <span title="School days in a row. Days off don’t break your streak."><Icon name="flame" size={16} />{streak} day streak</span>
      </div>
      {!compact && <>
      <div className={swept ? "quests is-swept" : "quests"} role="group" aria-label="Daily quests">
        <div className="quests-head">
          <b>{swept ? "Daily sweep!" : "Daily quests"}</b>
          <span>{swept ? `+${XP.sweep} XP bonus` : `${cleared}/${quests.length} · sweep for +${XP.sweep}`}</span>
        </div>
        <ul>
          {quests.map(q => (
            <li key={q.id} className={q.done ? "is-done" : undefined}>
              <span className="quest-tick" aria-hidden="true">{q.done && <Icon name="check" size={13} />}</span>
              <span className="quest-label">{q.label}</span>
              {q.need > 1 && !q.done && <small>{q.have}/{q.need}</small>}
              <span className="sr-only">{q.done ? "done" : "not done yet"}</span>
            </li>
          ))}
        </ul>
      </div>
      <button onClick={onRecap}>
        {badges.filter(b => b.earned).length} / {badges.length} badges
        <b>My recap <Icon name="arrow" size={15} /></b>
      </button>
      </>}
    </section>
  );
}
