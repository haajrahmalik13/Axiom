import { Sticker } from "../components/Sticker";
import { useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "../components/Icon";
import { cx } from "../components/ui";
import { daysBetween, formatTime, fromISO } from "../lib/time";
import {
  BELLS, BOOKING, COUNCIL, COUNSELLORS, DATES, LIBRARY, SCHOOL,
  bellNow, counsellorFor, isSchoolDay, nextDayOff, nextSchoolDay, offOn, searchStaff,
} from "../lib/schoolInfo";
import "../styles/voice.css";

const short = (iso: string) => fromISO(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const range = (from: string, to?: string) => to ? `${short(from)} – ${short(to)}` : short(from);
const tel = (phone: string, ext?: string) => `tel:+1${phone.replace(/\D/g, "")}${ext ? "," + ext : ""}`;

function useMinutes() {
  const read = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  const [now, setNow] = useState(read);
  useEffect(() => { const t = window.setInterval(() => setNow(read()), 30_000); return () => window.clearInterval(t); }, []);
  return now;
}

type Tab = "Bells" | "Contact" | "Guidance" | "Library" | "Dates" | "Council" | "Staff";
const TABS: [Tab, string, IconName, string][] = [
  ["Bells", "Bells", "clock", "#5ac8ff"],
  ["Contact", "Contact", "bell", "#ff8a3d"],
  ["Guidance", "Guidance", "heart", "#ff4f86"],
  ["Library", "Library", "book", "#3ee6a4"],
  ["Dates", "Days off", "calendar", "#ffc23d"],
  ["Council", "Council", "spaces", "#a77bff"],
  ["Staff", "Staff", "person", "#7be0ff"],
];

export function SchoolInfo({ today, onMap }: { today: string; onMap: () => void }) {
  const minutes = useMinutes();
  const schoolToday = isSchoolDay(today);
  const bell = bellNow(minutes);
  const off = offOn(today);
  const back = schoolToday ? null : nextSchoolDay(today);
  const dayOff = nextDayOff(today);
  const [tab, setTab] = useState<Tab>("Bells");
  const tiles = useRef<HTMLElement>(null);
  function selectTab(id: Tab) {
    setTab(id);
    // Keep the selected tab and the top of its content together on short screens.
    const nav = tiles.current;
    if (nav && nav.getBoundingClientRect().bottom > window.innerHeight - 260)
      nav.scrollIntoView({ block: "start" });
  }
  const color = TABS.find((t) => t[0] === tab)![3];
  const libraryOpen = schoolToday && minutes >= LIBRARY.open && minutes < LIBRARY.close;

  const current = schoolToday && bell.now !== null ? BELLS[bell.now] : null;
  const through = current ? Math.round(((minutes - current.start) / (current.end - current.start)) * 100) : null;
  let status: { big: string; small: string };
  if (!schoolToday) {
    status = { big: off ? off.name : "No school today", small: back ? `Back ${daysBetween(today, back) === 1 ? "tomorrow" : short(back)}` : "" };
  } else if (bell.now !== null) {
    const b = BELLS[bell.now];
    status = { big: b.name, small: `Ends at ${formatTime(b.end)}` };
  } else if (bell.next !== null) {
    const b = BELLS[bell.next];
    status = { big: minutes < BELLS[0].start ? "Before school" : "Between classes", small: `${b.name} starts at ${formatTime(b.start)}` };
  } else {
    status = { big: "School’s out", small: `The day ended at ${formatTime(BELLS[BELLS.length - 1].end)}` };
  }

  return (
    <div className="view school-info">
      <header className="si-head">
        <h1 className="display"><Sticker page="school" />School info</h1>
        <p>{SCHOOL.name} · {SCHOOL.grades}</p>
        <div className="si-shortcuts">
          <a href={tel(SCHOOL.phones[0])}>Call office</a>
          <a href={tel(SCHOOL.attendance.phone, SCHOOL.attendance.ext)}>Attendance</a>
          <button onClick={onMap}><Icon name="map" size={16} />Map</button>
        </div>
      </header>

      <div className="si-now">
        <div><span>Right now</span><b>{status.big}</b><small>{status.small}</small>
          {through !== null && <i className="si-through" style={{ "--pct": `${through}%` } as React.CSSProperties} role="img" aria-label={`${through}% through`} />}</div>
        <button onClick={() => selectTab("Library")}><span>Library <Icon name="chevronRight" size={12} /></span><b>{libraryOpen ? "Open" : "Closed"}</b><small>{LIBRARY.hours}</small></button>
        {dayOff && <button onClick={() => selectTab("Dates")}>
          <span>Next day off <Icon name="chevronRight" size={12} /></span>
          <b>{dayOff.name}</b>
          <small>{range(dayOff.from, dayOff.to)}</small>
        </button>}
      </div>

      <nav ref={tiles} className="si-tiles" aria-label="School info sections">
        {TABS.map(([id, label, icon, c]) => (
          <button key={id} aria-pressed={tab === id} onClick={() => selectTab(id)} style={{ "--c": c } as React.CSSProperties}>
            <span><Icon name={icon} size={22} /></span>{label}
          </button>
        ))}
      </nav>

      <div className="si-panel" style={{ "--c": color } as React.CSSProperties}>
        {tab === "Bells" && <section className="si-card">
          <h2><Icon name="clock" size={17} />Bell schedule</h2>
          <ol className="si-bells">
            {BELLS.map((b, i) => (
              <li key={b.name} className={cx(schoolToday && bell.now === i && "is-now")}>
                <b>{b.name}</b>
                <span className="mono">{formatTime(b.start)} – {formatTime(b.end)}</span>
                {b.lunch && <small>{b.lunch}</small>}
              </li>
            ))}
          </ol>
        </section>}

        {tab === "Contact" && <section id="si-Contact" tabIndex={-1} className="si-card">
          <h2><Icon name="bell" size={17} />Contact</h2>
          <dl className="si-facts">
            <div><dt>Address</dt><dd>{SCHOOL.address}</dd></div>
            <div><dt>Main office</dt><dd><a href={tel(SCHOOL.phones[0])}>{SCHOOL.phones[0]}</a> or <a href={tel(SCHOOL.phones[1])}>{SCHOOL.phones[1]}</a></dd></div>
            <div><dt>Away today?</dt><dd><a href={tel(SCHOOL.attendance.phone, SCHOOL.attendance.ext)}>{SCHOOL.attendance.phone}, ext. {SCHOOL.attendance.ext}</a><small>The attendance line. Away 3 or more days? Ask the main office for an Extended Absences Form.</small></dd></div>
            <div><dt>Email</dt><dd><a href={`mailto:${SCHOOL.email}`}>{SCHOOL.email}</a></dd></div>
            <div><dt>Principal</dt><dd>{SCHOOL.principal}</dd></div>
            <div><dt>Vice-principals</dt><dd>{SCHOOL.vicePrincipals.join(", ")}</dd></div>
          </dl>
        </section>}

        {tab === "Guidance" && <Guidance />}

        {tab === "Library" && <section id="si-Library" tabIndex={-1} className="si-card">
          <h2><Icon name="book" size={17} />Library</h2>
          <p className="si-people">{LIBRARY.staff.map(([n, r]) => <span key={n}><b>{n}</b> {r}</span>)}</p>
          <ul className="si-list">{LIBRARY.facts.map((f) => <li key={f}>{f}</li>)}</ul>
          <p className="si-note">Library Google Classroom code: <b className="mono">{LIBRARY.classroom}</b></p>
        </section>}

        {tab === "Dates" && <section id="si-Dates" tabIndex={-1} className="si-card">
          <h2><Icon name="calendar" size={17} />School year 2026–27</h2>
          <ol className="si-dates">
            {DATES.map((d) => {
              const past = (d.to ?? d.from) < today;
              const now = today >= d.from && today <= (d.to ?? d.from);
              return (
                <li key={d.from} className={cx(past && "is-past", now && "is-now", !d.off && "is-school")}>
                  <span>{range(d.from, d.to)}</span><b>{d.name}</b>
                </li>
              );
            })}
          </ol>
          <p className="si-note">From the YRDSB calendar for secondary schools. No school on PA days, holidays and breaks.</p>
        </section>}

        {tab === "Council" && <section id="si-Council" tabIndex={-1} className="si-card">
          <h2><Icon name="spaces" size={17} />School council</h2>
          <p>{COUNCIL.about}</p>
          <ul className="si-chips">
            {COUNCIL.meetings.map((m) => <li key={m} className={cx(m < today && "is-past")}>{short(m)}</li>)}
          </ul>
          <p className="si-note">Want to get involved? Email <a href={`mailto:${COUNCIL.email}`}>{COUNCIL.email}</a>.</p>
        </section>}
        {tab === "Staff" && <Staff />}
      </div>

      <p className="voice-fine">
        Based on PETHS and YRDSB information from December 2026. School announcements take priority.
        A student project. Not made or approved by Pierre Elliott Trudeau HS or YRDSB.
      </p>
    </div>
  );
}

function Guidance() {
  const [last, setLast] = useState("");
  const [first, setFirst] = useState("");
  const found = counsellorFor(last, first);
  return (
    <section id="si-Guidance" tabIndex={-1} className="si-card si-guidance">
      <h2><Icon name="heart" size={17} />Guidance</h2>
      <p>Course selection, post-secondary and career plans, scholarships, study habits, and someone to talk to.</p>
      <div className="si-find">
        <label><span>Your last name</span><input value={last} onChange={(e) => setLast(e.target.value)} placeholder="e.g. Chen" autoComplete="off" /></label>
        {found === "initial" && <label><span>First initial</span><input value={first} maxLength={1} onChange={(e) => setFirst(e.target.value)} placeholder="e.g. M" autoComplete="off" /></label>}
      </div>
      {found && found !== "initial" ? (
        <p className="si-match" role="status">Your counsellor is <b>{found.name}</b> <small>(last names {found.range})</small></p>
      ) : found === "initial" ? (
        <p className="si-match is-wait" role="status">Students named {last.trim()} are split by first initial.</p>
      ) : (
        <ul className="si-ranges">{COUNSELLORS.map((c) => <li key={c.name}><b>{c.name}</b><span>{c.range}</span></li>)}</ul>
      )}
      <h3>Book an appointment</h3>
      <ol className="si-steps">{BOOKING.map((s) => <li key={s}>{s}</li>)}</ol>
    </section>
  );
}

function Staff() {
  const [query, setQuery] = useState("");
  const results = searchStaff(query);
  const total = results.reduce((n, d) => n + d.people.length, 0);
  return (
    <section id="si-Staff" tabIndex={-1} className="si-staff">
      <div className="si-staff-head">
        <h2>Staff</h2>
        <label className="si-search">
          <Icon name="search" size={16} />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search a name or subject" aria-label="Search staff" />
        </label>
      </div>
      {query && <p className="si-note">{total ? `${total} ${total === 1 ? "match" : "matches"}` : "No one matches. Try a last name or a subject like “Math”."}</p>}
      <div className="si-depts">
        {results.map((d) => (
          <div key={d.dept} className="si-dept">
            <h3>{d.dept}</h3>
            <ul>
              {d.people.map(([name, role]) => (
                <li key={name}><b>{name}</b>{role && <small>{role}</small>}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="si-note">As listed on each department’s page. Modern Languages and Literacy don’t list their teachers.</p>
    </section>
  );
}
