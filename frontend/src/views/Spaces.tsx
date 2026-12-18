import type { Item } from "../types";
import { Icon } from "../components/Icon";
import { Axi } from "../components/Axi";
import { Empty, ItemLine, cx } from "../components/ui";
import { KIND_INFO, type Space, type SpaceKind } from "../lib/spaces";
import { presentTitle, timeRange } from "../lib/present";
import { STATUS_TONE, classMarks, statusText, type ClassMarks } from "../lib/marks";
import { dayName, daysBetween, fromISO, postedAgo } from "../lib/time";

interface Props {
  items: Item[];
  today: string;
  selectedId: string | null;
  onOpen: (id: string) => void;
  spaces: Space[];
  spaceId: string | null;
  onSpace: (id: string | null) => void;
}

const KINDS: SpaceKind[] = ["class", "club", "school"];

const KIND_BLURB: Record<SpaceKind, string> = {
  class: "Classroom posts and work, one page per course.",
  club: "Found in the morning slides and your mail: whoever signed or named the post.",
  school: "Morning slides and school mail that aren't from one class or club.",
};

export function Spaces({ spaces, spaceId, today, selectedId, onOpen, onSpace }: Props) {
  const space = spaces.find((s) => s.id === spaceId);
  if (space) return <SpacePage space={space} today={today} selectedId={selectedId} onOpen={onOpen} onBack={() => onSpace(null)} />;

  const count = (kind: SpaceKind) => spaces.filter((s) => s.kind === kind).length;
  const classes = count("class"), clubs = count("club");
  const upcoming = spaces.reduce((n, s) => n + s.upcoming.length, 0);

  return (
    <div className="view spaces">
      <header className="view-head compact">
        <div className="stamp">SPACES · {spaces.length}</div>
        <h1 className="display">Your spaces</h1>
        <p className="briefing">Every class, club and team gets its own page, built from what they post. Nothing to set up.</p>
      </header>

      {spaces.length === 0 ? (
        <Empty icon="spaces" title="No spaces yet">
          Spaces appear once Axiom has read your Classroom and the morning announcements. Sync to fill them.
        </Empty>
      ) : (
        <>
          <div className="spaces-hello">
            <Axi mood="happy" size={64} />
            <p className="bubble">
              I found {plural(classes, "class", "classes")} and {plural(clubs, "club or team", "clubs and teams")} in your messages.
              {upcoming > 0 ? ` Between them, ${plural(upcoming, "thing is", "things are")} coming up.` : " Nothing is coming up in any of them."}
            </p>
          </div>

          {KINDS.map((kind) => {
            const group = spaces.filter((s) => s.kind === kind);
            if (!group.length) return null;
            return (
              <section key={kind} className="space-group">
                <h3 className="group-label"><Icon name={KIND_INFO[kind].icon} size={14} />{KIND_INFO[kind].label}<span>{group.length}</span></h3>
                <p className="space-group-blurb">{KIND_BLURB[kind]}</p>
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
          <><span className="space-next-when">{dayName(next.date, today)}</span>{presentTitle(next.item).title}</>
        ) : "Nothing coming up"}
      </span>
      <span className="space-card-foot">
        {plural(space.posts.length, "post", "posts")} · latest {latest(space.lastPosted, today)}
      </span>
    </button>
  );
}

function SpacePage({ space, today, selectedId, onOpen, onBack }: {
  space: Space; today: string; selectedId: string | null; onOpen: (id: string) => void; onBack: () => void;
}) {
  const thisWeek = space.upcoming.filter((u) => daysBetween(today, u.date) < 7).length;
  const marks = space.kind === "class" ? classMarks(space.posts, today) : null;
  return (
    <div className="view space-page" style={{ "--c": space.color } as React.CSSProperties}>
      <button className="back-link" onClick={onBack}><Icon name="chevron" size={14} />All spaces</button>

      <header className="space-hero">
        <span className="space-icon is-large"><Icon name={KIND_INFO[space.kind].icon} size={26} /></span>
        <div>
          <div className="stamp">{KIND_INFO[space.kind].label.toUpperCase()}</div>
          <h1 className="display">{space.name}</h1>
          {space.detail && <p className="space-hero-detail">{space.detail}</p>}
        </div>
      </header>

      <div className="glance-row space-stats">
        <div><b>{space.upcoming.length}</b><span>coming up</span></div>
        <div><b>{thisWeek}</b><span>in the next 7 days</span></div>
        <div><b>{space.posts.length}</b><span>{space.posts.length === 1 ? "post" : "posts"}</span></div>
      </div>

      {marks && marks.work.length > 0 && <MarksSection marks={marks} selectedId={selectedId} onOpen={onOpen} />}

      <div className="space-cols">
        <section>
          <h3 className="group-label">Coming up</h3>
          {space.upcoming.length === 0 ? (
            <p className="space-quiet">No dates coming up from {space.name}. New ones show up here after each sync.</p>
          ) : (
            <ol className="space-dates">
              {space.upcoming.map(({ item, date, kind }) => {
                const time = kind === "event" ? timeRange(item) : null;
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
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <section>
          <h3 className="group-label">All posts</h3>
          <div className="space-posts">
            {space.posts.map((item) => (
              <ItemLine key={item.id} item={item} today={today} selected={selectedId === item.id} onOpen={onOpen}
                aside={<span className="mono muted">{postedAgo(item.date_posted, today)}</span>} />
            ))}
          </div>
        </section>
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
        <h3 className="group-label">Marks &amp; work</h3>
        {marks.work.map(({ item, status }) => (
          <button key={item.id} className={cx("mark-row", selectedId === item.id && "is-selected")} onClick={() => onOpen(item.id)}>
            <span className="mark-title">{presentTitle(item).title}</span>
            {status.kind === "marked" && status.percent != null && (
              <span className="mark-bar"><span style={{ width: `${Math.min(status.percent, 100)}%` }} /></span>
            )}
            <span className={cx("chip", STATUS_TONE[status.kind])}>{statusText(status)}</span>
          </button>
        ))}
        {!marks.marked && (
          <p className="marks-note">When your teacher returns work in Classroom, the mark shows up here after the next sync.</p>
        )}
      </div>
    </section>
  );
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}
