"""Rule-based processing for school announcements."""

import re
from datetime import date, timedelta

from backend import priority, slides


announcement = {
    "id": "ANN-001",
    "title": "HOSA Entrance Examination",
    "content": "The entrance exam is on November 20 at 3:30 PM.",
    "source": "gmail",
    "date_posted": "2026-11-10",
    "category": None,
    "club": None,
    "event_date": None,
    "event_time": None,
    "registration_deadline": None,
    "location": None,
    "important": False,
    "priority": None,
    "requires_action": False,
    "actions": [],
    "analyzed": False,
}


def validate_announcement(data):
    """Return True when all required fields are non-empty strings."""
    required_fields = ["id", "title", "content", "source"]

    if not isinstance(data, dict):
        return False

    for field in required_fields:
        if field not in data or not isinstance(data[field], str):
            return False
        if not data[field].strip():
            return False

    return True


# Whole words only, so "exam" doesn't match "example" and "club" doesn't
# match "clubhouse" by accident. Checked in this order; the first match wins.
_CATEGORY_WORDS = [
    ("club", r"\b(hosa|deca|robotics|crochet|clubs?)\b"),
    ("academic", r"\b(assignments?|homework|quiz(zes)?|exams?|tests?|midterms?|essays?|lab reports?)\b"),
    # For every kind of student: arts, sports, leadership, jobs, university
    # and community, not only STEM.
    ("opportunity", r"\b(hackathons?|scholarships?|bursar(y|ies)|grants?|volunteer(s|ing)?|internships?|fellowships?"
                    r"|research program|summer program|summer camps?|competitions?|contests?|olympiad"
                    r"|executive positions?|exec(utive)? applications?|student council|leadership (program|camp|conference)"
                    r"|ambassadors?|auditions?|try-?outs?|talent show|art (show|contest|exhibit(ion)?)"
                    r"|writing contest|poetry contest|science fair|model un|debate tournament"
                    r"|part-?time (job|position)s?|summer jobs?|now hiring|co-?op placements?"
                    r"|open house|info(rmation)? sessions?|career fair|campus tours?)\b"),
]


def classify_announcement(data):
    text = (data["title"] + " " + data["content"]).lower()
    for category, pattern in _CATEGORY_WORDS:
        if re.search(pattern, text):
            return category
    return "general"


MONTHS = {
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "jun": 6,
    "jul": 7, "aug": 8, "sep": 9, "oct": 10, "nov": 11, "dec": 12,
}
WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]

_MONTH_DATE = re.compile(
    r"\b(January|February|March|April|May|June|July|August|September|"
    r"October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)"
    r"\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b(?:,?\s+(\d{4}))?",
    re.IGNORECASE,
)
# Day first, as in "Monday, 28 Dec" or "28th of December 2026".
_DAY_MONTH = re.compile(
    r"\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?"
    r"(January|February|March|April|May|June|July|August|September|"
    r"October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\b\.?(?:,?\s+(\d{4}))?",
    re.IGNORECASE,
)
# Where quoted reply history starts in an email: "On Mon, ... wrote:",
# Outlook's "From: ... Sent: ...", or "-----Original Message-----".
_QUOTED_HISTORY = re.compile(
    r"^\s*(?:On\b.{0,200}\bwrote:|-{2,}\s*Original Message\s*-{2,}|From:\s.+\n\s*(?:Sent|Date):\s)",
    re.IGNORECASE | re.MULTILINE,
)
_RELATIVE_DATE = re.compile(
    r"\b(today|tonight|tomorrow)\b"
    r"|\b(this|next|on|by|due|until|before)\s+"
    r"(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b",
    re.IGNORECASE,
)
# Words before a date that make it a deadline rather than an event.
_DEADLINE_CONTEXT = re.compile(
    r"\b(due|deadline|registration|register|closes?|submit|submissions?|"
    r"apply|applications?|no later than|until|before)\b"
    r"|(?<!come )(?<!stop )(?<!drop )\bby\s*$",
    re.IGNORECASE,
)


def extract_dates(data):
    """Find the event date and deadline, explicit or relative.

    Explicit: "November 20", "Dec 18, 2026", "December 16th".
    Relative to the posted date: "today", "tomorrow", "this Wednesday",
    "next Friday", "by Monday". The first date of each kind wins.
    """
    text = own_text(data)
    posted = _posted_date(data)

    for position, found in sorted(_date_mentions(text, posted), key=lambda m: m[0]):
        context = re.split(r"[.!?;\n]", text[:position])[-1]
        # "by Monday, 28 Dec": the "by" belongs to the date after the weekday.
        context = re.sub(r"\b(?:mon|tues|wednes|thurs|fri|satur|sun)day,?\s*$", "", context, flags=re.IGNORECASE)
        if _DEADLINE_CONTEXT.search(context) or _is_deadline_word(text, position):
            if data.get("registration_deadline") is None:
                data["registration_deadline"] = found.isoformat()
        elif data.get("event_date") is None:
            data["event_date"] = found.isoformat()

    return data


def own_text(data):
    """The message's own words: an email without the quoted thread under it.

    A reply quotes earlier mail ("Sent: Sunday, December 13, 2026"), and
    those dates belong to the old message, not this one.
    """
    text = data.get("content") or ""
    if data.get("source") != "gmail":
        return text
    text = "\n".join(line for line in text.splitlines() if not line.lstrip().startswith(">"))
    cut = _QUOTED_HISTORY.search(text)
    return text[:cut.start()] if cut else text


def _explicit_dates(text):
    """(match, month name, day, year) for "December 28" and "28 Dec" alike."""
    for match in _MONTH_DATE.finditer(text):
        month_name, day, year = match.groups()
        yield match, month_name, day, year
    for match in _DAY_MONTH.finditer(text):
        day, month_name, year = match.groups()
        yield match, month_name, day, year


def _date_mentions(text, posted):
    """(position, date) for every date the text mentions."""
    mentions = []

    for match, month_name, day, year in _explicit_dates(text):
        month = MONTHS[month_name[:3].lower()]
        try:
            if year:
                found = date(int(year), month, int(day))
            elif posted:
                found = date(posted.year, month, int(day))
                # "January 8" posted in December means next year.
                if (posted - found).days > 180:
                    found = found.replace(year=posted.year + 1)
            else:
                continue
        except ValueError:
            continue
        mentions.append((match.start(), found))

    if posted:
        explicit_starts = {match.start() for match, *_ in _explicit_dates(text)}
        for match in _RELATIVE_DATE.finditer(text):
            # "Thursday, December 31": the full date is the real one.
            if match.group(3) and any(
                match.end() <= start <= match.end() + 3 for start in explicit_starts
            ):
                continue
            found = _resolve_relative(match, posted)
            if found:
                mentions.append((match.start(), found))

    return mentions


def _resolve_relative(match, posted):
    word, qualifier, weekday = match.groups()
    if word:
        word = word.lower()
        return posted + timedelta(days=1) if word == "tomorrow" else posted

    target = WEEKDAYS.index(weekday.lower())
    if qualifier.lower() == "next":
        # The named day in the following week.
        next_monday = posted + timedelta(days=7 - posted.weekday())
        return next_monday + timedelta(days=target)
    # "this Friday", "on Friday", "by Friday": the next one, today included.
    return posted + timedelta(days=(target - posted.weekday()) % 7)


def _is_deadline_word(text, position):
    """'by Friday', 'due Friday', 'until Friday', 'before Friday'."""
    return bool(re.match(r"(by|due|until|before)\s", text[position:], re.IGNORECASE))


def _posted_date(data):
    try:
        return date.fromisoformat(data["date_posted"])
    except (KeyError, TypeError, ValueError):
        return None


def extract_location(data):
    match = re.search(r"\bRoom\s+\d+[A-Za-z]?\b", own_text(data), re.IGNORECASE)
    if match:
        data["location"] = match.group()
    return data


_TIME_RANGE = re.compile(
    r"\b(\d{1,2})(?::([0-5]\d))?\s*(am|pm)?\s*(?:-|–|to)\s*"
    r"(\d{1,2})(?::([0-5]\d))?\s*(am|pm)\b",
    re.IGNORECASE,
)


def extract_event_time(data):
    """The start time, as written ("3:30 PM", "15:30").

    For a range like "from 3 to 4pm", the start takes the end's AM/PM
    ("3 PM") and the end goes in end_time.
    """
    content = own_text(data)

    span = _TIME_RANGE.search(content)
    if span and _valid_range(span):
        start_h, start_m, start_ampm, end_h, end_m, end_ampm = span.groups()
        start_ampm = (start_ampm or end_ampm).upper()
        data["event_time"] = f"{start_h}{':' + start_m if start_m else ''} {start_ampm}"
        data["end_time"] = f"{end_h}{':' + end_m if end_m else ''} {end_ampm.upper()}"
        return data

    pattern = (
        r"\b(?:"
        r"(?:0?[1-9]|1[0-2]):[0-5][0-9]\s*(?:AM|PM)"
        r"|"
        r"(?:0?[1-9]|1[0-2])\s*(?:AM|PM)"
        r"|"
        r"(?:[01][0-9]|2[0-3]):[0-5][0-9]"
        r")\b"
    )

    match = re.search(pattern, content, re.IGNORECASE)
    if match:
        data["event_time"] = match.group()
    return data


def _valid_range(match):
    start_h, end_h = int(match.group(1)), int(match.group(4))
    return 1 <= start_h <= 12 and 1 <= end_h <= 12


def identify_club(data):
    if data.get("source") == "announcements":
        data["club"] = slides.organization(data["title"], data["content"])
        return data

    text = (data["title"] + " " + data["content"]).lower()
    known_clubs = ["HOSA", "DECA", "Robotics", "Math Club", "CS Club"]

    for club in known_clubs:
        if club.lower() in text:
            data["club"] = club
            break

    return data


def detect_actions(data):
    text = data["content"].lower()
    actions = []

    if "register" in text or "registration" in text:
        actions.append("Review registration requirements")
    if "meeting" in text:
        actions.append("Review meeting details")
    if "examination" in text or "exam" in text:
        actions.append("Prepare for examination")

    data["actions"] = actions
    data["requires_action"] = bool(actions)
    return data


_BIG_TASK = re.compile(
    r"\b(test|exam|examination|quiz|midterm|final|assignment|project|essay|"
    r"lab report|presentation)\b",
    re.IGNORECASE,
)


def calculate_priority(data):
    """Rank the item with PETHS Bulletin's shared priority algorithm.

    Deadlines include a registration deadline and a Classroom due date.
    Tests, assignments and projects count as big tasks.
    """
    data["deadline"] = data.get("registration_deadline") or data.get("due_date")
    text = f"{data.get('title', '')} {data.get('content', '')}"
    big = bool(_BIG_TASK.search(text)) or data.get("work_type") == "ASSIGNMENT"

    data["priority"] = priority.score(
        date.today(),
        relevance=data.get("relevance"),
        deadlines=[data.get("registration_deadline"), data.get("due_date")],
        event_date=data.get("event_date"),
        requires_action=bool(data.get("requires_action")),
        big=big,
    )
    data["important"] = data["priority"] == "high"
    return data


def process_announcement(data):
    if not validate_announcement(data):
        raise ValueError("Invalid announcement data")

    data = data.copy()
    data["category"] = classify_announcement(data)
    data = extract_dates(data)
    data = extract_location(data)
    data = extract_event_time(data)
    data = identify_club(data)
    data = detect_actions(data)
    data = calculate_priority(data)
    data["analyzed"] = True
    return data


if __name__ == "__main__":
    result = process_announcement(announcement)
    print("\nPETHS BULLETIN ANNOUNCEMENT ANALYSIS")
    print("-" * 35)
    for key, value in result.items():
        print(f"{key}: {value}")
