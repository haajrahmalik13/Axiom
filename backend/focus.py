"""Focus sessions: study time and the day streak.

The browser runs the timer and reports each finished session with the
student's own local date. A streak is the run of consecutive days with at
least one finished session, ending today, or yesterday (today isn't over,
so an unbroken streak shouldn't read as 0 in the morning).
"""

import secrets
from datetime import date, timedelta

from pydantic import BaseModel, Field

from backend.models import FocusSession

MAX_MINUTES = 180  # one sitting; anything longer is a timer left running


class FocusIn(BaseModel):
    day: date
    minutes: int = Field(ge=1, le=MAX_MINUTES)
    item_id: str | None = Field(default=None, max_length=200)


def record(db, user_id: str, data: FocusIn, now_iso: str) -> FocusSession:
    session = FocusSession(user_id=user_id, id=secrets.token_hex(8), day=data.day.isoformat(),
                           minutes=data.minutes, item_id=data.item_id, finished_at=now_iso)
    db.add(session)
    db.commit()
    return session


def streak(days: set[str], today: date) -> int:
    """Consecutive days with a session, ending today or yesterday."""
    day = today if today.isoformat() in days else today - timedelta(days=1)
    count = 0
    while day.isoformat() in days:
        count += 1
        day -= timedelta(days=1)
    return count


def summary(db, user_id: str, today: date) -> dict:
    rows = db.query(FocusSession.day, FocusSession.minutes).filter(FocusSession.user_id == user_id).all()
    week_start = today - timedelta(days=6)
    per_day: dict[str, int] = {}
    for day, minutes in rows:
        per_day[day] = per_day.get(day, 0) + minutes
    last7 = [(today - timedelta(days=i)).isoformat() for i in range(6, -1, -1)]
    return {
        "today_minutes": per_day.get(today.isoformat(), 0),
        "today_sessions": sum(1 for day, _ in rows if day == today.isoformat()),
        "week_minutes": sum(m for d, m in per_day.items() if week_start.isoformat() <= d <= today.isoformat()),
        "streak": streak(set(per_day), today),
        "days": [{"day": d, "minutes": per_day.get(d, 0)} for d in last7],
    }
