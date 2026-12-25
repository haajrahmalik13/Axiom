import { useState } from "react";
import { LOCAL } from "../lib/mode";
import { findPlace, type Place } from "../lib/school";
import "../styles/collections.css";
import { Sticker } from "../components/Sticker";
import { Icon } from "../components/Icon";
import { Empty, ItemLine, cx } from "../components/ui";
import { filterSpacePosts, KIND_INFO, type Space, type SpaceKind } from "../lib/spaces";
import { presentTitle, snippet, timeRange } from "../lib/present";
import { STATUS_TONE, classMarks, statusText, type ClassMarks } from "../lib/marks";
import { dayName, fromISO, postedAgo } from "../lib/time";

interface Actions {
  onStudy: (course: string) => void;
  onCalendar: (day: string) => void;
  onDirections: (place?: Place) => void;
  onNavigate: (view: "school" | "horizon") => void;
}

interface Props extends Actions {
  today: string;
  selectedId: string | null;
  onOpen: (id: string) => void;
  spaces: Space[];
  spaceId: string | null;
  onSpace: (id: string | null) => void;
}

const KINDS: SpaceKind[] = ["class", "club", "school"];

export function Spaces({ spaces, spaceId, today, selectedId, onOpen, onSpace, ...actions }: Props) {
  const space = spaces.find((s) => s.id === spaceId);
  if (space) return <SpacePage key={space.id} {...actions} space={space} today={today} selectedId={selectedId} onOpen={onOpen} onBack={() => onSpace(null)} />;

  return (
    <div className="view spaces">
      <header className="view-head compact">
        <h1 className="display"><Sticker page="spaces" />Classes &amp; clubs</h1>
      </header>

      {spaces.length === 0 ? (
        LOCAL ? <Empty icon="spaces" title="Classes and clubs are off in this preview">
          They come from Google Classroom and school announcements, which this public version doesn’t connect to. Your own tasks and plans still work.
        </Empty> : <Empty icon="spaces" title="No classes or clubs yet">
          Sync Classroom and your school announcements to see them here.
        </Empty>
      ) : (
        <>
          {KINDS.map((kind) => {
            const group = spaces.filter((s) => s.kind === kind);
            if (!group.length) return null;
            return (
              <section key={kind} className="space-group">
                <h3 className="group-label"><Icon name={KIND_INFO[kind].icon} size={14} />{KIND_INFO[kind].label}<span>{group.length}</span></h3>
                <div className="space-grid">
                  {group.map((s) => <SpaceCard key={s.id} space={s} today={today} onSpace={onSpace} />)}
                </div>
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}

function SpaceCard({ space, today, onSpace }: { space: Space; today: string; onSpace: (id: string) => void }) {
  const next = space.upcoming[0];
  const marks = space.kind === "class" ? classMarks(space.posts, today) : null;
  return (
    <button className="space-card" style={{ "--c": space.color } as React.CSSProperties} onClick={() => onSpace(space.id)}>
      <span className="space-card-top">
        <span className="space-icon"><Icon name={KIND_INFO[space.kind].icon} size={17} /></span>
        <span className="space-badges">
          {marks?.missing ? <span className="space-badge is-rose">{marks.missing} missing</span> : null}
          {marks?.average != null && <span className="space-badge">{Math.round(marks.average)}% avg</span>}
          {space.upcoming.length > 0 && <span className="space-badge">{space.upcoming.length} coming up</span>}
        </span>
      </span>
      <b className="space-card-name">{space.name}</b>
      {space.detail && <span className="space-card-detail">{space.detail}</span>}
      <span className={cx("space-next", !next && "is-quiet")}>
        {next ? (
          <><span className="space-next-when">{dayName(next.date, today)}</span><span>{presentTitle(next.item).title}</span></>
        ) : <><span className="space-next-when">Latest</span><span>{presentTitle(space.posts[0]).title}</span></>}
      </span>
      <span className="space-card-foot">
        {plural(space.posts.length, "post", "posts")} · latest {latest(space.lastPosted, today)}
      </span>
    </button>
  );
}

function SpacePage({ space, today, selectedId, onOpen, onBack, onStudy, onCalendar, onDirections, onNavigate }: Actions & {
  space: Space; today: string; selectedId: string | null; onOpen: (id: string) => void; onBack: () => void;
}) {
  const [query, setQuery] = useState("");
  const matches = filterSpacePosts(space.posts, query);
  const matchSet = new Set(matches);
  const dates = space.upcoming.filter(({ item }) => matchSet.has(item));
  const dated = new Set(space.upcoming.map(({ item }) => item.id));
  const posts = matches.filter(item => !dated.has(item.id));
  const next = space.upcoming[0];
  const place = findPlace(next?.item.location);
  const course = space.posts[0]?.course;
  const marks = space.kind === "class" ? classMarks(space.posts, today) : null;
  return (
    <div className="view space-page" style={{ "--c": space.color } as React.CSSProperties}>
      <button className="back-link" onClick={onBack}><Icon name="chevron" size={14} />Classes &amp; clubs</button>

      <header className="space-hero">
        <span className="space-icon is-large"><Icon name={KIND_INFO[space.kind].icon} size={26} /></span>
        <div>
          <div className="stamp">{KIND_INFO[space.kind].label.toUpperCase()}</div>
          <h1 className="display">{space.name}</h1>
          {space.detail && <p className="space-hero-detail">{space.detail}</p>}
        </div>
        <div className="collection-actions">
          {course ? <button onClick={() => onStudy(course)}><Icon name="book" size={16}/>Study this class</button>
            : space.kind === "club" ? <button onClick={() => onNavigate("horizon")}><Icon name="flag" size={16}/>Explore clubs</button>
            : <button onClick={() => onNavigate("school")}><Icon name="building" size={16}/>Bells & contacts</button>}
          {next && <button onClick={() => onCalendar(next.date)}><Icon name="calendar" size={16}/>{dayName(next.date, today)}</button>}
          <button onClick={() => onDirections(place)}><Icon name="pin" size={16}/>{place ? "Find " + place.name : "School map"}</button>
        </div>
      </header>

      {marks && marks.work.length > 0 && <details className="collection-marks">
        <summary>Marks & work <span>{marks.missing ? marks.missing + " missing" : marks.marked + " graded"}</span></summary>
        <MarksSection marks={marks} selectedId={selectedId} onOpen={onOpen} />
      </details>}

      {space.posts.length > 3 && <input className="collection-search" type="search" aria-label="Search posts" placeholder="Find a post…" value={query} onChange={e => setQuery(e.target.value)} />}
      {!matches.length && <p role="status">No matches. <button className="text-btn" onClick={() => setQuery("")}>Clear search</button></p>}
      <div className={cx("space-cols", (!dates.length || !posts.length) && "posts-only")}>
        {!!dates.length && <section>
          <h3 className="group-label">Coming up</h3>
            <ol className="space-dates">
              {dates.map(({ item, date, kind }) => {
                const time = kind === "event" ? timeRange(item) : null;
                const preview = snippet(item, 92);
                return (
                  <li key={item.id + kind}>
                    <button className={cx("space-date", selectedId === item.id && "is-selected")} onClick={() => onOpen(item.id)}>
                      <span className="space-day">
                        <b>{fromISO(date).getDate()}</b>
                        <span>{fromISO(date).toLocaleDateString("en-US", { month: "short" })}</span>
                      </span>
                      <span className="space-date-body">
                        <span className="space-date-when">
                          {kind === "deadline" ? "Due " : ""}{dayName(date, today)}{time ? ` · ${time}` : ""}
                        </span>
                        <span className="space-date-title">{presentTitle(item).title}</span>
                        {preview && <span className="collection-preview">{preview}</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
        </section>}

        {!!posts.length && <section>
          <h3 className="group-label">{course ? "Class feed" : space.kind === "school" ? "Announcements" : "Club updates"}<span>{posts.length}</span></h3>
          <div className="space-posts">
            {posts.map((item) => (
              <ItemLine showSnippet={false} key={item.id} item={item} today={today} selected={selectedId === item.id} onOpen={onOpen}
                aside={<span className="mono muted">{postedAgo(item.date_posted, today)}</span>} />
            ))}
          </div>
        </section>}
      </div>
    </div>
  );
}

/** "yesterday", "3 days ago", or "May 9". */
function latest(iso: string, today: string): string {
  const ago = postedAgo(iso, today);
  return /^[A-Z][a-z]{2} \d/.test(ago) ? ago : ago.toLowerCase();
}

function MarksSection({ marks, selectedId, onOpen }: { marks: ClassMarks; selectedId: string | null; onOpen: (id: string) => void }) {
  return (
    <section className="marks">
      <div className="marks-summary">
        <span className="marks-label">Your average</span>
        <b className="mono">{marks.average == null ? "–" : `${Math.round(marks.average)}%`}</b>
        <span className="marks-sub">
          {marks.marked ? `from ${marks.marked} marked ${marks.marked === 1 ? "piece" : "pieces"} of work` : "No marks returned yet"}
        </span>
        <div className="marks-counts">
          <span><i className="is-jade" />{marks.handedIn} handed in</span>
          {marks.missing > 0 && <span><i className="is-rose" />{marks.missing} missing</span>}
        </div>
      </div>
      <div className="marks-list">

        {marks.work.map(({ item, status }) => (
          <button key={item.id} className={cx("mark-row", selectedId === item.id && "is-selected")} onClick={() => onOpen(item.id)}>
            <span className="mark-title">{presentTitle(item).title}</span>
            {status.kind === "marked" && status.percent != null && (
              <span className="mark-bar"><span style={{ width: `${Math.min(status.percent, 100)}%` }} /></span>
            )}
            <span className={cx("chip", STATUS_TONE[status.kind])}>{statusText(status)}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}
