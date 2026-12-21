import type { Progress } from "../lib/xp";
import { Icon } from "./Icon";
import { Sticker } from "./Sticker";
import "../styles/game.css";

/** A ticket to the full badge collection in Recap. */
export function PlayerCard({ progress, onRecap }: { progress: Progress; onRecap: () => void }) {
  const { level, title, into, size, streak, todayXp, badges } = progress;
  return (
    <section className="player" aria-label="Your progress">
      <div className="pass-heading">
        <Sticker page="recap" />
        <div><small>Level {level}</small><b>{title}</b></div>
        <span>+{todayXp} XP today</span>
      </div>
      <progress value={into} max={size} aria-label={`${size - into} XP to level ${level + 1}`} />
      <div className="pass-status">
        <span>{into} / {size} XP</span>
        <span title="School days in a row. Days off don’t break your streak."><Icon name="flame" size={16} />{streak} day streak</span>
      </div>
      <button onClick={onRecap}>
        {badges.filter(b => b.earned).length} / {badges.length} badges
        <b>My recap <Icon name="arrow" size={15} /></b>
      </button>
    </section>
  );
}
