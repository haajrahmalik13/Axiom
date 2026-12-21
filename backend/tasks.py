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
        if is_event and keep.get("study_for"):
            result["study_for"] = keep["study_for"]
    return result


class StudyBlock(TaskIn):
    kind: Literal["event"]
    start: time
    end: time
    study_for: str = Field(min_length=1, max_length=500)
    deadline: date
    due_time: str | None = None

    @model_validator(mode="after")
    def _duration(self):
        for t in (self.start, self.end):
            if t.tzinfo or t.second or t.microsecond:
                raise ValueError("Use local clock times in minutes.")
        if (self.end.hour - self.start.hour) * 60 + self.end.minute - self.start.minute != 25:
            raise ValueError("Study sessions last 25 minutes.")
        return self


class StudyPlan(BaseModel):
    blocks: list[StudyBlock] = Field(min_length=1, max_length=28)

    @model_validator(mode="after")
    def _check_breaks(self):
        ordered = sorted(self.blocks, key=lambda b: (b.date, b.start))
        for a, b in zip(ordered, ordered[1:]):
            if a.date == b.date and (b.start.hour - a.end.hour) * 60 + b.start.minute - a.end.minute < 5:
                raise ValueError("Allow five minutes between sessions.")
        return self


def plan_changes(plan: StudyPlan, records: dict[str, dict], posted: str) -> list[dict]:
    """Validate the complete preview before staging any rows. Reuse exact retries."""
    personal = [i for i in records.values() if i.get("source") == SOURCE and i.get("event_time")
                and i.get("status") != "dismissed"]
    results = []
    for block in plan.blocks:
        parent = records.get(block.study_for) or {}
        due = parent.get("deadline") or parent.get("due_date")
        if (due != block.deadline.isoformat() or parent.get("due_time") != block.due_time
                or parent.get("status", "open") != "open" or parent.get("merged_into")
                or parent.get("submission_state") in {"TURNED_IN", "RETURNED"}):
            raise ValueError("Your deadlines changed. Refresh Today and check your plan.")
        if block.date > block.deadline or (block.date == block.deadline and not block.due_time):
            raise ValueError("Choose a time before the deadline.")
        proposed = analysis(block, new_id(), posted)
        proposed["study_for"] = block.study_for
        for existing in personal:
            if existing.get("event_date") != proposed["event_date"]:
                continue
            start = time.fromisoformat(existing["event_time"])
            end = time.fromisoformat(existing["end_time"]) if existing.get("end_time") else None
            if (existing.get("study_for") == block.study_for and start == block.start and end == block.end):
                proposed = existing
                continue
            finish = end.hour * 60 + end.minute if end else start.hour * 60 + start.minute + 60
            if (start.hour * 60 + start.minute < block.end.hour * 60 + block.end.minute + 5
                    and block.start.hour * 60 + block.start.minute < finish + 5):
                raise ValueError("Your schedule changed. Refresh Today to find new times.")
        results.append(proposed)
    return results
