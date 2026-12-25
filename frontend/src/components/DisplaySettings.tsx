import { useEffect, useRef } from "react";
import { savePrefs, usePrefs, type IntroWhen, type Motion } from "../lib/prefs";
import { HOLIDAYS, previewHoliday, previewed, refreshHoliday, useHoliday } from "../lib/holidays";
import { Icon } from "./Icon";
import "../styles/account.css";

const deviceCalm = () => typeof window.matchMedia === "function"
  && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Motion, Pip, the welcome at the doors and the XP card: saved on this device. */
export function DisplaySettings({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const prefs = usePrefs();
  useHoliday(); // redraw when a preview is picked

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog ref={dialog} className="account-dialog display-dialog" onClose={onClose} aria-labelledby="display-title"
      onClick={(event) => { if (event.target === dialog.current) onClose(); }}>
      <div className="ad-body">
        <header className="ad-head">
          <div>
            <h2 id="display-title">Display</h2>
            <p className="muted">Saved on this device.</p>
          </div>
          <button className="ad-close" onClick={onClose} aria-label="Close"><Icon name="x" size={16} /></button>
        </header>

        <fieldset className="ds-group">
          <legend>Animations</legend>
          <Choice<Motion> name="motion" value={prefs.motion} onPick={(motion) => savePrefs({ motion })}
            options={[["full", "Full"], ["calm", "Calm"]]} />
          <p className="ds-hint">
            {deviceCalm()
              ? "Your device asks for less motion, so things stay still either way."
              : "Calm keeps the scenes, Pip and the ice cube still, and skips the walk to the doors."}
          </p>
        </fieldset>

        <fieldset className="ds-group">
          <legend>Welcome at the doors</legend>
          <Choice<IntroWhen> name="intro" value={prefs.intro} onPick={(intro) => savePrefs({ intro })}
            options={[["daily", "Once a day"], ["visit", "Every visit"], ["off", "Off"]]} />
          <button className="text-btn ds-replay" onClick={() => window.location.assign("/?intro")}>
            <Icon name="play" size={13} />Play it now
          </button>
        </fieldset>

        <div className="ds-group">
          <Switch label="Show Pip" hint="Your push-pin buddy, with what's next and the focus timer."
            on={prefs.pip} onChange={(pip) => savePrefs({ pip })} />
          <Switch label="Quests and badges on Today" hint="Off shows only your level, XP and streak."
            on={!prefs.compactGame} onChange={(on) => savePrefs({ compactGame: !on })} />
          <Switch label="Holiday decorations" hint="Snow, lanterns, fireworks and more on celebrations through the year."
            on={prefs.holidays} onChange={(holidays) => { savePrefs({ holidays }); refreshHoliday(); }} />
          <label className="ds-preview">
            <span><b>Try a holiday on</b><small>Lasts until you reload.</small></span>
            <select value={previewed() ?? ""} onChange={(event) => previewHoliday(event.target.value || null)}>
              <option value="">Today</option>
              {HOLIDAYS.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
            </select>
          </label>
        </div>
      </div>
    </dialog>
  );
}

function Choice<T extends string>({ name, value, options, onPick }: {
  name: string; value: T; options: [T, string][]; onPick: (value: T) => void;
}) {
  return (
    <div className="ds-choice">
      {options.map(([id, label]) => (
        <label key={id}>
          <input type="radio" name={name} value={id} checked={value === id} onChange={() => onPick(id)} />
          <span>{label}</span>
        </label>
      ))}
    </div>
  );
}

function Switch({ label, hint, on, onChange }: { label: string; hint: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="ds-switch">
      <span><b>{label}</b><small>{hint}</small></span>
      <input type="checkbox" role="switch" checked={on} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}
