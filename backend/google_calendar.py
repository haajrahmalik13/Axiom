"""Google Calendar, read-only and live.

Events are fetched when the student looks at their calendar and are never
stored: their calendar is theirs, and a live read is never out of date.
"""

from datetime import date, datetime, timedelta

from googleapiclient.discovery import build
from googleapiclient.errors import HttpError

from backend import google_auth

MAX_DAYS = 62          # one month view, with the weeks around it
MAX_EVENTS = 250       # per calendar


class CalendarUnavailable(Exception):
    """Why the calendar can't be read: needs_permission or api_disabled."""

    def __init__(self, reason: str):
        super().__init__(reason)
        self.reason = reason


def _reason(error: HttpError) -> str:
    text = str(getattr(error, "content", b"") or error)
    if "accessNotConfigured" in text or "SERVICE_DISABLED" in text or "has not been used" in text:
        return "api_disabled"
    return "needs_permission"


def calendars(service) -> list[dict]:
    """The calendars the student shows in Google Calendar."""
    found, page = [], None
    while True:
        response = service.calendarList().list(pageToken=page, showHidden=False).execute()
        found += response.get("items", [])
        page = response.get("nextPageToken")
        if not page:
            return found


def is_classroom_calendar(calendar: dict, course_names: set[str]) -> bool:
    """Classroom makes a calendar per class; its due dates are already in PETHS Bulletin."""
    name = (calendar.get("summaryOverride") or calendar.get("summary") or "").strip().lower()
    return bool(name) and name in course_names


def normalize(event: dict, calendar: dict) -> dict | None:
    """One event in PETHS Bulletin's shape, or None for cancelled and declined ones."""
    if event.get("status") == "cancelled":
        return None
    for person in event.get("attendees") or []:
        if person.get("self") and person.get("responseStatus") == "declined":
            return None
    start, end = event.get("start") or {}, event.get("end") or {}
    all_day = "date" in start
    if not (start.get("date") or start.get("dateTime")):
        return None
    return {
        "id": f"{calendar['id']}:{event['id']}",
        "calendar": calendar.get("summaryOverride") or calendar.get("summary") or "Calendar",
        "calendar_id": calendar["id"],
        "color": calendar.get("backgroundColor"),
        "title": (event.get("summary") or "(No title)").strip(),
        "location": event.get("location"),
        "all_day": all_day,
        # All-day: dates, with Google's exclusive end. Timed: ISO with offset.
        "start": start.get("date") or start.get("dateTime"),
        "end": end.get("date") or end.get("dateTime"),
        "link": event.get("htmlLink"),
    }


def events(creds, time_min: datetime, time_max: datetime, course_names=()) -> dict:
    """{"calendars": [...], "events": [...]} between two moments.

    Raises CalendarUnavailable when the student hasn't granted access or the
    Calendar API isn't switched on in the Google Cloud project.
    """
    if not google_auth.has_scopes(creds, google_auth.CALENDAR_SCOPES):
        raise CalendarUnavailable("needs_permission")
    if time_max <= time_min or time_max - time_min > timedelta(days=MAX_DAYS):
        raise ValueError(f"Ask for at most {MAX_DAYS} days at a time.")

    service = build("calendar", "v3", credentials=creds, cache_discovery=False)
    names = {n.strip().lower() for n in course_names if n}
    try:
        shown = [c for c in calendars(service) if not is_classroom_calendar(c, names)]
        out = []
        for calendar in shown:
            try:
                response = service.events().list(
                    calendarId=calendar["id"], timeMin=time_min.isoformat(), timeMax=time_max.isoformat(),
                    singleEvents=True, orderBy="startTime", maxResults=MAX_EVENTS,
                ).execute()
            except HttpError as error:
                if error.resp.status in (403, 404):  # a calendar we can see but not read
                    continue
                raise
            out += [e for e in (normalize(ev, calendar) for ev in response.get("items", [])) if e]
    except HttpError as error:
        if error.resp.status in (401, 403):
            raise CalendarUnavailable(_reason(error)) from error
        raise
    out.sort(key=lambda e: e["start"])
    return {
        "calendars": [{"id": c["id"], "name": c.get("summaryOverride") or c.get("summary"),
                       "color": c.get("backgroundColor")} for c in shown],
        "events": out,
    }


def day_window(start: date, end: date, offset_minutes: int) -> tuple[datetime, datetime]:
    """Local days [start, end] -> UTC-aware datetimes, from the browser's offset."""
    from datetime import timezone
    tz = timezone(timedelta(minutes=offset_minutes))
    return (datetime.combine(start, datetime.min.time(), tz),
            datetime.combine(end + timedelta(days=1), datetime.min.time(), tz))
