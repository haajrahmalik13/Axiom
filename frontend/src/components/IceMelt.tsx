/**
 * Study until the ice melts. A block of ice, drawn in code, that melts in
 * step with the focus timer: it shrinks and slumps, its corners soften, a
 * puddle spreads underneath and drops fall while the timer runs. In a break
 * the ice freezes back, ready for the next round.
 *
 * `melt` is 0 (a fresh block) to 1 (all water). Everything is worked out from
 * it, so a paused timer, a reload or a closed laptop always shows the right
 * amount of ice. The light layering on the faces does the "3D".
 */
export function IceMelt({ melt, dripping }: { melt: number; dripping: boolean }) {
  const m = Math.min(1, Math.max(0, melt));
  // Eased so the block keeps its shape for a while, then slumps faster near the end.
  const e = m * m * (3 - 2 * m);
  const cx = 150, ground = 214;
  const a = 74 * (1 - 0.5 * e);           // half the width across the corners
  const b = a * 0.5;                       // isometric depth
  const h = Math.max(4, 104 * (1 - 0.92 * e) * (1 - 0.18 * m)); // height
  const round = 5 + 22 * e;                // softer corners as it melts

  const BF = [cx, ground], BL = [cx - a, ground - b], BR = [cx + a, ground - b];
  const TF = [cx, ground - h], TL = [cx - a, ground - b - h], TR = [cx + a, ground - b - h], TB = [cx, ground - 2 * b - h];
  const pts = (...p: number[][]) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const outline = pts(BL, BF, BR, TR, TB, TL);

  const puddle = 44 + 92 * m;             // the puddle grows as the ice goes
  const gone = m >= 0.995;

  return (
    <svg className={`ice${dripping && !gone ? " is-dripping" : ""}`} viewBox="0 0 300 300" aria-hidden="true">
      <defs>
        <linearGradient id="ice-left" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#CFEFFF" stopOpacity="0.95" />
          <stop offset="1" stopColor="#7CC4F2" stopOpacity="0.85" />
        </linearGradient>
        <linearGradient id="ice-right" x1="1" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9FD6FA" stopOpacity="0.9" />
          <stop offset="1" stopColor="#4E9FDB" stopOpacity="0.85" />
        </linearGradient>
        <linearGradient id="ice-top" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#D8F1FF" />
        </linearGradient>
        <radialGradient id="ice-puddle" cx="0.5" cy="0.45" r="0.6">
          <stop offset="0" stopColor="#BFE6FF" stopOpacity="0.55" />
          <stop offset="0.7" stopColor="#7CC4F2" stopOpacity="0.28" />
          <stop offset="1" stopColor="#7CC4F2" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="ice-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#9FD6FA" stopOpacity="0.32" />
          <stop offset="1" stopColor="#9FD6FA" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* A cold glow behind the block, fading as it melts. */}
      <ellipse cx={cx} cy={ground - 60} rx={130} ry={110} fill="url(#ice-glow)" opacity={1 - 0.7 * m} />

      {/* The puddle, with a slow ripple. */}
      <ellipse cx={cx} cy={ground + 4} rx={puddle} ry={puddle * 0.3} fill="url(#ice-puddle)" />
      <ellipse className="ice-ripple" cx={cx} cy={ground + 4} rx={puddle * 0.6} ry={puddle * 0.18}
        fill="none" stroke="#CFEFFF" strokeOpacity="0.35" strokeWidth="1.5" />
      <ellipse cx={cx - puddle * 0.25} cy={ground + 1} rx={puddle * 0.22} ry={puddle * 0.045} fill="#FFFFFF" opacity={0.18 + 0.2 * m} />

      {!gone && (
        <g className="ice-block">
          {/* The rounded silhouette underneath softens every corner. */}
          <polygon points={outline} fill="#8CCBF4" fillOpacity="0.55" stroke="#8CCBF4" strokeOpacity="0.55"
            strokeWidth={round} strokeLinejoin="round" />
          <polygon points={pts(BL, BF, TF, TL)} fill="url(#ice-left)" stroke="url(#ice-left)" strokeWidth={round * 0.6} strokeLinejoin="round" />
          <polygon points={pts(BF, BR, TR, TF)} fill="url(#ice-right)" stroke="url(#ice-right)" strokeWidth={round * 0.6} strokeLinejoin="round" />
          <polygon points={pts(TL, TF, TR, TB)} fill="url(#ice-top)" stroke="url(#ice-top)" strokeWidth={round * 0.6} strokeLinejoin="round" />

          {/* Light inside the ice: a frosted core, cracks and a bright edge. */}
          <polygon points={pts(
            [cx - a * 0.55, ground - b * 0.6 - h * 0.2], [cx - a * 0.1, ground - b * 0.1 - h * 0.2],
            [cx - a * 0.1, ground - b * 0.1 - h * 0.75], [cx - a * 0.55, ground - b * 0.6 - h * 0.75])}
            fill="#FFFFFF" opacity={0.22 * (1 - m)} />
          <path d={`M${cx + a * 0.25} ${ground - b * 0.55 - h * 0.2} l${a * 0.18} ${-h * 0.28} l${-a * 0.08} ${-h * 0.2}`}
            fill="none" stroke="#FFFFFF" strokeOpacity={0.28 * (1 - m)} strokeWidth="1.2" strokeLinecap="round" />
          <path d={`M${TL[0] + 6} ${TL[1] + 3} L${TF[0]} ${TF[1] - 1} L${TR[0] - 6} ${TR[1] + 3}`}
            fill="none" stroke="#FFFFFF" strokeOpacity="0.9" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d={`M${TL[0] + 3} ${TL[1] + 8} L${BL[0] + 3} ${BL[1] - 6}`}
            stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="2" strokeLinecap="round" />
          {/* Meltwater pooling on top. */}
          <ellipse cx={cx} cy={TF[1] - b} rx={a * 0.55 * m} ry={b * 0.42 * m} fill="#FFFFFF" opacity={0.28 * m} />

          {/* Drops running down and falling into the puddle. */}
          <g className="ice-drops" fill="#BFE6FF">
            <path className="drop d1" d={`M${BL[0] + a * 0.35} ${BL[1] + b * 0.35 - 4} q3 5 0 7 q-3 -2 0 -7Z`} />
            <path className="drop d2" d={`M${BF[0] + 2} ${BF[1] - 4} q3 5 0 7 q-3 -2 0 -7Z`} />
            <path className="drop d3" d={`M${BR[0] - a * 0.3} ${BR[1] + b * 0.3 - 4} q3 5 0 7 q-3 -2 0 -7Z`} />
          </g>
        </g>
      )}
    </svg>
  );
}
