import type { Mood } from "../lib/buddy";

/**
 * Pip, the PETHS Bulletin push pin: the pin that holds your day to the board.
 * Calm: open eyes. Happy: smiling closed eyes. Curious: one raised brow.
 * Drawn, not an image, so it stays sharp at any size. (The component keeps its
 * old name, Axi, so nothing that uses it has to change.)
 */
export function Axi({ mood = "calm", size = 96 }: { mood?: Mood; size?: number }) {
  return (
    <svg className={`axi axi-${mood}`} width={size} height={size * 0.88} viewBox="0 0 118 104" role="img"
      aria-label={mood === "happy" ? "Pip, smiling" : mood === "curious" ? "Pip, curious" : "Pip"}>
      <defs>
        <linearGradient id="pip-body" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFA6B7" />
          <stop offset="1" stopColor="#F2708A" />
        </linearGradient>
      </defs>
      <g className="axi-body">
        {/* The needle, then the pin itself: a round cap, a soft body and a wide base. */}
        <path d="M56.5 80h5L59.6 101a.6.6 0 0 1-1.2 0Z" fill="#CFC8E6" />
        <path d="M30 76c0-7 13-11 29-11s29 4 29 11-13 9-29 9-29-2-29-9Z" fill="#D95A76" />
        <path d="M36 24c-1 18 2 33 6 44h34c4-11 7-26 6-44Z" fill="url(#pip-body)" />
        <ellipse cx="59" cy="22" rx="28" ry="11" fill="#FF8FA3" />
        <ellipse cx="59" cy="19.5" rx="22" ry="6.5" fill="#FFC4D0" />
        <path d="M43 30c-1 12 0 22 3 32" fill="none" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" opacity="0.45" />
        {mood === "happy" ? (
          <path d="M45 45q6-7 12 0M63 45q6-7 12 0" fill="none" stroke="#3A1426" strokeWidth="4" strokeLinecap="round" />
        ) : (
          <g className="axi-eyes">
            <circle cx="51" cy="44" r="5.5" fill="#3A1426" />
            <circle cx="69" cy="44" r="5.5" fill="#3A1426" />
            <circle cx="53" cy="42" r="1.9" fill="#FFFFFF" />
            <circle cx="71" cy="42" r="1.9" fill="#FFFFFF" />
          </g>
        )}
        {mood === "curious" && <path d="M63 33q6-4 12-1" fill="none" stroke="#3A1426" strokeWidth="3.2" strokeLinecap="round" />}
        <path d={mood === "curious" ? "M55 56q4 2.5 8 0" : "M53 54q6 6.5 12 0"} fill="none" stroke="#3A1426" strokeWidth="3.6" strokeLinecap="round" />
        <circle cx="44" cy="53" r="4.5" fill="#FFFFFF" opacity="0.35" />
        <circle cx="74" cy="53" r="4.5" fill="#FFFFFF" opacity="0.35" />
      </g>
    </svg>
  );
}
