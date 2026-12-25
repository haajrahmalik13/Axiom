/** Small drawings for holidays, all in a 32 × 32 box: garlands, Pip's hands, the greeting. */
import type { Motif } from "../lib/holidays";

/** Shapes shared with the falling pieces in HolidayFx. */
export const PATHS = {
  maple: "M16 1l3 6 4-2-1 8 5-5 1 3 4-1-2 5 2 2-9 7 1 3-7-1 .4 6h-2.8l.4-6-7 1 1-3-9-7 2-2-2-5 4 1 1-3 5 5-1-8 4 2z",
  heart: "M16 28C4 19 3 13 3 10a6.6 6.6 0 0 1 13-2 6.6 6.6 0 0 1 13 2c0 3-1 9-13 18z",
  leaf: "M16 30c0-5 0-8-1-11C6 20 4 12 6 4c8 1 13 5 12 13 1-5 5-7 9-7 1 8-3 12-9 12-1 3-1 5-1 8z",
  shamrock: "M16 15c-5-3-6-6-5-9 1-2 4-2 5 0 1-2 4-2 5 0 1 3 0 6-5 9zm-1 1c-3 5-6 6-9 5-2-1-2-4 0-5-2-1-2-4 0-5 3-1 6 0 9 5zm2 0c3-5 6-6 9-5 2 1 2 4 0 5 2 1 2 4 0 5-3 1-6 0-9-5zm-2 1h2c0 6 1 9 3 12l-2 1c-2-4-3-8-3-13z",
  star: "M16 2l4.1 9 9.9 1-7.4 6.6 2.2 9.7-8.8-5.1-8.8 5.1 2.2-9.7L2 12l9.9-1z",
  bat: "M16 12l2-3 1 4c4-5 8-6 13-5-3 3-3 6-3 9-3-1-5 0-6 3-3-1-5 0-7 4-2-4-4-5-7-4-1-3-3-4-6-3 0-3 0-6-3-9 5-1 9 0 13 5l1-4z",
  petal: "M16 2c8 8 8 20 0 28C8 22 8 10 16 2z",
};

type Colors = readonly [string, string, string];

export function Shape({ motif, colors: [a, b, c], lit = 1 }: { motif: Motif; colors: Colors; lit?: number }) {
  const ink = "#2a1c3a";
  switch (motif) {
    case "bulb": return <><path d="M12.5 4h7v5h-7z" fill="#4b6b57" /><path d="M16 30c-6-3-8-9-7-14 1-4 3-7 7-7s6 3 7 7c1 5-1 11-7 14z" fill={a} /><path d="M12 14c-1 3 0 6 1 8" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" opacity=".7" /></>;
    case "snowflake": return <g stroke={a} strokeWidth="2.2" strokeLinecap="round" fill="none">{[0, 60, 120].map((r) => <path key={r} transform={`rotate(${r} 16 16)`} d="M16 3v26M12 6l4 4 4-4M12 26l4-4 4 4" />)}</g>;
    case "star": return <><path d={PATHS.star} fill={a} /><path d="M16 2v16L4.5 12.2 11.9 11z" fill="#fff" opacity=".35" /></>;
    case "maple": return <path d={PATHS.maple} fill={a} />;
    case "heart": return <><path d={PATHS.heart} fill={a} /><path d="M7 11c0-2 1-4 3-4" stroke="#fff" strokeWidth="2" strokeLinecap="round" fill="none" opacity=".7" /></>;
    case "shamrock": return <path d={PATHS.shamrock} fill={a} />;
    case "leaf": return <path d={PATHS.leaf} fill={a} />;
    case "pumpkin": return <><path d="M15 8c0-3 1-5 4-6l1 2c-2 1-2 2-2 4z" fill="#6fae5a" /><path d="M16 8c10-3 14 3 14 10s-5 11-14 10C7 29 2 25 2 18S6 5 16 8z" fill={a} /><path d="M11 8c-4 5-4 15 0 20M21 8c4 5 4 15 0 20" stroke={ink} opacity=".25" strokeWidth="1.5" fill="none" /><path d="M8 17l3-4 3 4zM18 17l3-4 3 4zM8 20c5 3 11 3 16 0-1 5-4 6-8 6s-7-1-8-6z" fill={ink} /></>;
    case "paperlantern": return <><path d="M12 4h8v3h-8zM12 24h8v3h-8z" fill={b} /><ellipse cx="16" cy="15.5" rx="13" ry="9" fill={a} /><path d="M11 7.5c-4 5-4 11 0 16M21 7.5c4 5 4 11 0 16M16 7v17" stroke={b} strokeWidth="1.2" fill="none" opacity=".8" /><path d="M16 27v5M13.5 27v3M18.5 27v3" stroke={b} strokeWidth="1.3" /></>;
    case "fanous": return <><circle cx="16" cy="3" r="2" fill="none" stroke={a} strokeWidth="1.5" /><path d="M16 5l7 6H9z" fill={a} /><path d="M9 12h14l2 11H7z" fill={b} opacity=".55" /><path d="M9 12h14l2 11H7zM16 12v11M12.5 12l-1 11M19.5 12l1 11" stroke={a} strokeWidth="1.5" fill="none" /><path d="M16 14c3 3 2.5 6 0 7-2.5-1-3-4 0-7z" fill="#fff4cf" /><path d="M7 23h18l-3 5H10z" fill={a} /></>;
    case "crescent": return <><path d="M20 3a13 13 0 1 0 9 19A11 11 0 0 1 20 3z" fill={a} /><path d="M24 8l1.5 3.2 3.5.4-2.6 2.3.8 3.5-3.2-1.8-3.1 1.8.7-3.5-2.6-2.3 3.5-.4z" fill={b} /></>;
    case "diya": return <><path className="fx-flame" d="M16 3c5 6 4 11 0 12-4-1-5-6 0-12z" fill="#ffe48a" /><path d="M16 8c2 3 2 5 0 6-2-1-2-3 0-6z" fill="#ff8d3a" /><path d="M2 17c4 2 24 2 28 0-1 8-6 12-14 12S3 25 2 17z" fill={a} /><path d="M6 21c6 2 14 2 20 0" stroke={b} strokeWidth="2" strokeDasharray="1 3.5" strokeLinecap="round" fill="none" /></>;
    case "candle": return <><path className="fx-flame" d="M16 2c4 5 3.5 9 0 10-3.5-1-4-5 0-10z" fill="#ffe9a3" /><path d="M16 11v4" stroke={ink} strokeWidth="1.4" /><path d="M11.5 14h9v16h-9z" fill={a} /><path d="M11.5 14h9v5c-2 0-1 3-3 3s-1-3-3-3-1 2-3 1z" fill="#fff" opacity=".4" /></>;
    case "menorah": return <><path d="M16 9v18M9 29h14M2 12c0 14 28 14 28 0M6 12c0 9 20 9 20 0M9.5 12c0 5 13 5 13 0M13 12c0 1 6 1 6 0" stroke={c} strokeWidth="1.5" fill="none" strokeLinecap="round" />
      <path className="fx-flame" d="M16 1.5c2.2 3 2 5.5 0 6.5-2-1-2.2-3.5 0-6.5z" fill="#fff1b8" />
      {[30, 26, 22.5, 19, 13, 9.5, 6, 2].map((x, i) => i < lit && <path key={x} className="fx-flame" d={`M${x} 5.5c1.6 2.5 1.4 4.5 0 5.3-1.4-.8-1.6-2.8 0-5.3z`} fill="#ffe28a" />)}</>;
    case "egg": return <><path d="M16 2c7 0 11 10 11 17a11 11 0 0 1-22 0C5 12 9 2 16 2z" fill={a} /><path d="M6 14l4-3 4 3 4-3 4 3 4-3" stroke={c} strokeWidth="2.4" fill="none" strokeLinejoin="round" /><path d="M6 22c6 3 14 3 20 0" stroke={b} strokeWidth="3" fill="none" /></>;
    case "flower": return <>{[0, 72, 144, 216, 288].map((r) => <ellipse key={r} cx="16" cy="8" rx="5.5" ry="7" fill={a} transform={`rotate(${r} 16 16)`} />)}<circle cx="16" cy="16" r="4.5" fill={b === a ? "#ffe28a" : b} /></>;
    case "poppy": return <><path d="M16 15C9 17 3 14 4 8c1-5 8-6 12-2 4-4 11-3 12 2 1 6-5 9-12 7z" fill="#e5484d" /><path d="M16 14c-7-2-12 3-10 8s8 5 10 1c2 4 8 4 10-1s-3-10-10-8z" fill="#d13a40" /><circle cx="16" cy="15.5" r="4" fill="#1d1722" /></>;
    case "shirt": return <path d="M11 4c2 3 8 3 10 0l8 4-3 7-3-1v14H9V14l-3 1-3-7z" fill={a} />;
    case "globe": return <><circle cx="16" cy="16" r="13" fill={b} /><path d="M7 7c5-2 9 0 8 4s-5 3-6 7-5 0-6-2c0-4 2-7 4-9zM19 15c5-3 8-1 10 1-1 6-4 10-8 12-4-3 1-6-2-13zM20 4c3 1 5 3 7 5-3 1-7 0-7-5z" fill={a} /></>;
    case "flag": return <path d="M4 3h24L16 30z" fill={a} />;
    case "apple": return <><path d="M16 9c1-4 3-6 6-7" stroke="#8a5a3c" strokeWidth="2" fill="none" strokeLinecap="round" /><path d="M16 9c8-4 13 1 12 9-1 7-6 12-9 12-1 0-2-1-3-1s-2 1-3 1c-3 0-8-5-9-12C3 10 8 5 16 9z" fill={a} /><path d="M8 13c-1 3 0 6 1 8" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" opacity=".6" /></>;
    case "mask": return <><path d="M1 10c6-3 11 1 15 1s9-4 15-1c1 9-4 14-9 13-3 0-4-4-6-4s-3 4-6 4C5 24 0 19 1 10z" fill={a} /><path d="M6 14c3-2 6-1 7 2-3 2-6 1-7-2zM26 14c-3-2-6-1-7 2 3 2 6 1 7-2z" fill={ink} /></>;
    case "pie": return <><path d="M2 16h28l-3 10H5z" fill={c} /><path d="M1 16c2-8 8-11 15-11s13 3 15 11c-10 3-20 3-30 0z" fill={a} /><path d="M11 10h10M13.5 10v5M18.5 10c0 3 0 5 1.5 5" stroke={ink} strokeWidth="1.7" fill="none" strokeLinecap="round" /></>;
    case "sun": return <>{[0, 45, 90, 135, 180, 225, 270, 315].map((r) => <path key={r} d="M13.5 7l2.5-6 2.5 6z" fill={b} transform={`rotate(${r} 16 16)`} />)}<circle cx="16" cy="16" r="8" fill={a} /></>;
    case "gift": return <><path d="M4 13h24v16H4z" fill={a} /><path d="M2 9h28v6H2z" fill={a} /><path d="M2 14h28v1.5H2z" fill={ink} opacity=".2" /><path d="M13.5 9h5v20h-5z" fill={c} /><path d="M16 9C9 9 7 3 11 2c3 0 5 4 5 7zm0 0c7 0 9-6 5-7-3 0-5 4-5 7z" fill="none" stroke={c} strokeWidth="2.2" /></>;
    case "pencil": return <g transform="rotate(35 16 16)"><path d="M12 2h8v4h-8z" fill="#ff93a9" /><path d="M12 6h8v16h-8z" fill={a} /><path d="M12 22h8l-4 9z" fill="#ffe7c7" /><path d="M14.6 28h2.8L16 31z" fill={ink} /></g>;
    case "lotus": return <><path d="M16 6c5 6 5 14 0 19-5-5-5-13 0-19z" fill={a} /><path d="M5 11c7 1 11 7 11 14C9 25 5 19 5 11zM27 11c-7 1-11 7-11 14 7 0 11-6 11-14z" fill={a} opacity=".85" /><path d="M1 18c6-1 12 2 15 7-6 3-13 0-15-7zM31 18c-6-1-12 2-15 7 6 3 13 0 15-7z" fill={b} /></>;
    case "kite": return <><path d="M16 1l10 12-10 14L6 13z" fill={a} /><path d="M16 1v26M6 13h20" stroke={ink} opacity=".3" strokeWidth="1.3" /><path d="M16 27q-5 2 0 5" stroke={b} strokeWidth="1.8" fill="none" /></>;
  }
}

/** One drawing on its own. */
export function MotifIcon({ motif, colors, size = 20, lit }: { motif: Motif; colors: Colors; size?: number; lit?: number }) {
  return <svg className="motif" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true"><Shape motif={motif} colors={colors} lit={lit} /></svg>;
}
