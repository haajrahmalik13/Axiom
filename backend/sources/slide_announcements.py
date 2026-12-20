"""School announcement slide decks sent as PDF attachments.

Schools often email the day's announcements as a Google Slides deck
exported to PDF. Each slide is one announcement, so each slide becomes one
PETHS Bulletin item. Ids come from the slide text, so a slide repeated every day
(e.g. a standing "suggestion box" slide) is stored only once.
"""

import hashlib
import io
import re
import unicodedata
from collections import Counter
from datetime import date

from pypdf import PdfReader

from backend.sources.classroom import shorten

MIN_SLIDE_CHARS = 40          # shorter slides are titles, dividers, hours
MIN_COVER_CHARS = 100         # a short first slide is the deck's cover
MAX_PDF_BYTES = 15 * 1024 * 1024

_WEEKDAY_DATE = re.compile(
    r"^(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day,?\s+"
    r"([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?$",
    re.IGNORECASE,
)
MONTHS = {m: i for i, m in enumerate(
    ["jan", "feb", "mar", "apr", "may", "jun",
     "jul", "aug", "sep", "oct", "nov", "dec"], start=1)}


def is_slide_announcement(subject, attachments):
    """An email whose subject mentions announcements and carries a PDF."""
    return "announcement" in (subject or "").lower() and any(
        a["mime_type"] == "application/pdf" or a["filename"].lower().endswith(".pdf")
        for a in attachments
    )


def slides_from_pdf(data):
    """Return the cleaned text of each page."""
    if len(data) > MAX_PDF_BYTES:
        raise ValueError("PDF too large")
    reader = PdfReader(io.BytesIO(data))
    return [_clean(page.extract_text() or "") for page in reader.pages]


def items_from_slides(slides, school, received, url=None):
    """Turn slide texts into announcement items."""
    deck_date = _deck_date(slides, received) or received
    template_labels = _template_labels(slides)

    items = []
    for number, text in enumerate(slides, start=1):
        if len(text) < MIN_SLIDE_CHARS:
            continue
        if number == 1 and len(text) < MIN_COVER_CHARS:
            continue

        lines = [l for l in text.splitlines() if l.strip()]
        while len(lines) > 1 and lines[0] in template_labels:
            lines.pop(0)
        content = "\n".join(lines)

        items.append({
            "id": "slide-" + hashlib.sha1(_fingerprint(content).encode()).hexdigest()[:16],
            "title": shorten(next((l for l in lines if re.search(r"[^\W\d_]", l)), lines[0])),
            "content": content,
            "source": "announcements",
            "date_posted": deck_date.isoformat(),
            "school": school,
            "slide_number": number,
            "url": url,
        })
    return items


def _clean(text):
    """Fix PDF quirks: ligatures (ﬁ -> fi), stray spaces, blank lines."""
    text = unicodedata.normalize("NFKC", text)
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in text.splitlines()]
    return "\n".join(line for line in lines if line)


def _fingerprint(text):
    """Text normalized so trivial differences don't create a new id."""
    return re.sub(r"\W+", " ", text.lower()).strip()


def _template_labels(slides):
    """Short first lines repeated on several slides: leftover layout text."""
    firsts = Counter(
        s.splitlines()[0] for s in slides if s and len(s.splitlines()[0]) <= 40
    )
    return {line for line, count in firsts.items() if count > 1}


def _deck_date(slides, received):
    """The date slide, e.g. 'Wednesday Dec 16'."""
    for text in slides:
        for line in text.splitlines():
            match = _WEEKDAY_DATE.match(line.strip())
            if not match:
                continue
            month = MONTHS.get(match.group(1)[:3].lower())
            if not month:
                continue
            year = int(match.group(3)) if match.group(3) else received.year
            try:
                found = date(year, month, int(match.group(2)))
            except ValueError:
                continue
            # 'Thursday Jan 2' read on Dec 31 belongs to next year, and back.
            if not match.group(3) and abs((found - received).days) > 180:
                try:
                    found = found.replace(year=year + (1 if found < received else -1))
                except ValueError:  # Feb 29
                    pass
            return found
    return None
