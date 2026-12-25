"""Public information about Pierre Elliott Trudeau HS, read from the school's own pages.

- Clubs: TSAC's club directory (https://www.tsac.ca/clubs). Its page loads the
  list from a public JSON endpoint, which is what we read.
- Events: the school's public Google Calendar and the YRDSB secondary calendar
  (PA days, holidays), linked from https://trudeau-hs.yrdsb.ca/calendar.

Nothing here is private: anyone can open these pages without signing in. We
keep a copy for a few hours so PETHS Bulletin asks each site at most a few times a day,
and we leave out student club leaders' names (the club's own email and
Instagram are enough to get in touch).
"""

import re
import time
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import httpx

CLUBS_URL = "https://www.tsac.ca/api/clubs/public-list"
CLUBS_PAGE = "https://www.tsac.ca/clubs"
CALENDARS = {
    "school": "https://calendar.google.com/calendar/ical/"
              "c_0c762c6a3d02bd015e180ae64f25386eaf0211e48ce27a6eb5c330b4cd2e2b42"
              "%40group.calendar.google.com/public/basic.ics",
    "board": "https://calendar.google.com/calendar/ical/"
             "3kirfs2j6u2dob2n587e5om1gs%40group.calendar.google.com/public/basic.ics",
}
CALENDAR_PAGE = "https://trudeau-hs.yrdsb.ca/calendar"
FRESH_SECONDS = 6 * 3600
MAX_DAYS = 200
TORONTO = ZoneInfo("America/Toronto")
HEADERS = {"User-Agent": "PETHS Bulletin student planner"}


class SchoolFeedDown(Exception):
    """The school's page couldn't be read and there's no earlier copy."""


_cache: dict[str, tuple[float, object]] = {}


def _cached(key: str, load):
    """Return a copy younger than FRESH_SECONDS, else reload. Fall back to an old copy if the site is down."""
    now = time.time()
    hit = _cache.get(key)
    if hit and now - hit[0] < FRESH_SECONDS:
        return hit[1], False
    try:
        value = load()
    except (httpx.HTTPError, ValueError) as error:
        if hit:
            return hit[1], True
        raise SchoolFeedDown(str(error)) from error
    _cache[key] = (now, value)
    return value, False


def _get(url: str) -> httpx.Response:
    response = httpx.get(url, headers=HEADERS, timeout=20, follow_redirects=True)
    response.raise_for_status()
    return response


# Clubs ------------------------------------------------------------------------

def _text(value, limit: int) -> str:
    return re.sub(r"\s+", " ", str(value or "")).strip()[:limit]


def clean_club(raw: dict) -> dict | None:
    name = _text(raw.get("name"), 120)
    if not name:
        return None
    handle = _text(raw.get("instagram"), 60).lstrip("@")
    handle = handle if re.fullmatch(r"[A-Za-z0-9._]{1,30}", handle) else ""
    email = _text(raw.get("email"), 120)
    code = _text(raw.get("classroomCode"), 20)
    return {
        "id": _text(raw.get("id"), 60) or name.lower(),
        "name": name,
        "description": _text(raw.get("description"), 1500),
        "meets": _text(raw.get("meetingDate"), 80) or None,
        "room": _text(raw.get("roomNumber"), 80) or None,
        "open": bool(raw.get("isOpen")),
        "advisors": [_text(a, 80) for a in raw.get("teacherAdvisors") or [] if _text(a, 80)][:4],
        "email": email if re.fullmatch(r"[^@\s]+@[^@\s]+\.[A-Za-z]{2,}", email) else None,
        "instagram": handle or None,
        "classroom_code": code if re.fullmatch(r"[A-Za-z0-9]{5,10}", code) else None,
    }


def clubs() -> dict:
    def load():
        data = _get(CLUBS_URL).json()
        found = [clean_club(c) for c in data.get("clubs", []) if isinstance(c, dict)]
        found = sorted((c for c in found if c), key=lambda c: c["name"].lower())
        return {"school_year": _text(data.get("schoolYear"), 20) or None,
                "clubs": found, "source": CLUBS_PAGE}
    data, stale = _cached("clubs", load)
    return {**data, "stale": True} if stale else data


# Calendar ---------------------------------------------------------------------

def _unfold(text: str) -> list[str]:
    return re.sub(r"\r?\n[ \t]", "", text).splitlines()


def _unescape(value: str) -> str:
    return (value.replace("\\n", " ").replace("\\N", " ").replace("\\,", ",")
            .replace("\\;", ";").replace("\\\\", "\\")).strip()


def _when(name: str, value: str) -> tuple[date, str | None]:
    """DTSTART/DTEND -> (local date, "HH:MM" or None for all-day)."""
    if "VALUE=DATE" in name and "VALUE=DATE-TIME" not in name or re.fullmatch(r"\d{8}", value):
        return datetime.strptime(value[:8], "%Y%m%d").date(), None
    moment = datetime.strptime(value[:15], "%Y%m%dT%H%M%S")
    if value.endswith("Z"):
        moment = moment.replace(tzinfo=timezone.utc).astimezone(TORONTO)
    else:
        zone = re.search(r"TZID=([^;:]+)", name)
        if zone:
            try:
                moment = moment.replace(tzinfo=ZoneInfo(zone.group(1))).astimezone(TORONTO)
            except Exception:
                pass
    return moment.date(), moment.strftime("%H:%M")


def parse_ics(text: str, source: str) -> list[dict]:
    events, current = [], None
    for line in _unfold(text):
        if line == "BEGIN:VEVENT":
            current = {}
        elif line == "END:VEVENT" and current is not None:
            if "DTSTART" in current and current.get("SUMMARY") and current.get("STATUS") != "CANCELLED":
                start, start_time = _when(*current["DTSTART"])
                end = start
                if "DTEND" in current:
                    end, end_time = _when(*current["DTEND"])
                    if end_time is None:               # all-day end dates are exclusive
                        end -= timedelta(days=1)
                    end = max(end, start)
                events.append({
                    "id": f"{source}:{current.get('UID', '')}:{start.isoformat()}",
                    "title": _unescape(current["SUMMARY"])[:200],
                    "start": start.isoformat(),
                    "end": end.isoformat(),
                    "time": start_time,
                    "location": _unescape(current.get("LOCATION", ""))[:120] or None,
                    "source": source,
                })
            current = None
        elif current is not None and ":" in line:
            name, value = line.split(":", 1)
            key = name.split(";", 1)[0]
            if key in ("DTSTART", "DTEND"):
                current[key] = (name, value.strip())
            elif key in ("SUMMARY", "LOCATION", "UID", "STATUS"):
                current[key] = value
    return events


def _calendar(source: str) -> tuple[list[dict], bool]:
    return _cached("calendar:" + source, lambda: parse_ics(_get(CALENDARS[source]).text, source))


def events(start: date, end: date) -> dict:
    """School and board events that overlap [start, end], at most MAX_DAYS long."""
    end = min(end, start + timedelta(days=MAX_DAYS))
    found, missing = [], []
    stale = False
    for source in CALENDARS:
        try:
            records, cached = _calendar(source)
            found += records
            stale |= cached
        except SchoolFeedDown:
            missing.append(source)
    if len(missing) == len(CALENDARS):
        raise SchoolFeedDown("calendars")
    first, last = start.isoformat(), end.isoformat()
    picked = [e for e in found if e["start"] <= last and e["end"] >= first]
    # The board calendar repeats holidays the school calendar already has
    # ("Family Day" next to "Family Day - School Holiday").
    def plain(title):
        return re.sub(r"\W+|no school|school holiday", "", title.lower())
    school_days = {}
    for e in picked:
        if e["source"] == "school":
            school_days.setdefault(e["start"], []).append(plain(e["title"]))
    unique = [e for e in picked if e["source"] == "school"
              or not any(t.startswith(plain(e["title"])) for t in school_days.get(e["start"], []))]
    unique.sort(key=lambda e: (e["start"], e["time"] or "", e["title"]))
    return {**({"stale": True} if stale else {}), "events": unique, "missing": missing, "source": CALENDAR_PAGE}
