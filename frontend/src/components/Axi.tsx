import type { Mood } from "../lib/buddy";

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
  return (
    <svg className={`axi axi-${mood}`} width={size} height={size * 0.88} viewBox="0 0 118 104" role="img"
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
      </g>
    </svg>
  );
}
