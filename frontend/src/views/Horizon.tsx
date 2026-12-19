import { useMemo, useState } from "react";
import type { Item } from "../types";
import { Icon } from "../components/Icon";
import { ItemLine, cx } from "../components/ui";
import { areas, categories, directory, matchesListing, similarToSaved } from "../lib/discover";
import { presentTitle } from "../lib/present";
import "../styles/discover.css";
import { buildHorizon, type Opportunity } from "../lib/horizon";
import { daysBetween, shortDate } from "../lib/time";
import { AtTrudeau } from "../components/AtTrudeau";

interface Props {
  account?: string;
  items: Item[];
  today: string;
  selectedId: string | null;
  onOpen: (id: string) => void;
  onCalendar: () => void;
}

function stateChip(o: Opportunity, today: string) {
  if (o.state === "undated") return <span className="chip tone-muted">No date found</span>;
  if (!o.deadline) return <span className="chip tone-muted">Past</span>;
  if (o.messages.some(m => m.event_date === o.deadline && m.deadline !== o.deadline && m.registration_deadline !== o.deadline)) {
    return <span className="chip tone-muted">Event · {shortDate(o.deadline)}</span>;
  }
  const days = daysBetween(today, o.deadline);
  if (o.state === "closed") return <span className="chip tone-muted">Closed {shortDate(o.deadline!)}</span>;
  if (days === 0) return <span className="chip tone-rose">Closes today</span>;
  return <span className={cx("chip", days <= 7 ? "tone-amber" : "tone-jade")}>{days === 1 ? "Closes tomorrow" : `Closes in ${days} days`}</span>;
}

const tabs = ["In school", "Beyond school", "From your inbox", "Saved"] as const;

function readSaved(key?: string): string[] {
  if (!key) return [];
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return directory.filter(d => Array.isArray(stored) && stored.includes(d.id)).map(d => d.id);
  } catch { return []; }
}

export function Horizon({ account, items, today, selectedId, onOpen, onCalendar }: Props) {
  const all = useMemo(() => buildHorizon(items, today), [items, today]);
  const current = all.filter(o => o.state !== "closed");
  const closed = all.filter(o => o.state === "closed");
  const key = account ? "axiom:opportunities:" + account : undefined;
  const [saved, setSaved] = useState(() => readSaved(key));
  const [temporary, setTemporary] = useState(!key);
  const [tab, setTab] = useState<typeof tabs[number]>("In school");
  const [query, setQuery] = useState("");
  const [area, setArea] = useState("");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState("featured");
  let matches = directory.filter(d => (tab !== "Saved" || saved.includes(d.id))
    && matchesListing(d, area, category, query));
  const time = (date?: string) => date && date >= today ? date : "9999";
  if (sort === "similar") matches = similarToSaved(matches, saved);
  if (sort === "soon") matches.sort((a,b) => time(a.deadline?.date).localeCompare(time(b.deadline?.date)));

  function clear() {
    setQuery("");
    setArea("");
    setCategory("");
    setSort("featured");
  }
  function toggle(id: string) {
    const next = saved.includes(id) ? saved.filter(d => d !== id) : [...saved,id];
    if (!next.length && sort === "similar") setSort("featured");
    setSaved(next);
    if (key) {
      try { localStorage.setItem(key, JSON.stringify(next)); }
      catch { setTemporary(true); }
    }
  }

  return (
    <div className="view horizon">
      <header className="view-head compact">
        <h1 className="display">At Trudeau</h1>
        <p className="briefing">Clubs, teams and events at Trudeau, plus programs across York Region, the GTA and Canada.</p>
      </header>
      <div className="discover-tabs" role="group" aria-label="Opportunity source">
        {tabs.map(t => <button key={t} aria-pressed={tab === t} onClick={() => { setTab(t); clear(); }}>
          {t}{(t === "Saved" || t === "From your inbox") && <span>{t === "Saved" ? saved.length : current.length}</span>}
        </button>)}
      </div>
      {tab === "In school" ? <AtTrudeau today={today} onCalendar={onCalendar} /> : tab === "From your inbox" ? <>
        <p className="disclaimer">Opportunities found in your school announcements and email, grouped by sender. Check the original post for details.</p>
        {!current.length && <p>No current opportunities in your messages. Try In school or Beyond school.</p>}
        <section className="opp-list">
          {current.map(o => <OpportunityCard key={o.key} {...{o, today, selectedId, onOpen}} />)}
        </section>
        {!!closed.length && <details className="past-offers">
          <summary>Past messages ({closed.length})</summary>
          <section className="opp-list">
            {closed.map(o => <OpportunityCard key={o.key} {...{o, today, selectedId, onOpen}} />)}
          </section>
        </details>}
      </> : <>
        <div className="discover-tools">
          <label><Icon name="search" size={19} />
            <input type="search" value={query} placeholder="Search interests or providers" aria-label="Search opportunities" onChange={e => setQuery(e.target.value)} />
          </label>
          <select aria-label="Area" value={area} onChange={e => setArea(e.target.value)}>
            <option value="">All locations</option>
            <option value="GTA">Greater Toronto Area</option>
            {areas.map(a => <option key={a} value={a}>{a === "Ontario" ? "Ontario-wide" : a === "Canada" ? "Canada-wide" : a}</option>)}
          </select>
          <select aria-label="Sort opportunities" value={sort} onChange={e => setSort(e.target.value)}>
            <option value="featured">Featured</option>
            <option value="soon">Deadline first</option>
            {tab === "Beyond school" && saved.length > 0 && <option value="similar">Similar to saved</option>}
          </select>
        </div>
        <div className="discover-categories" role="group" aria-label="Type of opportunity">
          {["", ...Object.keys(categories)].map(c => <button key={c} aria-pressed={category === c} onClick={() => setCategory(c)}>{c || "All"}</button>)}
        </div>
        <div className="disclaimer">
          <span role="status">{matches.length} {matches.length === 1 ? "listing" : "listings"}</span>
          {sort === "similar" ? "Ranked by categories and locations you’ve saved." : tab === "Saved" ? (temporary ? "Saved for this visit only." : "Saved in this browser for your account.") :
            "Curated links. Check the organizer’s page for openings, fees and eligibility."}
        </div>
        <section className="discovery-grid" aria-label="Opportunities directory">
          {matches.map(d => {
            const marked = saved.includes(d.id);
            return <article key={d.id} className="listing" data-kind={d.category}>
              <div className="listing-type">
                <span><Icon name={categories[d.category]} size={21} /></span>{d.category}
                <button aria-label={`Save ${d.name}`} aria-pressed={marked} title={marked ? "Remove from saved" : "Save opportunity"} onClick={() => toggle(d.id)}>
                  <Icon name="bookmark" size={21} />
                </button>
              </div>
              <h2>{d.name}</h2>
              <p className="provider">{d.provider}</p>
              <div className="listing-info"><span><Icon name="pin" size={14} />{d.area}</span><span>{d.eligibility}</span></div>
              <p>{d.description}</p>
              {d.deadline && d.deadline.date >= today && <strong>
                <Icon name="calendar" size={15}/>{d.deadline.label} by {shortDate(d.deadline.date)}, {d.deadline.date.slice(0,4)}
              </strong>}
              <a href={d.link} target="_blank" rel="noopener noreferrer" aria-label={`View ${d.name} on the organizer’s website`}>
                View details <Icon name="external" size={15} />
              </a>
            </article>;
          })}
        </section>
        {!matches.length && <div className="discovery-empty">
          {tab === "Saved" && !saved.length
            ? <><p>Use the bookmark on a listing to save it here.</p><button onClick={() => {clear(); setTab("Beyond school");}}>Explore opportunities</button></>
            : <><p>No matches for these filters.</p><button onClick={clear}>Clear filters</button></>}
        </div>}
      </>}
    </div>
  );
}

function OpportunityCard({ o, today, selectedId, onOpen }: {
  o: Opportunity; today: string; selectedId: string | null; onOpen: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const count = o.messages.length;
  return (
    <article className="opp-card">
      <span className="opp-tile is-large"><Icon name={o.icon} size={22} /></span>
      <div className="opp-body">
        <div className="opp-top">
          <h2>{presentTitle(o.messages[0]).title}</h2>
          {stateChip(o, today)}
        </div>
        <div className="opp-meta">
          {o.name !== presentTitle(o.messages[0]).title && o.name + " · "}{o.label} · {count} {count === 1 ? "message" : "messages"} · latest {shortDate(o.messages[0].date_posted)}
        </div>
        <div className="opp-actions">
          <button className="btn btn-ghost" onClick={() => onOpen(o.messages[0].id)}>Open latest</button>
          {count > 1 && (
            <button className="text-btn" onClick={() => setExpanded(!expanded)}>
              {expanded ? "Hide messages" : `All ${count} messages`}
              <Icon name="chevron" size={14} className={expanded ? "flip" : undefined} />
            </button>
          )}
        </div>
        {expanded && (
          <div className="opp-messages">
            {o.messages.map((m) => (
              <ItemLine key={m.id} item={m} today={today} selected={selectedId === m.id} onOpen={onOpen} showSnippet={false} />
            ))}
          </div>
        )}
      </div>
    </article>
  );
}
