import { useId } from "react";

type P = [number, number];

/** A polygon with its corners rounded off by `r`, as an SVG path. */
function rounded(points: P[], r: number): string {
  const n = points.length;
  let d = "";
  for (let i = 0; i < n; i++) {
    const [px, py] = points[i];
    const [ax, ay] = points[(i - 1 + n) % n];
    const [bx, by] = points[(i + 1) % n];
    const la = Math.hypot(ax - px, ay - py) || 1;
    const lb = Math.hypot(bx - px, by - py) || 1;
    const ra = Math.min(r, la / 2), rb = Math.min(r, lb / 2);
    const inX = px + ((ax - px) / la) * ra, inY = py + ((ay - py) / la) * ra;
    const outX = px + ((bx - px) / lb) * rb, outY = py + ((by - py) / lb) * rb;
    d += `${i ? "L" : "M"}${inX.toFixed(1)} ${inY.toFixed(1)}Q${px.toFixed(1)} ${py.toFixed(1)} ${outX.toFixed(1)} ${outY.toFixed(1)}`;
  }
  return d + "Z";
}

const BUBBLES: [number, number, number][] = [
  [-.52, .35, 2.6], [-.3, .62, 1.6], [-.62, .7, 1.2], [.18, .3, 2.2], [.42, .55, 1.5],
  [.55, .28, 1.1], [-.12, .8, 1.3], [.3, .78, 2], [-.4, .2, 1.1], [.06, .5, 1],
];

/**
 * A glassy ice cube that melts as you study. The shape follows elapsed time:
 * corners round off, it slumps, and the puddle spreads. Only the drops, the
 * ripple and a slow glint use CSS time.
 */
export function IceMelt({ melt, dripping }: { melt: number; dripping: boolean }) {
  const id = useId().replace(/:/g, "");
  const url = (name: string) => `url(#${id}-${name})`;
  const m = Math.min(1, Math.max(0, melt));
  const s = m * m * (3 - 2 * m);

  // Cube geometry, around the middle of its base at (150, 214).
  const w = 76 * (1 - .32 * s);
  const wb = w * (1 + .16 * s);
  const d = w * .5;
  const h = 108 * (1 - .78 * m) + 4;
  const r = 5 + 24 * s;
  const top = 1 + .3 * s; // the top face sags into a dome
  const L: P = [-w, -h], R: P = [w, -h], B: P = [0, -h + d * top], T: P = [0, -h - d];
  const L2: P = [-wb, 0], R2: P = [wb, 0], B2: P = [0, d];
  const outline = rounded([L, T, R, R2, B2, L2], r);
  const left = rounded([L, B, B2, L2], r * .7);
  const right = rounded([B, R, R2, B2], r * .7);
  const lid = rounded([L, T, R, B], r * 1.1);

  const pool = 58 + 92 * Math.sqrt(m);
  const fade = m > .9 ? Math.max(0, 1 - (m - .9) * 10) : 1;
  const wet = .15 + .7 * m;

  return (
    <svg viewBox="0 0 300 300" className={dripping && m < .96 ? "ice is-dripping" : "ice"} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-left`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#d9f6ff" stopOpacity=".95" />
          <stop offset=".45" stopColor="#7cc4f0" stopOpacity=".82" />
          <stop offset="1" stopColor="#3e7fd0" stopOpacity=".9" />
        </linearGradient>
        <linearGradient id={`${id}-right`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#8fd3ff" stopOpacity=".85" />
          <stop offset=".55" stopColor="#3d7bd6" stopOpacity=".86" />
          <stop offset="1" stopColor="#24499e" stopOpacity=".95" />
        </linearGradient>
        <linearGradient id={`${id}-lid`} x1="0" y1="0" x2=".6" y2="1">
          <stop stopColor="#ffffff" />
          <stop offset=".55" stopColor="#d4f3ff" stopOpacity=".95" />
          <stop offset="1" stopColor="#9ad8ff" stopOpacity=".9" />
        </linearGradient>
        <linearGradient id={`${id}-sheen`} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#fff" stopOpacity="0" />
          <stop offset=".6" stopColor="#fff" stopOpacity=".5" />
          <stop offset="1" stopColor="#fff" stopOpacity=".05" />
        </linearGradient>
        <radialGradient id={`${id}-pool`} cx=".5" cy=".45" r=".6">
          <stop stopColor="#bdf2ff" stopOpacity=".75" />
          <stop offset=".55" stopColor="#5ea6ee" stopOpacity=".45" />
          <stop offset=".92" stopColor="#3a63b8" stopOpacity=".35" />
          <stop offset="1" stopColor="#c8f6ff" stopOpacity=".7" />
        </radialGradient>
        <radialGradient id={`${id}-bead`} cx=".3" cy=".3" r=".75">
          <stop stopColor="#fff" />
          <stop offset=".35" stopColor="#c6f0ff" stopOpacity=".9" />
          <stop offset="1" stopColor="#3c78c8" stopOpacity=".55" />
        </radialGradient>
        <radialGradient id={`${id}-glow`}>
          <stop stopColor="#8fe3ff" stopOpacity=".55" />
          <stop offset="1" stopColor="#8fe3ff" stopOpacity="0" />
        </radialGradient>
        <filter id={`${id}-soft`} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="9" /></filter>
        <filter id={`${id}-blur2`} x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.2" /></filter>
        <clipPath id={`${id}-cube`}><path d={outline} /></clipPath>
        <clipPath id={`${id}-water`}><ellipse rx={pool} ry={pool * .3} /></clipPath>
      </defs>

      {/* cold glow behind the cube */}
      <ellipse cx="150" cy={214 - h * .55} rx={w * 1.9} ry={h * .9 + 40} fill={url("glow")} opacity={fade * (1 - m * .6)} />

      {/* the puddle, with the cube reflected in it */}
      <g transform={`translate(150 ${214 + d * .7})`}>
        <ellipse rx={pool} ry={pool * .3} fill={url("pool")} />
        <g clipPath={url("water")} opacity={.35 * fade}>
          <g transform={`translate(0 ${-d * .7}) scale(1 -.55) translate(0 ${-d})`} filter={url("blur2")}>
            <path d={outline} fill="#7cc4f0" />
          </g>
        </g>
        <ellipse rx={pool} ry={pool * .3} fill="none" stroke="#dcfbff" strokeOpacity=".7" strokeWidth="1.4" />
        <path d={`M${-pool * .7} ${pool * .1}Q0 ${pool * .26} ${pool * .66} ${pool * .12}`} stroke="#fff" strokeOpacity=".45" strokeWidth="2" fill="none" strokeLinecap="round" />
        <ellipse className="ice-ripple" rx={pool * .55} ry={pool * .16} stroke="#d8f7ff" strokeWidth="1.3" fill="none" />
        {[[.82, .08, 4.5], [-.74, .14, 3.2], [.5, .22, 2.4], [-.9, .02, 2]].map(([x, y, b]) =>
          <ellipse key={x} cx={x * pool} cy={y * pool} rx={b * (.6 + m)} ry={b * .55 * (.6 + m)} fill={url("bead")} />)}
      </g>

      {/* the cube */}
      <g transform="translate(150 214)" opacity={fade}>
        <ellipse cx="0" cy={d * .55} rx={wb * 1.05} ry={d * .55} fill="#0e1f4a" opacity=".35" filter={url("blur2")} />
        <path d={outline} fill="#5c9fe4" opacity=".9" />
        <path d={left} fill={url("left")} />
        <path d={right} fill={url("right")} />
        <path d={lid} fill={url("lid")} />

        <g clipPath={url("cube")}>
          {/* cloudy frozen core, like real ice */}
          <ellipse cx={-w * .05} cy={-h * .45} rx={w * .55} ry={h * .32 + 6} fill="#fff" opacity={.42 * (1 - m)} filter={url("soft")} />
          {/* cracks inside */}
          <g stroke="#fff" strokeOpacity={.55 * (1 - m * .8)} strokeWidth="1.1" fill="none" strokeLinecap="round">
            <path d={`M${-w * .55} ${-h * .5}l${w * .18} ${h * .12}l${w * .06} ${h * .2}l${w * .14} ${h * .05}`} />
            <path d={`M${w * .25} ${-h * .7}l${w * .1} ${h * .16}l${-w * .05} ${h * .14}l${w * .12} ${h * .1}`} />
          </g>
          {/* trapped air bubbles */}
          {BUBBLES.map(([x, y, b], i) =>
            <circle key={i} cx={x * w} cy={-h * (1 - y) + d * .2} r={b * (1 - .4 * m)} fill="#fff" opacity={.75 * (1 - m * .7)} />)}
          {/* a wet film running down the sides as it melts */}
          <rect x={-wb} y={-h - d} width={wb * 2} height={h + d * 2} fill={url("sheen")} opacity={wet * .55} />
          <path d={`M${-w * .7} ${-h + 6}q-3 ${h * .4} 2 ${h * .85}M${w * .5} ${-h + 10}q3 ${h * .35} -1 ${h * .8}`}
            stroke="#fff" strokeOpacity={wet * .5} strokeWidth="2.4" fill="none" strokeLinecap="round" />
        </g>

        {/* edges catching the light */}
        <path d={outline} fill="none" stroke="#e8fcff" strokeOpacity=".85" strokeWidth="1.6" />
        <path d={`M${B[0]} ${B[1] + r * .5}L${B2[0]} ${B2[1] - r * .7}`} stroke="#fff" strokeOpacity=".75" strokeWidth="2" strokeLinecap="round" />
        <path d={`M${L[0] + r} ${L[1] + 2}L${B[0] - r * .8} ${B[1] - 2}`} stroke="#fff" strokeOpacity=".9" strokeWidth="2.4" strokeLinecap="round" />
        <path d={`M${-w * .5} ${-h - d * .25}Q${-w * .15} ${-h - d * .65} ${w * .2} ${-h - d * .55}`} stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none" opacity=".85" />
        <circle className="ice-glint" cx={-w * .48} cy={-h - d * .2} r="3.4" fill="#fff" />
        {/* beads of water clinging to the sides */}
        {[[-.55, .45, 3.4], [.42, .6, 2.8], [-.2, .78, 2.2], [.68, .3, 2]].map(([x, y, b]) =>
          <ellipse key={x} cx={x * w} cy={-h * (1 - y)} rx={b * m * 1.2 + .01} ry={b * 1.3 * m * 1.2 + .01} fill={url("bead")} />)}
      </g>

      {/* drops falling off the bottom edge */}
      {[[-.72, .1], [.35, .55], [.8, .12]].map(([x, y], i) =>
        <g key={x} transform={`translate(${150 + x * wb} ${214 + y * d})`}>
          <path className={`drop d${i + 1}`} d="M0 -9Q-6 2 0 4Q6 2 0 -9" fill={url("bead")} />
        </g>)}
    </svg>
  );
}
