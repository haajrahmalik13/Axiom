import type { Mood } from "../lib/buddy";

/**
 * Axi, the YR Bulletin mountain. Calm: open eyes. Happy: smiling closed eyes.
 * Curious: one raised brow. Drawn, not an image, so it stays sharp at any size.
 */
export function Axi({ mood = "calm", size = 96 }: { mood?: Mood; size?: number }) {
  return (
    <svg className={`axi axi-${mood}`} width={size} height={size * 0.88} viewBox="0 0 118 104" role="img"
      aria-label={mood === "happy" ? "Axi, smiling" : mood === "curious" ? "Axi, curious" : "Axi"}>
      <g className="axi-body">
        <path d="M59 6c4 0 7 2 9 6l42 72c4 7-1 16-9 16H17c-8 0-13-9-9-16l42-72c2-4 5-6 9-6Z" fill="#8B7CFF" />
        <path d="M59 6c4 0 7 2 9 6l12 21c-6 5-13 2-21 2s-15 3-21-2l12-21c2-4 5-6 9-6Z" fill="#F5F3FB" />
        <path d="M17 100h84c8 0 13-9 9-16l-10-17c-14 18-66 18-82 0L8 84c-4 7 1 16 9 16Z" fill="#7A6AF0" opacity="0.55" />
        {mood === "happy" ? (
          <path d="M39 60q7-8 14 0M65 60q7-8 14 0" fill="none" stroke="#1A1433" strokeWidth="4.5" strokeLinecap="round" />
        ) : (
          <g className="axi-eyes">
            <circle cx="46" cy="59" r="6.5" fill="#1A1433" />
            <circle cx="72" cy="59" r="6.5" fill="#1A1433" />
            <circle cx="48.5" cy="56.5" r="2.2" fill="#FFFFFF" />
            <circle cx="74.5" cy="56.5" r="2.2" fill="#FFFFFF" />
          </g>
        )}
        {mood === "curious" && <path d="M65 46q7-5 14-1" fill="none" stroke="#1A1433" strokeWidth="3.5" strokeLinecap="round" />}
        <path d={mood === "curious" ? "M53 74q6 3 12 0" : "M50 72q9 9 18 0"} fill="none" stroke="#1A1433" strokeWidth="4" strokeLinecap="round" />
        <circle cx="35" cy="70" r="5.5" fill="#FF9EC0" opacity="0.75" />
        <circle cx="83" cy="70" r="5.5" fill="#FF9EC0" opacity="0.75" />
      </g>
    </svg>
  );
}
