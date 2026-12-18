import type { Item } from "../types";

function clean(text: string): string {
  return text
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, " ").trim();
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function stripThread(text: string): string {
  return text.replace(/^(?:(?:re|fwd?)\s*:\s*)+/i, "") || text;
}

function reaction(subject: string, sender: string) {
  if (!/^LinkedIn$/i.test(sender)) return null;
  const match = stripThread(subject).match(/^(.+?)\s+(reacted to|commented on) (?:this|a) post:\s*(.*)$/i);
  if (!match) return null;
  const name = match[1].split(/\s+[-–—]\s+/)[0];
  return { title: name + " " + match[2] + " a post", preview: match[3] };
}

/** Recognition is deliberately narrow. Keep unfamiliar subjects and all original data intact. */
export function emailTitle(item: Item, sender: string): string {
  let title = stripThread(clean(item.title));
  // Strip a greeting only when the same name appears in the message.
  const name = title.match(/^([A-Z][a-z'’-]+),\s+(?=\S)/);
  if (name && !/^(Reminder|Update|Important|Urgent|Cancelled|Canceled|Attention)$/.test(name[1])
      && new RegExp("\\b" + name[1] + "\\b").test(item.content)) {
    title = capitalize(title.slice(name[0].length));
  }

  const post = reaction(title, sender);
  if (post) return post.title;

  const event = title.match(/^The (?:hackathon|competition|workshop|event) starts (tomorrow|today)!?\s+[-–—]\s+(.+)$/i);
  if (event) return event[2] + " starts " + event[1].toLowerCase();

  const cover = title.match(/^(?:((?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?)\s+)?shift sub needed[!.]*$/i);
  if (cover) return "Shift cover needed" + (cover[1] ? " · " + capitalize(cover[1].toLowerCase()) : "");

  if (/\blifeguards?\b/i.test(item.content)) {
    title = title.replace(/^LG shift available\b/i, "Lifeguard shift available");
  }

  return title
    .replace(/^Competition launch:\s+(?=.)/i, "Competition · ")
    .replace(/^(?:new )?assignment posted:\s+(?=.)/i, "Assignment · ")
    .replace(/\b(?:REMINDER|DUE|TODAY|TOMORROW|PLEASE|IMPORTANT|UPDATE|SHIFT|SHIFTS|AVAILABLE|CANCELLED|CANCELED|POSTPONED|MEETING|DEADLINE|EXTENDED|REGISTRATION|OPEN|CLOSED|NEEDED|FRIDAY|MONDAY|TUESDAY|WEDNESDAY|THURSDAY|SATURDAY|SUNDAY)\b/g,
      (word, offset) => offset === 0 || (word.endsWith("DAY") && word !== "TODAY")
        ? capitalize(word.toLowerCase()) : word.toLowerCase())
    .replace(/!{2,}/g, "!") || "No subject";
}

function withoutPrefix(text: string, prefix: string, allowSpace = false): string {
  if (!prefix || !text.toLowerCase().startsWith(prefix.toLowerCase())) return text;
  const rest = text.slice(prefix.length);
  if (allowSpace || /^\s*[:·–—-]\s+/.test(rest)) return rest.replace(/^(?:\s*[:·–—-])?\s*/, "");
  return rest ? text : "";
}

function excerpt(text: string, max: number): string {
  if (text.length <= max) return text;
  if (max < 2) return max === 1 ? "…" : "";
  const cut = text.slice(0, max - 1);
  const boundary = cut.lastIndexOf(" ");
  return (boundary > 0 ? cut.slice(0, boundary) : cut).replace(/[,;:–—-]+$/, "") + "…";
}

export function previewText(item: Item, title: string, context: string, max: number): string {
  const email = item.source === "gmail";
  const post = email && reaction(clean(item.title), context);
  const summary = item.summary?.trim();
  const raw = summary || (post ? post.preview : item.content) || "";
  const [firstLine] = raw.split("\n", 1);
  const repeatsTitle = [item.title, title].some(t => clean(t).toLowerCase() === clean(firstLine).toLowerCase());
  let text = clean(repeatsTitle ? raw.slice(firstLine.length) : raw)
    .replace(/<?https?:\/\/\S+>?/gi, "")
    .replace(/(?:^|\s)\S*\/(?:viewform|edit|view|usp=)\S*/gi, " ")
    .replace(/[A-Za-z0-9_-]{25,}/g, token => /\d/.test(token) && /[a-z]/i.test(token) ? "" : token)
    .replace(/\(\s*\)|\[\s*\]|<\s*>/g, "")
    .replace(/\s+/g, " ").trim();
  text = withoutPrefix(withoutPrefix(text, clean(item.title)), title);
  if (email && !summary && !post) {
    const afterSender = withoutPrefix(text, context, true);
    if (/^(?:hey|hi|hello)\b/i.test(afterSender)) text = afterSender;
    text = text
      .replace(/^(?:hi|hey|hello|dear)(?:\s+(?:everyone|there|all|team|folks|students))?\s*[,!:]\s*/i, "")
      .replace(/^(?:Hi|Hey|Hello|Dear)\s+\p{Lu}[\p{L}'’-]*(?: \p{Lu}[\p{L}'’-]*)?\s*[,!:]\s*/u, "")
      .replace(/\s+(?:unsubscribe|manage (?:email )?preferences|view (?:this email )?in (?:your )?browser)\b.*$/i, "");
    text = withoutPrefix(text, title);
  }
  // Prefer a complete thought to a second sentence cut in half.
  const first = text.match(/^(.{36,}?[.!?])\s+(?=[A-Z])/);
  return excerpt(first && first[1].length <= max ? first[1] : text, max);
}
