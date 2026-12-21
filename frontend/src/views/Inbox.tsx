import { Sticker } from "../components/Sticker";
import type { Item } from "../types";
import { Icon } from "../components/Icon";
import { Empty, SourceGlyph, WhenChip, cx } from "../components/ui";
import { conciseCourse, SOURCE_LABEL, messageDates, isClosed, isNoise, kindOf, matchesMessage, noiseBucket, presentTitle, snippet, timeRange } from "../lib/present";
import { daysBetween, fromISO, shortDate } from "../lib/time";

export type InboxTab = "active" | "done" | "filtered";
export type SourceFilter = "all" | "classroom" | "announcements" | "gmail";

export interface InboxFilters {
  tab: InboxTab;
  source: SourceFilter;
  query: string;
}

const TABS: { id: InboxTab; label: string }[] = [
  { id: "active", label: "Active" },
  { id: "done", label: "History" },
  { id: "filtered", label: "Filtered" },
];

function messageTab(item: Item): InboxTab {
  if (isNoise(item)) return "filtered";
  return isClosed(item) ? "done" : "active";
}

/** Keep counts and j/k navigation in step with the visible results. */
function inboxResults(items: Item[], { tab, source, query }: InboxFilters) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const counts: Record<InboxTab, number> = { active: 0, done: 0, filtered: 0 };
  const list = items.filter((item) => {
    if (item.source === "me" || (source !== "all" && item.source !== source)) return false;
    if (!matchesMessage(item, words)) return false;
    const group = messageTab(item);
    counts[group]++;
    return group === tab;
  });
  list.sort((a, b) => b.date_posted.localeCompare(a.date_posted));
  return { counts, list };
}

export function inboxList(items: Item[], filters: InboxFilters): Item[] {
  return inboxResults(items, filters).list;
}

function period(item: Item, today: string): string {
  const age = daysBetween(item.date_posted, today);
  if (age <= 0) return "Today";
  if (age === 1) return "Yesterday";
  if (age < 7) return "Past 7 days";
  if (age < 31) return "Past month";
  return "Older";
}

interface Props {
  items: Item[];
  today: string;
  filters: InboxFilters;
  selectedId: string | null;
  onFilters: (filters: InboxFilters) => void;
  onOpen: (id: string) => void;
}

export function Inbox({ items, today, filters, selectedId, onFilters, onOpen }: Props) {
  const { list, counts } = inboxResults(items, filters);
  const groups: { label: string; items: Item[] }[] = [];
  for (const item of list) {
    const label = period(item, today);
    const last = groups[groups.length - 1];
    if (last?.label === label) last.items.push(item);
    else groups.push({ label, items: [item] });
  }
  const sources: SourceFilter[] = ["all", "classroom", "announcements", "gmail"];

  return (
    <div className="view inbox">
      <header className="inbox-head">
        <h1 className="display"><Sticker page="inbox" />Inbox</h1>
        <label className="message-search">
          <Icon name="search" size={18} />
          <input
            type="search"
            value={filters.query}
            onChange={(e) => onFilters({ ...filters, query: e.target.value })}
            placeholder="Search messages"
            aria-label="Search messages"
          />
        </label>
        <label className="source-select">
          <Icon name="filter" size={17} />
          <select
            aria-label="Filter by source"
            value={filters.source}
            onChange={(e) => onFilters({ ...filters, source: e.target.value as SourceFilter })}
          >
            {sources.map((s) => <option key={s} value={s}>{s === "all" ? "All sources" : SOURCE_LABEL[s]}</option>)}
          </select>
          <Icon name="chevron" size={15} />
        </label>
      </header>
      <div className="inbox-tabs" role="group" aria-label="Message status">
        {TABS.map((t) => (
          <button
            key={t.id}
            aria-pressed={filters.tab === t.id}
            title={t.id === "done" ? "Done and dismissed messages" : undefined}
            onClick={() => onFilters({ ...filters, tab: t.id })}
          >
            {t.label}<span className="mono">{counts[t.id]}</span>
          </button>
        ))}
      </div>

      {filters.tab === "filtered" && list.length > 0 && (
        <p className="tab-note">
          <Icon name="shield" size={14} />
          PETHS Bulletin keeps automated and promotional messages off Today. Open a message to see why.
        </p>
      )}

      {filters.tab === "done" && list.length > 0 && <p className="tab-note">Messages you marked done or dismissed. Open one to restore it.</p>}
      {list.length === 0 ? (
        <Empty icon="inbox" title={filters.query || filters.source !== "all" ? "No matches" : "Nothing here"}>
          {filters.query || filters.source !== "all" ? "Try fewer words, all sources or another tab." : filters.tab === "done" ? "Items you mark done or dismiss end up here." : "When PETHS Bulletin reads something new, it shows up here."}
        </Empty>
      ) : groups.map((group) => (
        <section key={group.label} className="inbox-group">
          <h2>{group.label}</h2>
          <div className="message-list">
            {group.items.map((item) => (
              <MessageRow key={item.id} item={item} today={today} selected={selectedId === item.id} onOpen={onOpen} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

// A sender keeps the same colour as you filter or move between groups.
const colours = ["#b8aaff", "#86dcca", "#ffa7bf", "#92c6ff", "#ffca8d", "#d9a6ff"];

function MessageRow({ item, today, selected, onOpen }: {
  item: Item; today: string; selected: boolean; onOpen: Props["onOpen"];
}) {
  const { title, context } = presentTitle(item);
  const preview = snippet(item);
  const noise = isNoise(item);
  const kind = kindOf(item);
  const names = context.split(/[@(]/)[0].match(/[\p{L}\p{N}]+/gu) ?? [];
  const initials = names.slice(0, 2).map(word => Array.from(word)[0]).join("").toUpperCase();
  const hash = Array.from(context).reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const colour = item.source === "gmail" ? colours[hash % colours.length]
    : item.source === "classroom" ? "var(--jade)" : "var(--amber)";
  return (
    <button
      id={"item-" + item.id}
      className={cx("message-row", selected && "is-selected")}
      onClick={() => onOpen(item.id)}
      aria-haspopup="dialog"
    >
      {item.source === "gmail" && initials ? (
        <span aria-hidden="true" className="sender-avatar" style={{ color: colour }}>{initials}</span>
      ) : <SourceGlyph source={item.source} size={44} />}
      <span className="message-byline" style={{ color: colour }}>
        <span title={context}>{item.source === "classroom" ? conciseCourse(context) : context}</span>
        {daysBetween(item.date_posted, today) > 1 && <time dateTime={item.date_posted}> · {shortDate(item.date_posted)}</time>}
        {!noise && <em className={`tl-tag tag-${kind.tone}`}>{kind.label}</em>}
      </span>
      <span className="message-subject">{title}</span>
      {!noise && <Facts item={item} today={today} />}
      {preview && <span className="message-preview">{preview}</span>}
      <span className="message-meta">
        {noise ? <span className="chip tone-muted">{noiseBucket(item)}</span>
          : <WhenChip item={item} today={today} />}
        <Icon name="chevronRight" size={18} />
      </span>
    </button>
  );
}

/** The when and where of a message on one line, so you don't have to read the whole preview. */
function Facts({ item, today }: { item: Item; today: string }) {
  const day = (iso: string) => fromISO(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  const { event, deadline, featured } = messageDates(item, today);
  const time = timeRange(item);
  const facts: { icon: "calendar" | "clock" | "pin" | "flag"; text: string }[] = [];
  if (event && event !== featured) facts.push({ icon: "calendar", text: day(event) });
  if (event && time) facts.push({ icon: "clock", text: time });
  if (item.location) facts.push({ icon: "pin", text: item.location });
  if (deadline && deadline !== featured)
    facts.push({ icon: "flag", text: `${item.registration_deadline === deadline ? "Signup closed" : "Due"} ${day(deadline)}` });
  if (!facts.length) return null;
  return (
    <span className="message-facts">
      {facts.map(f => <span key={f.icon}><Icon name={f.icon} size={14} />{f.text}</span>)}
    </span>
  );
}
