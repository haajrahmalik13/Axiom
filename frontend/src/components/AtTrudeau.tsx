import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "../api";
import { Icon, type IconName } from "./Icon";
import { cx } from "./ui";
import {
  CLUB_GROUPS, EVENT_KINDS, WEEKDAYS, clubGroup, daysOff, eventKind, explainer, filterClubs, joinRuns, nextExams,
  type Club, type ClubFilter, type ClubGroup, type ClubList, type SchoolEvent, type SchoolEvents, type Weekday,
} from "../lib/trudeau";
import { addDays, daysBetween, shortDate } from "../lib/time";
import "../styles/trudeau.css";

type Load<T> = { state: "loading" } | { state: "error"; message: string } | { state: "ready"; data: T };
type Section = "overview" | "clubs" | "involved";

const SECTIONS: { id: Section; label: string; icon: IconName }[] = [
  { id: "overview", label: "Overview", icon: "today" },
  { id: "clubs", label: "Clubs", icon: "spaces" },
  { id: "involved", label: "Get involved", icon: "flag" },
];

/** In the order a new student would browse them, with a one-line idea of each. */
const GROUP_INFO: { group: ClubGroup; blurb: string }[] = [
  { group: "Competitions", blurb: "Compete against other schools" },
  { group: "STEM & health", blurb: "Code, build and do science" },
  { group: "Arts & media", blurb: "Music, dance, art and film" },
  { group: "Helping others", blurb: "Charity and volunteer hours" },
  { group: "Culture & faith", blurb: "Find your community" },
  { group: "Ideas & careers", blurb: "Law, speaking and tutoring" },
  { group: "Sports & games", blurb: "Play and hang out" },
  { group: "Councils", blurb: "Help run school events" },
  { group: "Hobbies", blurb: "Just for fun" },
];
const iconOf = (group: ClubGroup): IconName => CLUB_GROUPS.find((g) => g.group === group)?.icon ?? "sparkle";

/** From the school site's Athletics page, checked Dec 19, 2026. */
const TEAMS = ["Badminton", "Boys' Baseball", "Boys' Basketball", "Boys' Soccer", "Boys' Volleyball", "Cross Country",
  "Girls' Basketball", "Girls' Slo-Pitch", "Girls' Soccer", "Girls' Volleyball", "Golf", "Swimming", "Table Tennis",
  "Tennis", "Track and Field", "Ultimate Frisbee"];

function useLoad<T>(load: () => Promise<T>, key: string): Load<T> {
  const [value, setValue] = useState<Load<T>>({ state: "loading" });
  useEffect(() => {
    let live = true;
    setValue({ state: "loading" });
    load().then((data) => live && setValue({ state: "ready", data }))
      .catch((e: Error) => live && setValue({ state: "error", message: e.message }));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return value;
}

/** onCalendar opens the main Calendar, where the school calendar is one of the layers. */
export function AtTrudeau({ today, onCalendar }: { today: string; onCalendar: () => void }) {
  const clubs = useLoad<ClubList>(api.schoolClubs, "clubs");
  const events = useLoad<SchoolEvents>(() => api.schoolEvents(today, addDays(today, 75)), today);
  const [section, setSection] = useState<Section>("overview");
  const [group, setGroup] = useState<ClubGroup | "">("");

  function go(next: Section, nextGroup: ClubGroup | "" = "") {
    setSection(next);
    setGroup(nextGroup);
  }

  return (
    <div className="trudeau">
      <nav className="tr-nav" aria-label="At Trudeau">
        {SECTIONS.map((s) => (
          <button key={s.id} aria-pressed={section === s.id} onClick={() => go(s.id)}>
            <Icon name={s.icon} size={17} />{s.label}
          </button>
        ))}
      </nav>

      {section === "overview" && <Overview events={events} clubs={clubs} today={today} go={go} onCalendar={onCalendar} />}
      {section === "clubs" && <ClubsSection load={clubs} group={group} setGroup={setGroup} />}
      {section === "involved" && <Involved clubs={clubs.state === "ready" ? clubs.data.clubs : []} />}
    </div>
  );
}

// ---------- Shared bits ----------

function range(e: SchoolEvent): string {
  const time = e.time ? ` · ${clock(e.time)}` : "";
  return e.end > e.start ? `${shortDate(e.start)} – ${shortDate(e.end)}` : shortDate(e.start) + time;
}

function clock(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

const weekday = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("en-CA", { weekday: "short" });

function Status({ load, what }: { load: Load<unknown>; what: string }) {
  if (load.state === "loading") return <p className="tr-quiet"><span className="tr-spinner" aria-hidden="true" />Reading {what}…</p>;
  if (load.state === "error") return <p className="tr-quiet">{load.message}. Try again later.</p>;
  return null;
}

function EventRow({ e }: { e: SchoolEvent }) {
  const k = eventKind(e);
  return (
    <li className="tr-event" data-kind={k}>
      <time><span>{weekday(e.start)}</span><b>{new Date(e.start + "T12:00:00").getDate()}</b></time>
      <div>
        <strong>{e.title}</strong>
        <small>
          <span className="tr-tag">{EVENT_KINDS[k].label}</span>
          {[e.end > e.start && `until ${shortDate(e.end)}`, e.time && clock(e.time), e.source === "board" && "YRDSB"].filter(Boolean).join(" · ")}
        </small>
      </div>
    </li>
  );
}

function SectionHead({ title, sub, link }: { title: string; sub?: string; link?: { href: string; label: string } }) {
  return (
    <header className="tr-head">
      <div>
        <h2>{title}</h2>
        {sub && <p>{sub}</p>}
      </div>
      {link && <a href={link.href} target="_blank" rel="noopener noreferrer">{link.label}<Icon name="external" size={14} /></a>}
    </header>
  );
}

// ---------- Overview ----------

function Overview({ events, clubs, today, go, onCalendar }: {
  events: Load<SchoolEvents>; clubs: Load<ClubList>; today: string; go: (s: Section, g?: ClubGroup | "") => void; onCalendar: () => void;
}) {
  const list = events.state === "ready" ? events.data.events : [];
  const exams = nextExams(list, today);
  const off = daysOff(list, today)[0];
  const soon = joinRuns(list).filter((e) => e.end >= today && eventKind(e) !== "faith").slice(0, 5);
  const counts = new Map<ClubGroup, number>();
  if (clubs.state === "ready") for (const c of clubs.data.clubs) counts.set(clubGroup(c).group, (counts.get(clubGroup(c).group) ?? 0) + 1);

  return (
    <div className="tr-stack">
      {events.state === "ready" && (exams || off) && (
        <div className="tr-hero">
          {exams && <article className="tone-rose">
            <span>Exams</span>
            <strong>{exams.start <= today ? "On now" : <><b>{daysBetween(today, exams.start)}</b> days to go</>}</strong>
            <small>{range(exams)}</small>
          </article>}
          {off && <article className="tone-jade">
            <span>Next day off</span>
            <strong>{off.title.replace(/\s*-\s*(no school|school holiday)/i, "")}</strong>
            <small>{range(off)}</small>
          </article>}
        </div>
      )}

      <section className="tr-panel">
        <SectionHead title="Coming up" sub="The next few things on the school calendar." />
        <Status load={events} what="the school calendar" />
        {events.state === "ready" && (soon.length
          ? <ul className="tr-events">{soon.map((e) => <EventRow key={e.id} e={e} />)}</ul>
          : <p className="tr-quiet">Nothing on the calendar right now.</p>)}
        {events.state === "ready" && <button className="tr-link" onClick={onCalendar}>Open it in Calendar<Icon name="arrow" size={15} /></button>}
      </section>

      <section className="tr-panel">
        <SectionHead title="Find your club"
          sub={clubs.state === "ready" ? `${clubs.data.clubs.length} clubs this year. Pick what sounds like you.` : undefined} />
        <Status load={clubs} what="TSAC's club list" />
        {clubs.state === "ready" && <GroupTiles counts={counts} onPick={(g) => go("clubs", g)} />}
      </section>
    </div>
  );
}

function GroupTiles({ counts, onPick }: { counts: Map<ClubGroup, number>; onPick: (g: ClubGroup) => void }) {
  return (
    <div className="tr-groups">
      {GROUP_INFO.filter((g) => counts.has(g.group)).map((g) => (
        <button key={g.group} className="tr-group" onClick={() => onPick(g.group)}>
          <span className="tr-group-icon"><Icon name={iconOf(g.group)} size={22} /></span>
          <b>{g.group}</b>
          <small>{g.blurb}</small>
          <em>{counts.get(g.group)} clubs</em>
        </button>
      ))}
    </div>
  );
}

// ---------- Clubs ----------

function ClubsSection({ load, group, setGroup }: { load: Load<ClubList>; group: ClubGroup | ""; setGroup: (g: ClubGroup | "") => void }) {
  const [query, setQuery] = useState("");
  const [day, setDay] = useState<Weekday | "">("");
  const [openOnly, setOpenOnly] = useState(false);
  const [chosen, setChosen] = useState<Club | null>(null);
  const clubs = load.state === "ready" ? load.data.clubs : [];
  const counts = new Map<ClubGroup, number>();
  for (const c of clubs) counts.set(clubGroup(c).group, (counts.get(clubGroup(c).group) ?? 0) + 1);
  const filter: ClubFilter = { query, group, day, openOnly };
  const browsing = !group && !query.trim() && !day && !openOnly;
  const shown = filterClubs(clubs, filter);

  return (
    <section className="tr-panel">
      <SectionHead title={group || "Clubs"}
        sub={group ? GROUP_INFO.find((g) => g.group === group)?.blurb : "Show up to any meeting to try a club. Most meet after school."}
        link={{ href: "https://www.tsac.ca/clubs", label: "TSAC club list" }} />
      <Status load={load} what="TSAC's club list" />
      {load.state === "ready" && <>
        <div className="tr-tools">
          <label className="tr-search"><Icon name="search" size={18} />
            <input type="search" value={query} placeholder="Search clubs" aria-label="Search clubs" onChange={(e) => setQuery(e.target.value)} />
          </label>
          <select className="tr-select" aria-label="Meeting day" value={day} onChange={(e) => setDay(e.target.value as Weekday | "")}>
            <option value="">Any day</option>
            {WEEKDAYS.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
          <button className={cx("tr-toggle", openOnly && "on")} aria-pressed={openOnly} onClick={() => setOpenOnly(!openOnly)}>
            <span className="tr-dot" />Open to join
          </button>
        </div>

        {browsing ? <GroupTiles counts={counts} onPick={setGroup} /> : <>
          <div className="tr-crumbs">
            <button className="tr-link" onClick={() => { setGroup(""); setQuery(""); setDay(""); setOpenOnly(false); }}>
              <Icon name="arrow" size={15} className="flip" />All kinds of clubs
            </button>
            <span>{shown.length} {shown.length === 1 ? "club" : "clubs"}</span>
          </div>
          <ul className="tr-club-list">
            {shown.map((c) => (
              <li key={c.id}>
                <button onClick={() => setChosen(c)}>
                  <span className="tr-group-icon small"><Icon name={clubGroup(c).icon} size={18} /></span>
                  <span className="tr-club-main">
                    <b>{c.name}</b>
                    <small>{[c.meets, c.room].filter(Boolean).join(" · ") || "Ask TSAC for times"}</small>
                  </span>
                  <span className={cx("tr-open", c.open && "on")}>{c.open ? "Open" : "Closed"}</span>
                  <Icon name="chevron" size={16} className="tr-chev" />
                </button>
              </li>
            ))}
          </ul>
          {!shown.length && <p className="tr-quiet">No clubs match. Try fewer filters.</p>}
        </>}
        <p className="tr-fine">From TSAC's list{load.data.school_year ? ` for ${load.data.school_year.replace("-", "–")}` : ""}. “Open” and “closed” are as each club marked it.</p>
      </>}
      {chosen && <ClubSheet club={chosen} onClose={() => setChosen(null)} />}
    </section>
  );
}

function ClubSheet({ club, onClose }: { club: Club; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const note = explainer(club);
  const { group, icon } = clubGroup(club);

  useEffect(() => {
    const close = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);

  function copy() {
    navigator.clipboard?.writeText(club.classroom_code!).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }).catch(() => {});
  }

  // Rendered on <body> so it covers the whole window, sidebar included.
  return createPortal(
    <div className="tr-sheet-back" onClick={onClose}>
      <div className="tr-sheet" role="dialog" aria-modal="true" aria-label={club.name} onClick={(e) => e.stopPropagation()}>
        <button className="tr-close" aria-label="Close" onClick={onClose}><Icon name="x" size={18} /></button>
        <span className="tr-group-icon"><Icon name={icon} size={24} /></span>
        <h2>{club.name}</h2>
        <p className="tr-sheet-sub">{group} · <span className={cx("tr-open", club.open && "on")}>{club.open ? "Open to join" : "Closed for now"}</span></p>

        <dl className="tr-facts">
          <div><dt>Meets</dt><dd>{club.meets ?? "Not listed"}</dd></div>
          <div><dt>Where</dt><dd>{club.room ?? "Not listed"}</dd></div>
          {club.advisors.length > 0 && <div><dt>Teacher</dt><dd>{club.advisors.join(", ")}</dd></div>}
        </dl>

        {note && <div className="tr-explain"><b>What is {note.title}?</b> {note.text}</div>}
        {club.description && <p className="tr-sheet-text">{club.description}</p>}

        <div className="tr-sheet-actions">
          {club.classroom_code && <button className="btn btn-primary" onClick={copy}>
            <Icon name={copied ? "check" : "classroom"} size={16} />{copied ? "Code copied" : <>Copy Classroom code <code>{club.classroom_code}</code></>}
          </button>}
          {club.instagram && <a className="btn" href={`https://instagram.com/${club.instagram}`} target="_blank" rel="noopener noreferrer">@{club.instagram}</a>}
          {club.email && <a className="btn" href={`mailto:${club.email}`}>Email the club</a>}
        </div>
        {club.classroom_code && <p className="tr-fine">Join at classroom.google.com with the + button. The club's posts then show up in Axiom.</p>}
      </div>
    </div>,
    document.body,
  );
}

// ---------- Get involved ----------

function Involved({ clubs }: { clubs: Club[] }) {
  const councils = clubs.filter((c) => clubGroup(c).group === "Councils");
  return (
    <div className="tr-stack">
      <section className="tr-panel">
        <SectionHead title="Run for TSAC" sub="TSAC is the student council. It plans spirit weeks, dances, Trudeaumania, Semi-Formal and Blazers Bash, and funds every club."
          link={{ href: "https://www.tsac.ca/applications", label: "TSAC applications" }} />
        <div className="tr-steps">
          <div><span>1</span><b>Late April – May</b><p>TSAC posts how to run. Executive elections end by late May, grade reps a week later. Grade 9 reps are chosen in September.</p></div>
          <div><span>2</span><b>Pick a role</b><p>Co-Presidents, Activities, Communications and External Affairs are elected. Secretary, Treasurer, Equity, Technology and Publicity are by interview.</p></div>
          <div><span>3</span><b>Get ready</b><p>You need 2 student references and 1 teacher reference. Executives keep a 75% average, reps 70%. Co-President needs a year on TSAC.</p></div>
        </div>
        <p className="tr-fine">From tsac.ca, checked Dec 19, 2026. When applications open, Axiom puts them at the top of Today.</p>
      </section>

      <div className="tr-two">
        {councils.length > 0 && <section className="tr-panel">
          <SectionHead title="Other councils" sub="Smaller teams that run part of school life." />
          <ul className="tr-simple">{councils.map((c) => <li key={c.id}><b>{c.name}</b><small>{c.meets}</small></li>)}</ul>
        </section>}
        <section className="tr-panel">
          <SectionHead title="School teams" sub="Tryouts are announced on the morning slides at the start of each season."
            link={{ href: "https://trudeau-hs.yrdsb.ca/clubs-and-athletics/athletics", label: "Athletics" }} />
          <div className="tr-teams">{TEAMS.map((t) => <span key={t}>{t}</span>)}</div>
        </section>
      </div>
    </div>
  );
}
