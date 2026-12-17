import { useMemo } from "react";
import type { Item } from "../types";
import { eventOverlaps } from "../lib/schedule";
import { formatTime } from "../lib/time";
import { presentTitle } from "../lib/present";
import { Icon } from "./Icon";

export function ScheduleConflicts({ items, date, onOpen }: { items: Item[]; date: string; onOpen: (id: string) => void }) {
  const overlaps = useMemo(() => eventOverlaps(items, date), [items, date]);
  if (!overlaps.length) return null;
  return (
    <details className="overlaps">
      <summary><Icon name="clock" size={15} /> {overlaps.length === 1 ? "Two events overlap" : `${overlaps.length} scheduling conflicts`}</summary>
      {overlaps.map(({ first, second, start, end }) => (
        <p key={JSON.stringify([first.id, second.id])}>
          <b>{formatTime(start)} – {formatTime(end)}</b>
          <button onClick={() => onOpen(first.id)}>{presentTitle(first).title}</button>
          {" and "}
          <button onClick={() => onOpen(second.id)}>{presentTitle(second).title}</button>
        </p>
      ))}
    </details>
  );
}
