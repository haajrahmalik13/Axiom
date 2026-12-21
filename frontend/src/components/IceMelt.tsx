import { useId } from "react";

/** All geometry follows elapsed study time. Only the falling drops use CSS time. */
export function IceMelt({ melt, dripping }: { melt: number; dripping: boolean }) {
  const id = useId();
  const paint = (name: string) => `url(#${id}-${name})`;
  const m = Math.min(1, Math.max(0, melt));
  const slump = m * m * (3 - 2 * m);
  const width = 1 - .46 * slump;
  const height = 1 - .54 * m - .44 * slump;
  const pool = .5 + .5 * Math.sqrt(m);
  const edge = "M-81 -132 Q-83 -142 -68 -148 L-13 -173 Q0 -179 14 -173 L71 -145 Q82 -140 81 -126 L78 -47 Q78 -37 66 -32 L12 -4 Q0 2 -13 -4 L-70 -32 Q-80 -38 -80 -50Z";
  return (
    <svg viewBox="0 0 300 300" className={dripping && m < .96 ? "ice is-dripping" : "ice"} aria-hidden="true">
      <defs>
        <linearGradient id={id+"-ice"} x2=".75" y2="1">
          <stop stopColor="#ecffff"/><stop offset=".34" stopColor="#92d9ff"/>
          <stop offset=".56" stopColor="#477ac9"/><stop offset=".84" stopColor="#5273ce"/>
          <stop offset="1" stopColor="#a1f7ff"/>
        </linearGradient>
        <linearGradient id={id+"-lid"} x2=".35" y2="1">
          <stop stopColor="#fff"/><stop offset=".51" stopColor="#87cedf" stopOpacity=".48"/>
          <stop offset="1" stopColor="#e7ffff"/>
        </linearGradient>
        <linearGradient id={id+"-shine"}>
          <stop stopColor="white" stopOpacity=".92"/><stop offset=".14" stopColor="#99eaff" stopOpacity=".53"/>
          <stop offset=".58" stopColor="#5359ba" stopOpacity=".08"/><stop offset="1" stopColor="#dbfcff" stopOpacity=".83"/>
        </linearGradient>
        <radialGradient id={id+"-pool"}>
          <stop stopColor="#93edff" stopOpacity=".78"/><stop offset=".48" stopColor="#6497f4" stopOpacity=".49"/>
          <stop offset=".94" stopColor="#344783" stopOpacity=".6"/><stop offset="1" stopColor="#a9f5ff" stopOpacity=".8"/>
        </radialGradient>
        <radialGradient id={id+"-bead"} cx=".29" cy=".26" r=".8">
          <stop stopColor="white"/><stop offset=".29" stopColor="#b3ecff"/><stop offset=".67" stopColor="#3966ac" stopOpacity=".6"/>
          <stop offset="1" stopColor="#e6ffff"/>
        </radialGradient>
      </defs>
      <g transform={`translate(150 211) scale(${pool} ${.65 + m*.42})`}>
        <path d="M-125 1C-133 -20 -63 -19 -46 -26S23 -39 51 -27S125 -20 128 -3S82 14 57 23S-26 36 -56 23S-121 21 -125 1Z" fill={paint("pool")}/>
        <path d="M-120 2Q-116 10 -88 12 M-34 25Q-6 31 22 26 M91 9Q136 2 117 -9" stroke="#daffff" fill="none" strokeLinecap="round" strokeWidth="1.6"/>
        <ellipse className="ice-ripple" rx="88" ry="17" stroke="#c2eaff" fill="none"/>
        {[[119,16,6],[-84,25,4],[94,21,3],[-130,9,3]].map(([x,y,r])=><ellipse key={x} cx={x} cy={y} rx={r} ry={r*.55} fill={paint("bead")}/>)}
      </g>
      <g transform={`translate(150 219) scale(${width} ${height})`} opacity={Math.min(1, 12*(1-m))}>
        <path d={edge} fill={paint("ice")} stroke="#b9f8ff" strokeWidth="1.5"/>
        <path fill="#283684" opacity=".46" d="M3 -8L8 -95L75 -133L72 -44Z"/>
        <path fill={paint("shine")} d="M-78 -132Q-50 -124 -3 -100L-2 -6L-67 -36Q-77 -42 -77 -56Z"/>
        <path fill={paint("shine")} opacity=".72" d="M2 -100L79 -136L76 -51Q75 -40 66 -37L2 -6Z"/>
        <path fill="#d9feff" opacity=".4" d="M-68 -104L-46 -109L-29 -46L-8 -21L-43 -45L-62 -86Z M15 -84L62 -120L46 -69L20 -36L34 -71Z"/>
        <path fill="#dcffff" opacity=".7" d="M-73 -54L-42 -36L-24 -38L-4 -13L-39 -25L-68 -39Z M9 -13L24 -34L50 -40L71 -66L72 -45Z"/>
        <path d="M-76 -142Q-47 -157 -7 -173Q1 -176 15 -171L75 -142Q83 -136 66 -129L10 -103Q0 -98 -13 -104L-71 -130Q-82 -135 -76 -142Z" fill={paint("lid")} stroke="white" strokeOpacity=".7"/>
        <path d="M-62 -139L-15 -162L18 -157L53 -139L1 -123Z" fill="#79b5e9" opacity=".42"/>
        <g fill="none" stroke="#efffff" strokeLinecap="round">
          <path d="M-77 -117L-77 -133Q-77 -140 -63 -145L-16 -167 M-62 -128L-11 -104Q0 -100 13 -106L58 -127 M-1 -94L-1 -72 M75 -119L74 -101" strokeWidth="3"/>
          <path d="M-46 -143L-16 -156 M-68 -50L-44 -32 M17 -16L59 -36 M30 -97L42 -85L36 -67L47 -58 M42 -85L56 -89" opacity=".75"/>
        </g>
        {[[59,-105,4],[61,-93,1.7],[21,-70,3],[-54,-89,5],[-50,-76,2],[-26,-63,3],[-15,-41,2],[61,-55,3],[12,-83,1.7],[-41,-93,1.6]].map(([x,y,r]) =>
          <ellipse key={y} cx={x} cy={y} rx={r} ry={r*1.22} fill={paint("bead")}/>
        )}
      </g>
      {[[-62,-26],[40,-17],[71,-34]].map(([x,y],i) =>
        <g key={x} transform={`translate(${150+x*width} ${219+y*height})`}>
          <path className={`drop d${i+1}`} d="M0 -8Q-7 3 0 4Q7 3 0 -8" fill={paint("bead")}/>
        </g>
      )}
    </svg>
  );
}
