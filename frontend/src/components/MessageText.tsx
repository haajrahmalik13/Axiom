import { find } from "linkifyjs";
import type { ReactNode } from "react";
import type { Item } from "../types";

type Span = { start: number; end: number; href: string; destination?: string };

// A closing parenthesis can run directly into the next label in plain-text
// newsletters. Keep balanced parentheses that belong to the URL itself.
function linkLength(value: string) {
  let depth = 0;
  for (let i = 0; i < value.length; i++) {
    if (value[i] === "(") depth++;
    if (value[i] === ")" && --depth < 0) return i;
  }
  return value.length;
}

function destinationOf(href: string) {
  try {
    const url = new URL(href);
    if (url.protocol === "mailto:") return url.pathname;
    if (["https:", "http:"].includes(url.protocol) && !url.username && !url.password) return url.host;
  } catch {
    // Leave malformed addresses as text.
  }
}

function linksIn(text: string, anchors: Item["email_links"]) {
  const spans: Span[] = [];
  for (const link of find(text, { defaultProtocol: "https" })) {
    const length = linkLength(link.value);
    const href = link.href.slice(0, link.href.length - (link.value.length - length));
    if (destinationOf(href)) spans.push({ start: link.start, end: link.start + length, href });
  }

  // HTML buttons may also have a matching label in the plain-text part.
  // Don't guess between repeated labels or replace a visible URL's target.
  for (const { label, href } of anchors ?? []) {
    const start = text.indexOf(label);
    const end = start + label.length;
    if (!label || start < 0 || start !== text.lastIndexOf(label)) continue;
    if (spans.some(s => start < s.end && end > s.start)) continue;
    const destination = destinationOf(href);
    if (destination) spans.push({ start, end, href, destination });
  }
  return spans.sort((a, b) => a.start - b.start);
}

/** Render only text and validated anchors, never the sender's HTML. */
export function MessageText({ text, anchors }: { text: string; anchors?: Item["email_links"] }) {
  const parts: ReactNode[] = [];
  let cursor = 0;
  for (const { start, end, href, destination } of linksIn(text, anchors)) {
    const mail = /^mailto:/i.test(href);
    parts.push(text.slice(cursor, start),
      <a key={start} href={href} target={mail ? undefined : "_blank"} rel="noopener noreferrer" title={href}>
        {text.slice(start, end)}{destination && <small> ({destination})</small>}
      </a>);
    cursor = end;
  }
  parts.push(text.slice(cursor));
  return <>{parts}</>;
}
