/** Line icons drawn on a 24×24 grid. */
const PATHS = {
  bell: ["M18 9a6 6 0 0 0-12 0c0 6-2 6-2 8h16c0-2-2-2-2-8Z", "M10 20a2.3 2.3 0 0 0 4 0"],
  // sources
  classroom: ["M22 10 12 5 2 10l10 5 10-5Z", "M6 12v5c3 3 9 3 12 0v-5"],
  announcements: ["M3 11v2a1 1 0 0 0 1 1h3l5 4V6L7 10H4a1 1 0 0 0-1 1Z", "M16 9a3 3 0 0 1 0 6", "M19 7a6 6 0 0 1 0 10"],
  gmail: ["M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z", "m22 7-10 6L2 7"],
  // navigation
  bookmark: ["M6 3h12v18l-6-4-6 4Z"],
  shirt: ["M8 3 3 6l2 4 3-1v12h8V9l3 1 2-4-5-3c-.5 1.5-2 2.5-4 2.5S8.5 4.5 8 3Z"],
  food: ["M7 3v8a2 2 0 0 0 2 2v8", "M11 3v8a2 2 0 0 1-2 2", "M17 21V3c-2 1-3 4-3 8h3"],
  book: ["M4 19.5V5a2 2 0 0 1 2-2h14v15H6a2 2 0 0 0-2 2Z", "M4 19.5A2 2 0 0 0 6 22h14v-4"],
  locate: ["M12 2v4m0 12v4M2 12h4m12 0h4", "M20 12a8 8 0 1 0-16 0 8 8 0 1 0 16 0", "M15 12a3 3 0 1 0-6 0 3 3 0 1 0 6 0"],
  cube: ["M12 2 3 7v10l9 5 9-5V7L12 2Z", "m3 7 9 5 9-5m-9 5v10"],
  map: ["M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3Z", "M9 3v15m6-12v15"],
  swap: ["M7 20V4l-4 4m4-4 4 4m6-4v16l4-4m-4 4-4-4"],
  more: ["M5 12h.5m6.25 0h.5m6.25 0h.5"],
  today: ["M12 2v2", "M12 20v2", "M2 12h2", "M20 12h2", "m4.9 4.9 1.4 1.4", "m17.7 17.7 1.4 1.4", "m4.9 19.1 1.4-1.4", "m17.7 6.3 1.4-1.4", "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z"],
  atlas: ["M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z", "M4.6 16.4A8 8 0 0 1 18.5 6.5", "M19.4 7.6A8 8 0 0 1 5.5 17.5", "M19 5h.01", "M5 19h.01"],
  inbox: ["M22 12h-6l-2 3h-4l-2-3H2", "M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1Z"],
  calendar: ["M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z", "M16 3v4", "M8 3v4", "M3 10h18"],
  horizon: ["M12 12 19 5", "M21 12a9 9 0 1 1-9-9", "M17 12a5 5 0 1 1-5-5"],
  // opportunity kinds
  flask: ["M9 3h6", "M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3", "M7.5 15h9"],
  trophy: ["M8 21h8", "M12 17v4", "M7 4h10v5a5 5 0 0 1-10 0V4Z", "M17 6h3a3 3 0 0 1-3 4", "M7 6H4a3 3 0 0 0 3 4"],
  code: ["m8 8-4 4 4 4", "m16 8 4 4-4 4", "m14 5-4 14"],
  heart: ["M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 12 5.5 5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z"],
  briefcase: ["M4 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z", "M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2", "M2 13h20"],
  compass: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z", "m15.5 8.5-2 5-5 2 2-5Z"],
  // actions and facts
  search: ["M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Z", "m20 20-3.5-3.5"],
  check: ["M20 6 9 17l-5-5"],
  x: ["M18 6 6 18", "M6 6l12 12"],
  external: ["M15 3h6v6", "M10 14 21 3", "M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"],
  sync: ["M21 12a9 9 0 1 1-3-6.7L21 8", "M21 3v5h-5"],
  clock: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z", "M12 7v5l3 2"],
  pin: ["M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11Z", "M12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z"],
  shield: ["M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z", "m9 12 2 2 4-4"],
  sparkle: ["M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8Z"],
  arrow: ["M5 12h14", "M13 6l6 6-6 6"],
  chevronLeft: ["m15 18-6-6 6-6"],
  chevronRight: ["m9 18 6-6-6-6"],
  chevron: ["m6 9 6 6 6-6"],
  undo: ["M9 14 4 9l5-5", "M4 9h11a5 5 0 0 1 0 10h-3"],
  pair: ["M8 4a3 3 0 1 0 0 6 3 3 0 1 0 0-6ZM2 20v-2a6 5 0 0 1 12 0v2M15 4a3 3 0 1 1 0 6m2 3q5 0 5 5v2"],
  person: ["M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z", "M4 21a8 8 0 0 1 16 0"],
  flag: ["M4 21V4", "M4 4h12l-2 4 2 4H4"],
  filter: ["M3 5h18", "M6 12h12", "M10 19h4"],
  merge: ["M6 3v5c0 4 6 5 6 9v4", "M18 3v5c0 4-6 5-6 9", "m9 18 3 3 3-3"],
  me: ["M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z", "M4 21a8 8 0 0 1 16 0"],
  timer: ["M12 8a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Z", "M12 11.5v3l2 1.5", "M10 2.5h4", "M12 2.5v3"],
  play: ["M7 4.5v15l12-7.5Z"],
  pause: ["M8 5v14", "M16 5v14"],
  plus: ["M12 5v14", "M5 12h14"],
  pencil: ["M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z", "m13.5 6.5 4 4"],
  camera: ["M4 8h3l2-3h6l2 3h3v11H4Z", "M12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z"],
  trash: ["M4 7h16", "M10 11v6", "M14 11v6", "M6 7l1 13h10l1-13", "M9 7V4h6v3"],
  palette: ["M12 3a9 9 0 0 0 0 18c1 0 1.6-.8 1.6-1.6 0-.5-.2-.8-.5-1.1-.3-.3-.4-.7-.4-1.1 0-.9.7-1.6 1.6-1.6H16a5 5 0 0 0 5-5C21 6.4 17 3 12 3Z", "M7.5 12h.01", "M9.5 7.5h.01", "M14.5 7.5h.01"],
  award: ["M12 3a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Z", "m8.6 13 -1.6 8 5-2.8 5 2.8-1.6-8"],
  spaces: ["M4 4h7v7H4z", "M13 4h7v7h-7z", "M4 13h7v7H4z", "M13 13h7v7h-7z"],
  building: ["M3 21h18", "M5 21V10", "M19 21V10", "M10 21v-5h4v5", "m2 10 10-6 10 6"],
  ball: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z", "M3.6 9.6c3 .9 6.2.3 8.4-2.6", "M12 21c-1-4 .2-7.8 3.4-10.4", "M20.6 14.2c-3-1.4-6.1-.9-8.6 1.2"],
} satisfies Record<string, string[]>;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 16, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

/** The PETHS Bulletin mark: a note pinned to the board, tilted a little, with a warm push pin. */
/**
 * The PETHS Bulletin mark: an iris tile with a note pinned to it. A white note
 * with a folded corner, two lines of writing, and Pip's coral pin on top.
 */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" className="logo">
      <defs>
        <linearGradient id="logo-tile" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#B9ADFF" />
          <stop offset="1" stopColor="#6853E4" />
        </linearGradient>
        <linearGradient id="logo-pin" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFB6C4" />
          <stop offset="1" stopColor="#EC5C80" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill="url(#logo-tile)" />
      <rect x="0.5" y="0.5" width="39" height="39" rx="10.5" fill="none" stroke="#FFFFFF" strokeOpacity="0.22" />
      <g transform="rotate(-7 20 23)">
        <path d="M12.5 12h15a2.5 2.5 0 0 1 2.5 2.5v11L24.5 31h-12A2.5 2.5 0 0 1 10 28.5v-14A2.5 2.5 0 0 1 12.5 12Z" fill="#FFFFFF" />
        <path d="M30 25.5h-3.6a1.9 1.9 0 0 0-1.9 1.9V31Z" fill="#D7CFFF" />
        <path d="M14 19.5h10.5M14 24h6.5" stroke="#6853E4" strokeWidth="2.2" strokeLinecap="round" opacity="0.5" />
      </g>
      <ellipse cx="21.2" cy="15" rx="3.6" ry="1.3" fill="#2B1F66" opacity="0.3" />
      <circle cx="20" cy="12" r="4.3" fill="url(#logo-pin)" />
      <circle cx="18.6" cy="10.6" r="1.35" fill="#FFFFFF" opacity="0.9" />
    </svg>
  );
}

export function Wordmark({ size = 28 }: { size?: number }) {
  return (
    <span className="wordmark">
      <Logo size={size} />
      <span>PETHS BULLETIN</span>
    </span>
  );
}
