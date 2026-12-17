"""Pull items from connected sources, analyze them, and store new ones."""

from backend.announcements import process_announcement
from backend.models import AnnouncementRecord
from backend.sources import classroom, gmail

# Fields the analyzer expects to exist before it runs.
ANALYSIS_DEFAULTS = {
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

SOURCES = {
    "classroom": classroom.fetch,
    "gmail": gmail.fetch,
}


def sync_all(db, creds, sources=None):
    """Fetch every source and store items not seen before.

    Returns a summary per source: {"added": n, "skipped": n} or {"error": msg}.
    """
    sources = sources or SOURCES
    summary = {}

    for name, fetch in sources.items():
        try:
            items = fetch(creds)
        except Exception as exc:  # one broken source must not stop the rest
            summary[name] = {"error": str(exc)}
            continue

        added = skipped = 0
        for item in items:
            if store_item(db, item):
                added += 1
            else:
                skipped += 1
        db.commit()
        summary[name] = {"added": added, "skipped": skipped}

    return summary


def store_item(db, item):
    """Analyze and add one item. Returns False if it is already stored."""
    if db.get(AnnouncementRecord, item["id"]) is not None:
        return False

    result = process_announcement({**ANALYSIS_DEFAULTS, **item})

    db.add(AnnouncementRecord(
        id=result["id"],
        title=result["title"],
        content=result["content"],
        source=result["source"],
        date_posted=result["date_posted"],
        priority=result.get("priority"),
        analysis=result,
    ))
    return True
