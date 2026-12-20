"""Tasks and events the student adds themselves.

They are stored like any other item (source "me"), so the timeline, week,
calendar, search and done/undo all work on them unchanged. Three things leave
them alone: re-running analysis (the student typed the dates, nothing to
extract), Updates matching (your own note can't disagree with a teacher),
and the Inbox (which is what PETHS Bulletin read).
"""

import secrets
from datetime import date, time
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

SOURCE = "me"


class TaskIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    note: str | None = Field(default=None, max_length=2000)
    date: date
    kind: Literal["task", "event"] = "task"   # task: due that day; event: happens that day
    start: time | None = None                 # events only
    end: time | None = None

    @field_validator("title")
    @classmethod
    def _title(cls, value):
        value = value.strip()
        if not value:
            raise ValueError("Give it a name.")
        return value

    @model_validator(mode="after")
    def _times(self):
        if self.kind == "task" and (self.start or self.end):
            raise ValueError("Times are for events. A task is due on its day.")
        if self.end and not self.start:
            raise ValueError("An end time needs a start time.")
        if self.start and self.end and self.end <= self.start:
            raise ValueError("The end time must be after the start time.")
        return self


def new_id() -> str:
    return f"{SOURCE}-{secrets.token_hex(8)}"


def analysis(task: TaskIn, item_id: str, posted: str, keep: dict | None = None) -> dict:
    """The stored item. keep: the previous version, whose status and history survive edits."""
    hhmm = lambda t: t.strftime("%H:%M") if t else None  # noqa: E731
    is_event = task.kind == "event"
    result = {
        "id": item_id,
        "title": task.title,
        "content": task.note or "",
        "source": SOURCE,
        "date_posted": posted,
        "category": "task" if not is_event else "event",
        "relevance": "personal",
        "priority": "medium",
        "deadline": None if is_event else task.date.isoformat(),
        "event_date": task.date.isoformat() if is_event else None,
        "event_time": hhmm(task.start) if is_event else None,
        "end_time": hhmm(task.end) if is_event else None,
        "analyzed_by": SOURCE,
        "status": "open",
    }
    if keep:
        result["status"] = keep.get("status", "open")
    return result
