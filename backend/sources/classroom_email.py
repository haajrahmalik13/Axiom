"""Turn Google Classroom notification emails into Classroom items.

Used when the school blocks direct Classroom API access: the school account
forwards its Classroom notifications to a personal Gmail that PETHS Bulletin reads.
Handles both auto-forwarded emails (original sender kept) and manual
forwards ("---------- Forwarded message ---------" wrapper).
"""

import base64
import re
from datetime import date, timedelta
from urllib.parse import parse_qs, unquote, urlparse

from backend.sources.classroom import shorten

SENDER = "no-reply@classroom.google.com"
FORWARD_MARKER = "---------- Forwarded message ---------"

# Classroom link path letter -> item kind used in ids (matches the API ids).
PATH_KINDS = {"p": "ann", "a": "work", "m": "mat", "sa": "work"}

MONTHS = {m: i for i, m in enumerate(
    ["jan", "feb", "mar", "apr", "may", "jun",
     "jul", "aug", "sep", "oct", "nov", "dec"], start=1)}

_LINK = re.compile(r"^<(https?://\S+)>$")
_POSTED = re.compile(
    r"Posted on (\d{1,2}:\d{2}\s*[AP]M),\s+([A-Za-z]{3})[a-z]*\s+(\d{1,2})"
    r"(?:,\s+(\d{4}))?(?:\s+\(([A-Z]+)\))?(?:\s+by\s+(.+))?"
)
_DUE = re.compile(
    r"\bDue:?\s+(?:[A-Za-z]{3},?\s+)?([A-Za-z]{3})[a-z]*\s+(\d{1,2})"
    r"(?:,?\s+(\d{4}))?(?:,?\s+(\d{1,2}:\d{2}\s*[AP]M))?",
    re.IGNORECASE,
)


def is_notification(sender, body):
    """True for a Classroom email, sent directly or forwarded."""
    if SENDER in (sender or ""):
        return True
    head = body[:1500]
    return FORWARD_MARKER in head and SENDER in head


def parse(body, sender, subject, received):
    """Return a Classroom item dict, or None if the email isn't parseable.

    received: the date the email arrived, used to work out missing years.
    """
    body, sender, subject = unwrap_forward(body, sender, subject)
    lines = [line.strip() for line in body.splitlines()]

    course_index, course_url = _find_course_link(lines)
    if course_index is None:
        return None
    course = _previous_text(lines, course_index)

    details_index = _index_of(lines, "See details", start=course_index)
    if details_index is None:
        return None
    details_url = _link_at(lines, details_index + 1)

    # Between the course link and "See details": kind line, then the text.
    block = [l for l in lines[course_index + 1:details_index] if l and not _LINK.match(l)]
    if not block:
        return None
    kind_label, text_lines = block[0], block[1:]
    text = "\n".join(text_lines).strip() or _subject_text(subject) or kind_label

    ids = _ids_from_url(details_url) or _ids_from_url(course_url)
    course_id, kind, post_id = ids if ids else (None, "post", None)

    posted = _POSTED.search(body)
    teacher = (posted.group(6).strip() if posted and posted.group(6)
               else _teacher_from_sender(sender))
    date_posted = (_resolve_date(posted.group(2), posted.group(3), posted.group(4), received)
                   if posted else None) or received

    due = _DUE.search("\n".join(text_lines) + "\n" + subject)
    due_date = _resolve_date(due.group(1), due.group(2), due.group(3), received,
                             prefer_future=True) if due else None
    due_time = due.group(4) if due else None

    item_id = (f"classroom-{kind}-{course_id}-{post_id}" if course_id and post_id
               else None)

    return {
        "id": item_id,
        "title": f"{course}: {shorten(text.splitlines()[0])}",
        "content": text,
        "source": "classroom",
        "date_posted": date_posted.isoformat(),
        "course": course,
        "teacher": teacher,
        "url": _clean_url(details_url),
        "classroom_type": kind_label.removeprefix("New ").strip().lower(),
        "due_date": due_date.isoformat() if due_date else None,
        "due_time": due_time,
        "via": "gmail",
    }


# Forward wrapper

def unwrap_forward(body, sender, subject):
    """Strip a manual-forward header and return the original sender/subject."""
    start = body.find(FORWARD_MARKER)
    if start == -1:
        return body, sender, subject

    rest = body[start + len(FORWARD_MARKER):].lstrip("\n")
    header, _, inner = rest.partition("\n\n")
    fields = {}
    for line in header.splitlines():
        key, sep, value = line.partition(":")
        if sep:
            fields[key.strip().lower()] = value.strip()

    return inner, fields.get("from", sender), fields.get("subject", subject)


def _teacher_from_sender(sender):
    match = re.match(r'\s*"?(.+?)\s*\(Classroom\)', sender or "")
    return match.group(1) if match else None


def _subject_text(subject):
    """'New announcement: "Place your votes!…"' -> 'Place your votes!…'"""
    match = re.search(r':\s*"(.+)"\s*$', subject or "")
    return match.group(1) if match else None


# Layout helpers

def _find_course_link(lines):
    """The first link to a course page (…/c/<id> with no post part)."""
    for i, line in enumerate(lines):
        url = _link_at(lines, i)
        if url and re.search(r"/c/[A-Za-z0-9_-]+(?:\?|$)", _clean_url(url) or ""):
            return i, url
    return None, None


def _previous_text(lines, index):
    for line in reversed(lines[:index]):
        if line and not _LINK.match(line):
            return line
    return "Class"


def _index_of(lines, text, start=0):
    for i in range(start, len(lines)):
        if lines[i] == text:
            return i
    return None


def _link_at(lines, index):
    if 0 <= index < len(lines):
        match = _LINK.match(lines[index])
        if match:
            return match.group(1)
    return None


def _clean_url(url):
    """Unwrap Google's AccountChooser redirect and drop the email parameter."""
    if not url:
        return None
    parsed = urlparse(url)
    if "continue" in parse_qs(parsed.query):
        url = unquote(parse_qs(parsed.query)["continue"][0])
    return url.split("?")[0]


def _ids_from_url(url):
    """Course and post ids from a Classroom link, decoded to the API's ids."""
    match = re.search(r"/c/([A-Za-z0-9_-]+)(?:/([a-z]+)/([A-Za-z0-9_-]+))?",
                      _clean_url(url) or "")
    if not match or not match.group(3):
        return None
    course, letter, post = match.groups()
    return _decode_id(course), PATH_KINDS.get(letter, "post"), _decode_id(post)


def _decode_id(token):
    """Classroom links base64-encode numeric ids: 'ODcy…' -> '872…'."""
    try:
        decoded = base64.urlsafe_b64decode(token + "=" * (-len(token) % 4)).decode()
    except (ValueError, UnicodeDecodeError):
        return token
    return decoded if decoded.isdigit() else token


# Dates

def _resolve_date(month_name, day, year, received, prefer_future=False):
    """Build a date from 'Dec', '14' and maybe a year.

    Without a year, pick the one that puts the date closest to when the email
    arrived (a Jan 2 email about 'Dec 30' means last year).
    """
    month = MONTHS.get(month_name[:3].lower())
    if month is None:
        return None
    try:
        if year:
            return date(int(year), month, int(day))
        candidates = [date(received.year + offset, month, int(day))
                      for offset in (-1, 0, 1)]
    except ValueError:
        return None

    if prefer_future:
        upcoming = [d for d in candidates if d >= received - timedelta(days=7)]
        if upcoming:
            return min(upcoming)
    return min(candidates, key=lambda d: abs(d - received))
