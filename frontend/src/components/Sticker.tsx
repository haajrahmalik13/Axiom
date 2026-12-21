import type { View } from "../lib/routes";

// The same set of cut-paper objects marks each destination in the rail and on the page.
// Filled silhouettes keep them identifiable even on the phone's bottom bar.
const paper = "#fff4d6";
const ink = "#37274a";
const objects = {
  today: <>
    <path d="m20 1 4 7 8-4-1 9 8 2-6 6 6 7-9 1-1 9-8-5-6 6-3-9-10 1 5-9-6-5 9-3-1-9 8 3Z" fill="#ff9958"/>
    <circle cx="20" cy="20" r="13" fill="#ffdf62"/>
    <path d="M11 17q1-6 10-7" stroke={paper} strokeWidth="2"/>
    <path d="M15 18v2m10-2v2m-8 4q3 4 6 0" stroke={ink} strokeWidth="2.4"/>
  </>,
  inbox: <>
    <path d="M3 14 19 3q2-1 4 1l14 10v20H3Z" fill="#318cd5"/>
    <path d="M8 7h24v21H8z" fill={paper}/><path d="M13 12h13m-13 5h9" stroke="#a88181" strokeWidth="2.6"/>
    <path d="M3 14 20 25l17-11v20H3Z" fill="#6ddaff"/><path d="m3 34 17-12 17 12" fill="#34aeeb"/>
    <circle cx="32" cy="8" r="6" fill="#ff627b" stroke={paper} strokeWidth="2"/>
  </>,
  calendar: <>
    <rect x="4" y="7" width="32" height="31" rx="5" fill="#dc6374"/>
    <rect x="4" y="6" width="32" height="28" rx="4" fill={paper}/>
    <path d="M4 15V9q0-4 4-4h24q4 0 4 4v6Z" fill="#ff7580"/>
    <path d="M12 3v6m16-6v6" stroke={paper} strokeWidth="3.6"/>
    <path d="m13 24 5 5 9-10" stroke="#952f5a" strokeWidth="3.4"/>
  </>,
  spaces: <>
    <rect x="13" y="4" width="14" height="11" rx="4" stroke={paper} strokeWidth="3"/>
    <rect x="3" y="18" width="34" height="17" rx="4" fill="#3aa8a8"/>
    <rect x="7" y="8" width="26" height="29" rx="8" fill="#58e4be"/>
    <rect x="10" y="22" width="20" height="12" rx="4" fill="#16989c"/>
    <path d="M12 25h16m-3 0v4" stroke={paper} strokeWidth="2"/>
    <path d="m16 15 4-4 4 4-4 4Z" fill="#fff3ac"/>
  </>,
  horizon: <>
    <path d="M9 18h8l4 17-7 2Z" fill="#f87a53"/>
    <path d="M4 13h9L30 4v24l-17-6H4Z" fill="#ffb344"/><path d="M4 13h9v10H4Z" fill={paper}/>
    <ellipse cx="29" cy="16" rx="5" ry="13" fill="#d65346" stroke={paper} strokeWidth="2"/>
    <path d="M21 13 16 15m20-5 2-2m-2 8h3m-3 6 2 2" stroke="#fff09a" strokeWidth="2.5"/>
  </>,
  voice: <>
    <path d="M5 19h25q7 0 7 6v3q0 6-7 6v5l-8-5H11q-6 0-6-6Z" fill="#b879ff"/>
    <path d="M3 14Q3 3 18 3t15 11q0 12-16 12l-9 6v-8q-5-2-5-10Z" fill="#ff729b"/>
    <path d="M18 21C2 11 16 5 18 12c4-7 16-1 0 9Z" fill={paper}/>
  </>,
  school: <>
    <path d="M3 8h34v26H3z" fill="#82c9ff"/><path d="M3 8h34v8H3z" fill="#4b8fea"/>
    <path d="M16 3h8v9h-8z" stroke={paper} strokeWidth="3"/>
    <circle cx="12" cy="22" r="4" fill={paper}/><path d="M6 31q6-11 12 0" fill={paper}/>
    <path d="M23 22h9m-9 6h6" stroke={ink} strokeWidth="2.5"/>
  </>,
  map: <>
    <path d="m2 11 12-4 12 4 12-4v25l-12 5-12-5-12 5Z" fill="#86ebaa"/>
    <path d="m14 7 12 4v26l-12-5Z" fill="#39ae97"/>
    <path d="m4 28 10-7 13 8 9-6" stroke={paper} strokeWidth="3"/>
    <path d="M23 26Q4 3 23 2t0 24Z" fill="#ff5d70"/><circle cx="23" cy="11" r="4" fill={paper}/>
  </>,
  study: <>
    <path d="M7 6h25v29H7z" fill={paper} stroke="#cfafff" strokeWidth="3"/>
    <path d="M5 4h28v25H5z" fill="#9877fb"/><path d="M10 5v24" stroke="#6c4ac2" strokeWidth="3"/>
    <path d="M16 11h12m-12 6h7" stroke={paper} strokeWidth="2.6"/>
    <path d="M21 31h7v8l-4-3-3 3Z" fill="#ff935a"/>
  </>,
  focus: <>
    <path d="M4 11 20 3l16 8v18l-16 9-16-9Z" fill="#64dcfc"/>
    <path d="m4 11 16 8 16-8-16-8Z" fill="#e0fcff"/><path d="m20 19 16-8v18l-16 9Z" fill="#518ff0"/>
    <path d="M8 18v8l5 3m12-7 7-4" stroke="white" strokeWidth="2.4"/>
  </>,
  recap: <>
    <path d="M8 2h10l8 17H16Z" fill="#ff6173"/><path d="M22 2h10L22 19H12Z" fill="#93a6ff"/>
    <circle cx="20" cy="25" r="12" fill="#ffac31" stroke="#ffe68a" strokeWidth="3"/>
    <path d="m20 16 3 6 6 1-5 4 1 6-5-3-5 3 1-6-5-4 6-1Z" fill={paper}/>
  </>,
  reconcile: <>
    <path d="M4 11h27L24 4m12 23H9l7 7" stroke="#ffc468" strokeWidth="6"/>
  </>,
} satisfies Record<View, React.ReactNode>;

export function Sticker({ page }: { page: View }) {
  return <svg className="section-sticker" width="28" height="28" viewBox="0 0 40 40" aria-hidden="true"
    fill="none" strokeLinecap="round" strokeLinejoin="round">{objects[page]}</svg>;
}
