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


def best_streak(days: set[str]) -> int:
    """The longest run of consecutive days with a session, ever."""
    best = 0
    for text in days:
        day = date.fromisoformat(text)
        if (day - timedelta(days=1)).isoformat() in days:
            continue  # not the start of a run
        length = 0
        while (day + timedelta(days=length)).isoformat() in days:
            length += 1
        best = max(best, length)
    return best


def week(db, user_id: str, start: date, today: date) -> dict:
    """Minutes and sessions for each of the 7 days from start."""
    rows = _rows(db, user_id)
    days = [(start + timedelta(days=i)).isoformat() for i in range(7)]
    all_days = {d for d, _ in rows}
    return {
        "days": [{"day": d, "minutes": sum(m for day, m in rows if day == d),
                  "sessions": sum(1 for day, _ in rows if day == d)} for d in days],
        "total_minutes": sum(m for d, m in rows if days[0] <= d <= days[-1]),
        "streak": streak(all_days, today),
        "best_streak": best_streak(all_days),
    }


def sessions(db, user_id: str, since: date, limit: int | None = None) -> list[dict]:
    """Finished sessions from a day on, newest first: when, how long, on what."""
    rows = (db.query(FocusSession)
            .filter(FocusSession.user_id == user_id, FocusSession.day >= since.isoformat())
            .order_by(FocusSession.day.desc(), FocusSession.finished_at.desc())
            .limit(limit).all())
    return [{"day": r.day, "minutes": r.minutes, "item_id": r.item_id, "finished_at": r.finished_at} for r in rows]


def _rows(db, user_id):
    return db.query(FocusSession.day, FocusSession.minutes).filter(FocusSession.user_id == user_id).all()


def summary(db, user_id: str, today: date) -> dict:
    rows = _rows(db, user_id)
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
