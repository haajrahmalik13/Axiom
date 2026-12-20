"""PETHS Bulletin's priority algorithm, shared by rule-based and AI analysis.

Both analyzers only gather facts (dates, whether action is needed, how big
the task is). This module turns those facts into one ranking:

    ignore   junk
    expired  every date has passed
    high     a deadline within 2 days; a test or big task within 3 days;
             something to do by tomorrow
    medium   any other upcoming deadline; a test or task within a week;
             an event today or tomorrow; something to do with no date
    low      everything else
"""

from datetime import date

DEADLINE_SOON_DAYS = 2
BIG_TASK_SOON_DAYS = 3
WEEK = 7


def score(today, *, relevance=None, deadlines=(), event_date=None,
          requires_action=False, big=False):
    if relevance == "noise":
        return "ignore"
    if relevance == "personal":
        return "low"

    deadlines = [d for d in map(to_date, deadlines) if d]
    event = to_date(event_date)
    every_date = deadlines + ([event] if event else [])

    upcoming = [d for d in every_date if d >= today]
    if every_date and not upcoming:
        return "expired"
    if not upcoming:
        return "medium" if requires_action else "low"

    days_left = (min(upcoming) - today).days
    upcoming_deadlines = [d for d in deadlines if d >= today]

    if upcoming_deadlines and (min(upcoming_deadlines) - today).days <= DEADLINE_SOON_DAYS:
        return "high"
    if big and days_left <= BIG_TASK_SOON_DAYS:
        return "high"
    if requires_action and days_left <= 1:
        return "high"

    if upcoming_deadlines:
        return "medium"
    if days_left <= WEEK and (requires_action or big):
        return "medium"
    if days_left <= 1:
        return "medium"
    return "low"


def to_date(value):
    if isinstance(value, date):
        return value
    try:
        return date.fromisoformat(value) if value else None
    except (TypeError, ValueError):
        return None
