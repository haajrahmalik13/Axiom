import type { Item } from "../types";
import { Icon } from "../components/Icon";
import { Empty, ItemLine, WhenChip, cx } from "../components/ui";
import { SOURCE_LABEL, isClosed, isNoise, noiseBucket } from "../lib/present";
import { daysBetween, postedAgo } from "../lib/time";

export type InboxTab = "active" | "done" | "filtered";
export type SourceFilter = "all" | "classroom" | "announcements" | "gmail";

export interface InboxFilters {
  tab: InboxTab;
  source: SourceFilter;
  query: string;
}

const TABS: { id: InboxTab; label: string }[] = [
  { id: "active", label: "Active" },
  { id: "done", label: "Done & dismissed" },
  { id: "filtered", label: "Filtered out" },
];

function inTab(item: Item, tab: InboxTab): boolean {
  if (tab === "filtered") return isNoise(item);
  if (tab === "done") return !isNoise(item) && isClosed(item);
  return !isNoise(item) && !isClosed(item);
}

/** The items the Inbox shows, newest first. Also used for j/k order. */
export function inboxList(items: Item[], { tab, source, query }: InboxFilters): Item[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return items
    .filter((item) => inTab(item, tab))
    .filter((item) => item.source !== "me") // the Inbox is what Axiom read; your own items live on Today
    .filter((item) => source === "all" || item.source === source)
    .filter((item) => {
      if (!words.length) return true;
      const text = `${item.title} ${item.content} ${item.sender ?? ""} ${item.course ?? ""}`.toLowerCase();
      return words.every((w) => text.includes(w));
    })
    .sort((a, b) => b.date_posted.localeCompare(a.date_posted));
}

function period(item: Item, today: string): string {
  const age = daysBetween(item.date_posted, today);
  if (age <= 0) return "Today";
  if (age === 1) return "Yesterday";
  if (age < 7) return "This week";
  if (age < 31) return "This month";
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
  const list = inboxList(items, filters);
  const groups: { label: string; items: Item[] }[] = [];
  for (const item of list) {
    const label = period(item, today);
    const last = groups[groups.length - 1];
    if (last?.label === label) last.items.push(item);
    else groups.push({ label, items: [item] });
  }
  const tabCount = (tab: InboxTab) => items.filter((item) => inTab(item, tab)).length;
  const sources: SourceFilter[] = ["all", "classroom", "announcements", "gmail"];

  return (
    <div className="view inbox">
      <header className="view-head compact">
        <div className="stamp">INBOX · {items.length} READ</div>
        <h1 className="display">Inbox</h1>
        <p className="briefing">Everything Axiom read from Classroom, your school's announcements and your email, in one place.</p>
      </header>

      <div className="toolbar">
        <div className="segmented" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={filters.tab === t.id}
              className={cx(filters.tab === t.id && "is-active")}
              onClick={() => onFilters({ ...filters, tab: t.id })}
            >
              {t.label}<span className="mono">{tabCount(t.id)}</span>
            </button>
          ))}
        </div>
        <label className="filter-search">
          <Icon name="search" size={15} />
          <input
            value={filters.query}
            onChange={(e) => onFilters({ ...filters, query: e.target.value })}
            placeholder="Filter this list"
            aria-label="Filter this list"
          />
        </label>
      </div>

      <div className="source-chips">
        {sources.map((s) => (
          <button
            key={s}
            className={cx("source-chip", filters.source === s && "is-active")}
            onClick={() => onFilters({ ...filters, source: s })}
          >
            {s === "all" ? "All sources" : SOURCE_LABEL[s]}
          </button>
        ))}
      </div>

      {filters.tab === "filtered" && list.length > 0 && (
        <p className="tab-note">
          <Icon name="shield" size={14} />
          These looked automated or promotional, so they're kept out of Today. Open one to see the exact reason. If Axiom got one wrong, open it in Gmail.
        </p>
      )}

      {list.length === 0 ? (
        <Empty icon="inbox" title={filters.query ? "No matches" : "Nothing here"}>
          {filters.query ? "Try fewer words, or another tab." : filters.tab === "done" ? "Items you mark done or dismiss end up here." : "When Axiom reads something new, it shows up here."}
        </Empty>
      ) : groups.map((group) => (
        <section key={group.label} className="inbox-group">
          <h3 className="group-label">{group.label}</h3>
          {group.items.map((item) => (
            <ItemLine
              key={item.id}
              item={item}
              today={today}
              selected={selectedId === item.id}
              onOpen={onOpen}
              aside={filters.tab === "filtered"
                ? <span className="chip tone-muted">{noiseBucket(item)}</span>
                : <span className="line-meta"><WhenOrPosted item={item} today={today} /></span>}
            />
          ))}
        </section>
      ))}
    </div>
  );
}

function WhenOrPosted({ item, today }: { item: Item; today: string }) {
  return (
    <>
      <WhenChip item={item} today={today} />
      <span className="mono muted posted">{postedAgo(item.date_posted, today)}</span>
    </>
  );
}
