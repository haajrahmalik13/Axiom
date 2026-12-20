"""Gmail connector: recent emails as announcements."""

import base64
import os
import re
from datetime import date, datetime, timezone
from html import unescape
from html.parser import HTMLParser

from googleapiclient.discovery import build

from backend.sources import classroom_email, slide_announcements

SOURCE = "gmail"
MAX_CONTENT = 5000

# Skip promotions and social mail; school filtering happens in analysis.
DEFAULT_QUERY = os.getenv(
    "AXIOM_GMAIL_QUERY",
    "newer_than:30d -category:promotions -category:social -in:drafts -in:sent",
)


# School mail searched separately and including Spam, where Gmail often files
# forwards from a school account: Classroom notifications and slide decks.
SCHOOL_QUERY = (
    f'{{"{classroom_email.SENDER}" '
    '(subject:announcements has:attachment filename:pdf)} '
    'newer_than:60d -in:trash'
)


def fetch(creds, query=DEFAULT_QUERY, max_results=50):
    service = build("gmail", "v1", credentials=creds, cache_discovery=False)

    ids = _list_ids(service, query, max_results)
    for message_id in _list_ids(service, SCHOOL_QUERY, max_results, include_spam=True):
        if message_id not in ids:
            ids.append(message_id)

    items = []
    for message_id in ids:
        message = service.users().messages().get(
            userId="me", id=message_id, format="full"
        ).execute()
        items.extend(
            _slide_items(service, message) or [normalize_message(message)]
        )
    return items


def _slide_items(service, message):
    """Items for each slide of an attached announcements deck, or []."""
    payload = message.get("payload", {})
    headers = _headers(payload)
    attachments = list_attachments(payload)
    if not slide_announcements.is_slide_announcement(headers.get("subject"), attachments):
        return []

    try:
        slides = []
        for attachment in attachments:
            if attachment["filename"].lower().endswith(".pdf"):
                data = service.users().messages().attachments().get(
                    userId="me", messageId=message["id"], id=attachment["id"]
                ).execute()["data"]
                slides.extend(slide_announcements.slides_from_pdf(_decode_bytes(data)))
    except Exception:  # unreadable PDF: keep the email as a plain item
        return []

    body = extract_body(payload)
    _, original_sender, _ = classroom_email.unwrap_forward(
        body, headers.get("from"), headers.get("subject")
    )
    return slide_announcements.items_from_slides(
        slides,
        school=_display_name(original_sender),
        received=date.fromisoformat(_iso_date(message.get("internalDate"))),
        url=f"https://mail.google.com/mail/u/0/#all/{message['id']}",
    )


def list_attachments(payload):
    """Every attached file: filename, MIME type and attachment id."""
    found = []
    if payload.get("filename") and payload.get("body", {}).get("attachmentId"):
        found.append({
            "filename": payload["filename"],
            "mime_type": payload.get("mimeType", ""),
            "id": payload["body"]["attachmentId"],
        })
    for child in payload.get("parts", []) or []:
        found.extend(list_attachments(child))
    return found


def _headers(payload):
    return {h["name"].lower(): h["value"] for h in payload.get("headers", [])}


def _display_name(sender):
    """'Trudeau HS <office@school.ca>' -> 'Trudeau HS'."""
    name = (sender or "").split("<")[0].strip().strip('"')
    return name or sender


def _list_ids(service, query, max_results, include_spam=False):
    listing = service.users().messages().list(
        userId="me", q=query, maxResults=max_results,
        includeSpamTrash=include_spam,
    ).execute()
    return [ref["id"] for ref in listing.get("messages", [])]


def normalize_message(message):
    payload = message.get("payload", {})
    headers = _headers(payload)

    subject = headers.get("subject", "").strip() or "(no subject)"
    sender = headers.get("from")
    body, anchors = _body_and_anchors(payload)
    body = body or unescape(message.get("snippet", ""))
    body = body.strip() or subject
    received = _iso_date(message.get("internalDate"))
    gmail_url = f"https://mail.google.com/mail/u/0/#all/{message['id']}"

    if classroom_email.is_notification(sender, body):
        item = classroom_email.parse(body, sender, subject, date.fromisoformat(received))
        if item:
            item["id"] = item["id"] or f"gmail-{message['id']}"
            item["content"] = item["content"][:MAX_CONTENT]
            item["gmail_url"] = gmail_url
            return item

    content = body[:MAX_CONTENT]
    item = {
        "id": f"gmail-{message['id']}",
        "title": subject,
        "content": content,
        "source": SOURCE,
        "date_posted": received,
        "sender": sender,
        "url": gmail_url,
        "labels": message.get("labelIds", []),
        "bulk": is_bulk(headers),
    }
    # Keep button destinations separate from text used in previews and analysis.
    # The existing sync backfills new fields when it sees a message again.
    links = [
        {"label": label, "href": href}
        for label, href in anchors
        if label in content and href not in content
    ]
    if links:
        item["email_links"] = links
    return item


def is_bulk(headers):
    """Mailing-list or auto-generated mail (newsletters, notifications)."""
    return (
        "list-unsubscribe" in headers
        or headers.get("precedence", "").lower() in ("bulk", "list", "junk")
        or headers.get("auto-submitted", "no").lower() != "no"
    )


def extract_body(payload):
    """Return the plain text of an email, preferring text/plain over HTML."""
    return _body_and_anchors(payload)[0]


def _body_and_anchors(payload):
    plain = _find_part(payload, "text/plain")
    html = _find_part(payload, "text/html")
    parser = _TextExtractor()
    if html:
        parser.feed(html)
        parser.close()
    return _normalize_whitespace(plain or "".join(parser.parts)), parser.anchors


def _find_part(part, mime_type):
    if part.get("filename"):
        return None  # Never derive message links from attached files.
    if part.get("mimeType") == mime_type:
        data = part.get("body", {}).get("data")
        if data:
            return _decode(data)

    for child in part.get("parts", []) or []:
        found = _find_part(child, mime_type)
        if found:
            return found
    return None


def _decode(data):
    return _decode_bytes(data).decode("utf-8", errors="replace")


def _decode_bytes(data):
    return base64.urlsafe_b64decode(data + "=" * (-len(data) % 4))


class _TextExtractor(HTMLParser):
    BLOCK_TAGS = {"p", "div", "br", "li", "tr", "h1", "h2", "h3", "h4"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []
        self.anchors = []
        self._anchor = None
        self._skip = 0

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style"):
            self._skip += 1
        elif tag == "a" and not self._skip:
            href = (dict(attrs).get("href") or "").strip()
            self._anchor = (len(self.parts), href)
        elif tag in self.BLOCK_TAGS:
            self.parts.append("\n")

    def handle_endtag(self, tag):
        if tag in ("script", "style") and self._skip:
            self._skip -= 1
        elif tag == "a" and self._anchor and not self._skip:
            start, href = self._anchor
            self._anchor = None
            label = _normalize_whitespace("".join(self.parts[start:]))
            if (0 < len(label) <= 200 and len(self.anchors) < 50
                    and len(href) <= MAX_CONTENT
                    and re.fullmatch(r"(?:https?://|mailto:)\S+", href, re.I)):
                self.anchors.append((label, href))

    def handle_data(self, data):
        if not self._skip:
            self.parts.append(data)


def _normalize_whitespace(text):
    text = text.replace("\r\n", "\n").replace("\xa0", " ")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n\s*\n+", "\n\n", text)
    return text.strip()


def _iso_date(internal_date_ms):
    if not internal_date_ms:
        return datetime.now(timezone.utc).date().isoformat()
    seconds = int(internal_date_ms) / 1000
    return datetime.fromtimestamp(seconds, timezone.utc).date().isoformat()
