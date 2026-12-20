import { Icon, type IconName } from "../components/Icon";
import "../styles/voice.css";

// Facts copied from the school's public website, https://trudeau-hs.yrdsb.ca/ (checked Dec 2026).
// Staff are linked, never copied: the school keeps its own directory up to date.
const SITE = "https://trudeau-hs.yrdsb.ca";
const LINKS: { icon: IconName; name: string; what: string; url: string }[] = [
  { icon: "person", name: "Our staff", what: "The school’s own staff page, kept up to date by PETHS", url: `${SITE}/about-us/our-staff` },
  { icon: "heart", name: "Guidance", what: "Course selection, post-secondary plans and someone to talk to", url: `${SITE}/guidance` },
  { icon: "book", name: "Library", what: "Hours, research databases and borrowing", url: `${SITE}/library` },
  { icon: "calendar", name: "School calendar", what: "PA days, events and the school’s Google Calendar", url: `${SITE}/calendar` },
  { icon: "spaces", name: "School council", what: "Parents, students and staff working on school life", url: `${SITE}/school-council` },
  { icon: "flag", name: "YRDSB school year", what: "Board-wide holidays, breaks and exam days", url: "https://www2.yrdsb.ca/school-year-calendar" },
];

export function SchoolInfo({ onMap }: { onMap: () => void }) {
  return (
    <div className="view school-info">
      <header className="voice-head">
        <div>
          <span className="voice-eyebrow"><Icon name="building" size={15} />School info</span>
          <h1 className="display">Pierre Elliott Trudeau High School</h1>
          <p>The basics, in one place. Everything here comes from the school’s public website.</p>
        </div>
      </header>

      <div className="si-grid">
        <section className="si-card si-where">
          <span className="si-label">Address</span>
          <b>90 Bur Oak Ave.<br />Markham ON, L6C 2E6</b>
          <div className="si-actions">
            <button className="btn" onClick={onMap}><Icon name="map" size={15} />School map</button>
            <a className="btn" href="https://www.google.com/maps/search/?api=1&query=90+Bur+Oak+Ave+Markham+ON+L6C+2E6" target="_blank" rel="noreferrer"><Icon name="locate" size={15} />Directions</a>
          </div>
        </section>
        <section className="si-card">
          <span className="si-label">Main office</span>
          <a className="si-big" href="tel:+19058872216">905-887-2216</a>
          <a className="si-alt" href="tel:+16477957555">or 647-795-7555</a>
        </section>
        <section className="si-card si-absent">
          <span className="si-label">Away today?</span>
          <a className="si-big" href="tel:+19058872216,190">905-887-2216 <small>ext. 190</small></a>
          <p>The attendance line. For 3 or more days away, the Main Office has an Extended Absences Form.</p>
        </section>
        <section className="si-card si-bell">
          <span className="si-label">School day</span>
          <div className="si-times"><b>8:10</b><span>AM</span><i /><b>2:50</b><span>PM</span></div>
          <p>Bell times as listed on the school website.</p>
        </section>
      </div>

      <h2 className="si-h2">Official pages</h2>
      <ul className="si-links">
        {LINKS.map((l) => (
          <li key={l.url}>
            <a href={l.url} target="_blank" rel="noopener noreferrer">
              <span className="si-icon"><Icon name={l.icon} size={18} /></span>
              <span><b>{l.name}</b><small>{l.what}</small></span>
              <Icon name="external" size={15} />
            </a>
          </li>
        ))}
      </ul>
      <p className="voice-fine">Something out of date? The school website is always the final word: <a href={SITE} target="_blank" rel="noreferrer">trudeau-hs.yrdsb.ca</a>. A student project. Not made or approved by Pierre Elliott Trudeau HS or YRDSB.</p>
    </div>
  );
}
