import type { Mood } from "../lib/buddy";
import { candlesLit, useHoliday, type Hat } from "../lib/holidays";
import { todayISO } from "../lib/time";
import { Shape } from "./festiveShapes";

/**
 * Pip, the PETHS Bulletin push pin: a slim iris pin with a round cap, a soft
 * body, a wide rim and a short needle, in the app's own night colours.
 * Calm: open eyes. Happy: smiling closed eyes. Curious: one raised brow.
 * Surprised: wide eyes (when you pick Pip up).
 * Drawn, not an image, so it stays sharp at any size. The eyes follow
 * --look-x and --look-y when they're set. (The component keeps its old
 * name, Axi, so nothing that uses it has to change.)
 */
export function Axi({ mood = "calm", size = 96 }: { mood?: Mood; size?: number }) {
  const ink = "#1B1433";
  const { holiday } = useHoliday();
  return (
    <svg className={`axi axi-${mood}`} overflow="visible" width={size} height={size * 0.88} viewBox="0 0 118 104" role="img"
      aria-label={mood === "happy" ? "Pip, smiling" : mood === "curious" ? "Pip, curious" : mood === "surprised" ? "Pip, surprised" : "Pip"}>
      <defs>
        <linearGradient id="pip-body" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#CBC2FF" />
          <stop offset="0.45" stopColor="#A493FF" />
          <stop offset="1" stopColor="#6F5BE3" />
        </linearGradient>
        <linearGradient id="pip-cap" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#E4DEFF" />
          <stop offset="1" stopColor="#9C8BFA" />
        </linearGradient>
        <linearGradient id="pip-needle" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#F4F1FF" />
          <stop offset="1" stopColor="#9C95BE" />
        </linearGradient>
      </defs>
      <ellipse className="axi-shadow" cx="59" cy="100" rx="17" ry="2.8" fill="#0B0714" opacity="0.4" />
      <g className="axi-body">
        <path className="axi-needle" d="M57.2 82h3.6l-1.3 16.2a.5.5 0 0 1-1 0Z" fill="url(#pip-needle)" />
        <path className="axi-arm axi-arm-l" d="M43 55q-7 4-8.5 11" fill="none" stroke="#8C79F2" strokeWidth="5" strokeLinecap="round" />
        <path className="axi-arm axi-arm-r" d="M75 55q7 4 8.5 11" fill="none" stroke="#7E6AEB" strokeWidth="5" strokeLinecap="round" />
        {/* The rim, the body (a little narrower at the waist), then the cap. */}
        <ellipse cx="59" cy="81" rx="21" ry="6" fill="#4D3CB4" />
        <ellipse cx="59" cy="79.4" rx="19" ry="4.4" fill="#6A57DC" />
        <path d="M42 27c-.6 17 1.4 33 5.6 50h22.8c4.2-17 6.2-33 5.6-50Z" fill="url(#pip-body)" />
        <path d="M46.5 32c-.3 13 .8 26 3.6 39" fill="none" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" opacity="0.38" />
        <ellipse cx="59" cy="25.5" rx="24" ry="9" fill="#7C68EC" />
        <ellipse cx="59" cy="22.5" rx="21.5" ry="7" fill="url(#pip-cap)" />
        <ellipse cx="51" cy="20.5" rx="6" ry="2.2" fill="#FFFFFF" opacity="0.7" />

        <ellipse cx="48.5" cy="55" rx="4" ry="2.4" fill="#FF8FA3" opacity="0.45" />
        <ellipse cx="69.5" cy="55" rx="4" ry="2.4" fill="#FF8FA3" opacity="0.45" />

        <g className="axi-look">
          {mood === "happy" ? (
            <path d="M48.5 46.5q3.5-4.5 7 0M62.5 46.5q3.5-4.5 7 0" fill="none" stroke={ink} strokeWidth="3" strokeLinecap="round" />
          ) : (
            <g className="axi-eyes">
              {[52, 66].map((cx) => (
                <g key={cx}>
                  <ellipse cx={cx} cy="45" rx={mood === "surprised" ? 4.3 : 3.6} ry={mood === "surprised" ? 5.4 : 4.6} fill={ink} />
                  <circle cx={cx + 1.3} cy="43.2" r="1.5" fill="#FFFFFF" />
                </g>
              ))}
            </g>
          )}
        </g>
        {mood === "curious" && <path d="M62.5 36.5q3.6-2.6 7.2-.6" fill="none" stroke={ink} strokeWidth="2.5" strokeLinecap="round" />}
        {mood === "happy" ? (
          <path d="M55 53q4 5.5 8 0Z" fill={ink} />
        ) : mood === "surprised" ? (
          <ellipse cx="59" cy="55" rx="2.2" ry="2.8" fill={ink} />
        ) : (
          <path d={mood === "curious" ? "M57 55q2 1 4 0" : "M56 53.5q3 3 6 0"} fill="none" stroke={ink} strokeWidth="2.5" strokeLinecap="round" />
        )}
        {holiday?.quiet && holiday.motif !== "candle" && <g transform="translate(62 60) scale(.36)"><Shape motif={holiday.motif} colors={holiday.colors} /></g>}
        {holiday?.hold && <g transform="translate(72 56) scale(.86)"><Shape motif={holiday.hold} colors={holiday.colors} lit={holiday.hold === "menorah" ? candlesLit(todayISO(), new Date().getHours() * 60) : 1} /></g>}
        {holiday?.hat && <Hats hat={holiday.hat} colors={holiday.colors} />}
      </g>
    </svg>
  );
}

/** What Pip wears on a holiday. The cap it sits on is about 43 wide, centred on 59, 22. */
function Hats({ hat, colors: [a, b, c] }: { hat: Hat; colors: readonly [string, string, string] }) {
  switch (hat) {
    case "santa": return <g><path d="M38 21C42 4 62-6 80 6c4 3 6 8 7 13l-5 1c-1-3-3-6-6-7 3 3 4 5 4 9z" fill="#e5484d" /><path d="M44 12c6-8 16-11 26-8" stroke="#ff8a8a" strokeWidth="2" fill="none" strokeLinecap="round" opacity=".7" /><rect x="34" y="17" width="50" height="9" rx="4.5" fill="#fff7ef" /><circle cx="86" cy="21" r="5" fill="#fff7ef" /></g>;
    case "party": return <g><path d="M44 22L60-3l15 25q-15 5-31 0z" fill={a} /><path d="M50 13l15 6M55 5l15 9" stroke={b} strokeWidth="3.5" /><circle cx="60" cy="-1" r="4.5" fill={c} /></g>;
    case "bunny": return <g><path d="M47 21C38 8 40-4 46-4s9 12 7 24zM71 21c9-13 7-25 1-25s-9 12-7 24z" fill="#fff4f8" /><path d="M48 17C43 8 44 1 46.5 1S51 9 50.5 17zM70 17c5-9 4-16 1.5-16S67 9 67.5 17z" fill={a} /></g>;
    case "witch": return <g><ellipse cx="59" cy="20" rx="33" ry="6.5" fill="#2b2140" /><path d="M42 19C48 8 52 0 66-4c-3 5 0 7 4 8-1 5 3 11 6 15-10 4-24 4-34 0z" fill="#3a2c57" /><path d="M43 17c10 4 23 4 32 0l1 3c-10 4-24 4-34 0z" fill={a} /></g>;
    case "toque": return <g><path d="M38 21C38 4 80 4 80 21z" fill={a} /><path d="M48 9c-3 4-4 8-4 12M59 7v14M70 9c3 4 4 8 4 12" stroke="#1B1433" strokeOpacity=".22" strokeWidth="2" fill="none" /><rect x="35" y="17" width="48" height="8" rx="4" fill="#fff7ef" /><circle cx="59" cy="5" r="6" fill="#fff7ef" /></g>;
    case "flowers": return <g>{[[39, 23, a], [49, 26, b], [59, 27, c], [69, 26, a], [79, 23, b]].map(([x, y, color]) => <g key={String(x)}>{[0, 72, 144, 216, 288].map((r) => <circle key={r} cx={Number(x)} cy={Number(y) - 3.5} r="3.2" fill={String(color)} transform={`rotate(${r} ${x} ${y})`} />)}<circle cx={Number(x)} cy={Number(y)} r="2.2" fill="#fff6cf" /></g>)}</g>;
    case "leprechaun": return <g><ellipse cx="59" cy="20" rx="30" ry="6" fill="#2f9b57" /><path d="M43 20l-2-20q18-5 36 0l-2 20q-16 5-32 0z" fill="#3fb96b" /><path d="M42.5 13q16 5 33 0l-.6 7q-16 5-32 0z" fill="#23402f" /><rect x="54" y="13" width="10" height="9" rx="1.5" fill="none" stroke="#ffd15c" strokeWidth="2.5" /></g>;
    case "grad": return <g><path d="M44 12h30v10q-15 6-30 0z" fill="#33264f" /><path d="M59-2l32 11-32 11L27 9z" fill="#44346a" /><path d="M59 9l24 3v11" stroke={a} strokeWidth="2" fill="none" /><circle cx="83" cy="24" r="3" fill={a} /></g>;
  }
}
