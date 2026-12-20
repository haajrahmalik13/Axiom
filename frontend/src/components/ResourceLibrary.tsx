import { useState } from "react";
import { Icon } from "./Icon";
import { CURRICULUM, filterResources, subjects, type Resource } from "../lib/resources";
import type { Subject } from "../lib/study";
import "../styles/resources.css";

interface Props {
  subject: Subject;
  course?: string;
  upcoming?: string;
  review?: boolean;
  onSave?: (r: Resource) => Promise<void>;
  saved?: (r: Resource) => boolean;
}

export function ResourceLibrary({ subject, course = "", upcoming = "", review, onSave, saved }: Props) {
  const [selected, setSelected] = useState(subject);
  const [query, setQuery] = useState("");
  const [format, setFormat] = useState("");
  const relevant = selected === subject;
  const results = filterResources(selected, relevant ? course : "", relevant ? upcoming : "", query, format);
  // For the class's own subject, show only what fits the class or its work.
  // Another subject, or a search, is the student choosing to browse.
  const browsing = !relevant || !!query.trim();
  const visible = browsing ? results : results.filter(r => r.score > 0);
  const Heading = review ? "h2" : "h3";
  const [active, setActive] = useState<string>();
  const reset = () => { setQuery(""); setFormat(""); setActive(undefined); };
  const options = (Object.keys(subjects) as Subject[]).sort((a,b) => subjects[a].localeCompare(subjects[b]));
  return <section className="resource-library" aria-label="Study resources">
    <div className="rl-tools">
      <label>Subject
        <select value={selected} onChange={e => { setSelected(e.target.value as Subject); reset(); }}>
          {options.map(s => <option key={s} value={s}>{subjects[s]}</option>)}
        </select>
      </label>
      <label>Find a topic
        <input type="search" autoComplete="off" spellCheck={false} placeholder="Search this subject" value={query} onChange={e => { setQuery(e.target.value); setActive(undefined); }}/>
      </label>
    </div>
    <div className="rl-filters" role="group" aria-label="Resource type">
      {["", "Lesson","Practice","Tool"].map(f => <button key={f} aria-pressed={format === f}
        onClick={() => { setFormat(f); setActive(undefined); }}>{f || "All"}</button>)}
    </div>
    {!!visible.length && <p className="rl-note" role="status">{results[0].matched.length > 0 && !query.trim()
      ? "First up for “" + upcoming + "”" : review ? "Try answering from memory, then check the explanation." : "Try a question here or explore the source for more practice."}</p>}
    {!results.length && <div className="rl-empty" role="status">
      <p>No matches in {subjects[selected]}. Try another subject or a shorter search.</p>
      <button className="btn" onClick={reset}>Clear filters</button>
    </div>}
    {!!results.length && !visible.length && <div className="rl-empty" role="status">
      <p>No close matches for this class yet. Search by topic to explore the full library.</p>
    </div>}
    {visible.map(({resource:r}) => <article className="rl-item" data-kind={r.format} key={r.url}>
      <div className="rl-meta"><span className="rl-icon"><Icon name={r.format === "Tool" ? "compass" : r.format === "Practice" ? "pencil" : "book"} size={17}/></span>
        {r.format} <span>· {r.provider}</span>
      </div>
      <Heading>{r.name}</Heading>
      <p>{r.what}</p>
      <div className="rl-controls">
        <button className="rl-check" aria-label={(active === r.url ? "Close question" : "Try a question") + " · " + r.name} aria-expanded={active === r.url}
          onClick={() => setActive(active === r.url ? undefined : r.url)}>
          {active === r.url ? "Close question" : "Try a question"}<Icon name="chevron" size={15} />
        </button>
        {!review && <a href={r.url} target="_blank" rel="noopener noreferrer" aria-label={"Open " + r.name + " at " + r.provider}>
          {r.format === "Tool" ? "Open tool" : r.format === "Practice" ? "More practice" : "Open lesson"}<Icon name="external" size={15}/>
        </a>}
      </div>
      {active === r.url && <Question resource={r} onSave={relevant || subject === "other" ? onSave : undefined} saved={saved?.(r)} />}
    </article>)}
    {!review && <a className="rl-curriculum" href={CURRICULUM} target="_blank" rel="noopener noreferrer">Ontario curriculum <Icon name="external" size={15}/></a>}
  </section>;
}

export function Question({ resource, onSave, saved }: { resource: Resource; onSave?: Props["onSave"]; saved?: boolean }) {
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function save() {
    if (!onSave || busy || saved) return;
    setBusy(true);
    setFailed(false);
    try { await onSave(resource); }
    catch { setFailed(true); }
    finally { setBusy(false); }
  }
  return <div className="rl-question">
    <strong>{resource.question}</strong>
    {show && <p role="status">{resource.answer}</p>}
    <div className="rl-controls">
      <button aria-expanded={show} onClick={() => setShow(!show)}>{show ? "Hide answer" : "Check your answer"}</button>
      {onSave && <button onClick={save} disabled={saved || busy}>
        <Icon name={saved ? "check" : "plus"} size={16} />{saved ? "In this deck" : busy ? "Adding…" : "Add to this deck"}
      </button>}
    </div>
    {failed && <p role="alert">Couldn’t save the card. Try again.</p>}
  </div>;
}
