import { useRef } from "react";
import * as focus from "../lib/focus";
import { Icon } from "./Icon";

export interface StudyClockProps {
  timer: focus.Timer;
  now: number;
  onChange: (timer: focus.Timer) => void;
}

export function StudyClock({ timer, now, onChange }: StudyClockProps) {
  const picker = useRef<HTMLDialogElement>(null);
  const running = focus.running(timer);
  const left = focus.remaining(timer, now);
  const idle = !running && timer.left === timer.length && timer.phase === "focus";
  const label = timer.phase === "focus" ? "Focus" : "Break";
  const setup = (preset: keyof typeof focus.PRESETS) => {
    picker.current?.close();
    onChange(focus.start(focus.fresh(preset, timer.itemId, timer.rounds, timer.custom), Date.now()));
  };
  return <div className="study-clock">
    {idle ? <button className="clock-btn" onClick={() => picker.current?.showModal()}><Icon name="timer" size={19}/>Focus timer</button>
      : <button className="clock-btn is-ticking" aria-label={(running ? "Pause " : "Resume ") + label.toLowerCase() + " timer"}
          onClick={() => onChange(running ? focus.pause(timer, Date.now()) : focus.start(timer, Date.now()))}>
          <svg width="25" height="25" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="10" stroke="currentColor" opacity=".2" fill="none" strokeWidth="2.5"/>
            <circle cx="12" cy="12" r="10" stroke="currentColor" fill="none" strokeWidth="2.5" pathLength="100"
              strokeDasharray="100" strokeDashoffset={100 * (1 - left/timer.length)} transform="rotate(-90 12 12)"/>
          </svg>
          <span>{running ? label : "Paused"} <b>{focus.clock(left)}</b></span>
          <Icon name={running ? "pause" : "play"}/>
        </button>}
    <dialog ref={picker} className="study-pop" aria-label="Focus timer">
      <div className="study-pop-title"><h2>How long do you have?</h2>
        <button className="icon-btn" aria-label="Close timer" onClick={() => picker.current?.close()}><Icon name="x" size={19}/></button>
      </div>
      <p>Your timer stays with you across PETHS Bulletin. A break starts when the session ends.</p>
      {(Object.keys(focus.PRESETS) as (keyof typeof focus.PRESETS)[]).map(key => {
        const plan = focus.PRESETS[key];
        const rest = (timer.rounds + 1) % plan.every ? plan.short : plan.long;
        return <button className="study-pop-row" key={key} onClick={() => setup(key)}>
          <Icon name="timer" size={21}/><span><b>{plan.focus} min focus</b><small>Then a {rest} min break</small></span><Icon name="play" size={18}/>
        </button>;
      })}
    </dialog>
  </div>;
}
