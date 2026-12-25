/** The string of decorations over Today, and the greeting you can tap. */
import { candlesLit, type Holiday } from "../lib/holidays";
import { usePrefs, prefersCalm } from "../lib/prefs";
import { todayISO } from "../lib/time";
import { cx } from "./ui";
import { MotifIcon, Shape } from "./festiveShapes";
import { party } from "./HolidayFx";

const STEP = 64;   // px between decorations
const COUNT = 48;  // enough for a very wide window; the rest is cut off

/** Lights, lanterns, leaves... on a drooping string. */
export function Garland({ holiday }: { holiday: Holiday }) {
  const [a, b, c] = holiday.colors;
  const turns = [[a, b, c], [b, c, a], [c, a, b]] as const;
  // Things that only look right in their own colours don't take turns.
  const own = ["pumpkin", "globe", "pie", "menorah", "fanous", "crescent", "diya"].includes(holiday.motif);
  const swag = STEP * 4;
  const drop = (x: number) => { const t = (x % swag) / swag; return 6 + 4 * 16 * t * (1 - t); };
  let string = "M0 6";
  for (let x = 0; x < STEP * COUNT; x += swag) string += `Q${x + swag / 2} 38 ${x + swag} 6`;
  return (
    <svg className="garland" width={STEP * COUNT} height="64" aria-hidden="true">
      <path d={string} fill="none" stroke="#efe3cf" strokeOpacity=".55" strokeWidth="1.6" />
      {Array.from({ length: COUNT }, (_, i) => {
        const x = STEP * (i + 0.5);
        return (
          <g key={i} transform={`translate(${x - 13} ${drop(x) - 1}) scale(.82)`}>
            <g className="garland-bit" style={{ animationDelay: `${(i % 5) * -0.7}s` }}>
              <Shape motif={holiday.motif} colors={own ? turns[0] : turns[i % 3]} lit={8} />
            </g>
          </g>
        );
      })}
    </svg>
  );
}

/** "Merry Christmas!": tap it for the big version. Quiet days are only words. */
export function HolidayGreeting({ holiday, also }: { holiday: Holiday; also: Holiday[] }) {
  const calm = prefersCalm(usePrefs());
  const now = new Date();
  const lit = candlesLit(todayISO(), now.getHours() * 60 + now.getMinutes());
  const inside = <><MotifIcon motif={holiday.motif} colors={holiday.colors} lit={lit} size={22} /><span>{holiday.hello}</span></>;
  return (
    <div className={cx("holiday-hello", holiday.quiet && "is-quiet")}>
      {holiday.quiet || calm ? <span className="hello-chip" title={holiday.name}>{inside}</span>
        : <button className="hello-chip" title="Tap to celebrate" onClick={() => party(holiday)}>{inside}</button>}
      {also.length > 0 && <small>Also {also.map((h) => h.name).join(", ")}</small>}
    </div>
  );
}
