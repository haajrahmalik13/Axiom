import { useEffect, useMemo, useRef, useState } from "react";
import type { Item } from "../types";
import { Icon, type IconName } from "./Icon";
import { SourceGlyph, WhenChip, cx } from "./ui";
import { VIEWS, type View } from "../lib/routes";
import { findPlace, type Place } from "../lib/school";
import { isNoise, presentTitle } from "../lib/present";
import { KIND_INFO, type Space } from "../lib/spaces";

interface Props {
  open: boolean;
  items: Item[];
  today: string;
  connected: boolean;
  onClose: () => void;
  onDirections: (place: Place) => void;
  onNavigate: (view: View) => void;
  onOpenItem: (id: string) => void;
  onSync: () => void;
  onSignOut: () => void;
  onAdd: () => void;
  spaces: Space[];
  onSpace: (id: string) => void;
}

type Entry =
  | { kind: "command"; id: string; label: string; hint: string; icon: IconName; run: () => void }
  | { kind: "item"; id: string; item: Item };

const SHORTCUTS: [string, string][] = [
  ["⌘K or /", "Search"],
  ["1 – 9", "Switch page"],
  ["j / k", "Move through a list"],
  ["Enter", "Open"],
  ["e", "Mark done"],
  ["x", "Dismiss"],
  ["Esc", "Close"],
];

/** Lower-case words that all have to appear somewhere in the item. */
function matches(item: Item, words: string[]): boolean {
  const haystack = [item.title, item.content, item.sender, item.course, item.club, item.teacher, item.location]
    .filter(Boolean).join(" ").toLowerCase();
  return words.every((word) => haystack.includes(word));
}

export function CommandPalette({ open, items, today, connected, onClose, onDirections, onNavigate, onOpenItem, onSync, onSignOut, onAdd, spaces, onSpace }: Props) {
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setCursor(0);
      window.setTimeout(() => input.current?.focus(), 0);
    }
  }, [open]);

  const entries = useMemo<Entry[]>(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const commands: Entry[] = [
      ...VIEWS.map((v): Entry => ({
        kind: "command", id: `go-${v.id}`, label: `Go to ${v.label}`, hint: v.blurb, icon: v.icon,
        run: () => onNavigate(v.id),
      })),
      ...(connected ? [{
        kind: "command" as const, id: "sync", label: "Sync now", hint: "Check Classroom and Gmail for new items",
        icon: "sync" as IconName, run: onSync,
      }] : []),
      {
        kind: "command", id: "add", label: "Add a to-do or event", hint: "Your own plans, on your timeline (n)",
        icon: "plus", run: onAdd,
      },
      {
        kind: "command", id: "sign-out", label: "Sign out", hint: "Leave Axiom on this device",
        icon: "person", run: onSignOut,
      },
    ];
    const matchingCommands = commands.filter((c) =>
      c.kind === "command" && words.every((w) => c.label.toLowerCase().includes(w)));
    if (!words.length) return matchingCommands;

    const matchingSpaces = spaces
      .filter((s) => words.every((w) => s.name.toLowerCase().includes(w)))
      .map((s): Entry => ({
        kind: "command", id: `space-${s.id}`, label: s.name, icon: KIND_INFO[s.kind].icon,
        hint: `${KIND_INFO[s.kind].label} · ${s.upcoming.length ? `${s.upcoming.length} coming up` : `${s.posts.length} posts`}`,
        run: () => onSpace(s.id),
      }));

    const found = items
      .filter((item) => matches(item, words))
      .sort((a, b) => Number(isNoise(a)) - Number(isNoise(b)) || b.date_posted.localeCompare(a.date_posted))
      .slice(0, 8)
      .map((item): Entry => ({ kind: "item", id: item.id, item }));
    const results = [...matchingSpaces, ...found, ...matchingCommands];
    const room = findPlace(query);
    if (room) results.unshift({
      kind: "command", id: "directions", label: "Directions to " + room.name, icon: "map",
      hint: "School map · Floor " + room.floor, run: () => onDirections(room),
    });
    return results;
  }, [query, items, connected, spaces, onDirections, onNavigate, onSync, onSignOut, onAdd, onSpace]);

  if (!open) return null;

  const choose = (entry: Entry | undefined) => {
    if (!entry) return;
    onClose();
    if (entry.kind === "command") entry.run();
    else onOpenItem(entry.item.id);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowDown") { event.preventDefault(); setCursor((c) => Math.min(c + 1, entries.length - 1)); }
    else if (event.key === "ArrowUp") { event.preventDefault(); setCursor((c) => Math.max(c - 1, 0)); }
    else if (event.key === "Enter") { event.preventDefault(); choose(entries[cursor]); }
    else if (event.key === "Escape") { event.preventDefault(); onClose(); }
  };

  return (
    <div className="palette-backdrop" onMouseDown={onClose}>
      <div className="palette" role="dialog" aria-label="Search" onMouseDown={(e) => e.stopPropagation()}>
        <div className="palette-input">
          <Icon name="search" size={18} />
          <input
            ref={input}
            value={query}
            onChange={(e) => { setQuery(e.target.value); setCursor(0); }}
            onKeyDown={onKeyDown}
            placeholder="Search items, rooms and commands"
            aria-label="Search"
          />
          <kbd>esc</kbd>
        </div>

        <div className="palette-results">
          {entries.length === 0 && <p className="palette-empty">Nothing matches “{query}”.</p>}
          {entries.map((entry, i) => (
            <button
              key={entry.id}
              className={cx("palette-row", i === cursor && "is-active")}
              onMouseEnter={() => setCursor(i)}
              onClick={() => choose(entry)}
            >
              {entry.kind === "command" ? (
                <>
                  <span className="palette-icon"><Icon name={entry.icon} size={16} /></span>
                  <span className="palette-text"><b>{entry.label}</b><span>{entry.hint}</span></span>
                </>
              ) : (
                <>
                  <SourceGlyph source={entry.item.source} size={26} />
                  <span className="palette-text">
                    <b>{presentTitle(entry.item).title}</b>
                    <span>{presentTitle(entry.item).context}{isNoise(entry.item) ? " · filtered" : ""}</span>
                  </span>
                  <WhenChip item={entry.item} today={today} />
                </>
              )}
            </button>
          ))}
        </div>

        {!query && (
          <div className="palette-keys">
            {SHORTCUTS.map(([keys, label]) => (
              <span key={label}><kbd>{keys}</kbd>{label}</span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
