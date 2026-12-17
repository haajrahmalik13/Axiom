from datetime import date, timedelta

import pytest

from backend import priority
from backend.announcements import calculate_priority, extract_dates, extract_event_time

POSTED = "2026-12-16"  # a Wednesday


def _dates(content, posted=POSTED):
    result = extract_dates({"content": content, "date_posted": posted,
                            "event_date": None, "registration_deadline": None})
    return result["event_date"], result["registration_deadline"]


# Relative dates

@pytest.mark.parametrize("content, event", [
    ("The club meets today after school.", "2026-12-16"),
    ("Movie night tonight in the gym.", "2026-12-16"),
    ("Come by TOMORROW from 3 to 4pm in the gym!", "2026-12-17"),
    ("Join us THIS WEDNESDAY in room 216.", "2026-12-16"),
    ("Practice this Friday.", "2026-12-18"),
    ("Meeting on Monday.", "2026-12-21"),
    ("Tryouts next Monday.", "2026-12-21"),
    ("Tryouts next Thursday.", "2026-12-24"),
])
def test_relative_event_dates(content, event):
    assert _dates(content) == (event, None)


@pytest.mark.parametrize("content, deadline", [
    ("Submit your form by Friday.", "2026-12-18"),
    ("Permission slips due Monday.", "2026-12-21"),
    ("Form will be open until 2:30 today.", "2026-12-16"),
    ("Applications close tomorrow.", "2026-12-17"),
    ("Hand it in before Thursday.", "2026-12-17"),
])
def test_relative_deadlines(content, deadline):
    assert _dates(content) == (None, deadline)


def test_spirit_day_names_are_not_dates():
    # "Jersey Thursday" is a theme, not a date; "TODAY" is the real date.
    assert _dates("TODAY is WINTER GEAR WEDNESDAY! TOMORROW is JERSEY THURSDAY") == ("2026-12-16", None)


def test_come_by_is_not_a_deadline():
    assert _dates("Come by tomorrow to see who wins.") == ("2026-12-17", None)


def test_first_date_of_each_kind_wins():
    assert _dates("Tournament tomorrow. Register by Friday. Finals next Monday.") == (
        "2026-12-17", "2026-12-18")


# Explicit dates

@pytest.mark.parametrize("content, event", [
    ("Lab report due Dec 18.", None),
    ("Assembly on Dec 18.", "2026-12-18"),
    ("Assembly on Sept 9, 2027.", "2027-09-09"),
    ("Last lesson December 16th in the student success room.", "2026-12-16"),
    ("Back to school January 8.", "2027-01-08"),      # posted in December
])
def test_explicit_dates(content, event):
    assert _dates(content)[0] == event


def test_short_month_deadline():
    assert _dates("Lab report due Dec 18.") == (None, "2026-12-18")


def test_no_posted_date_skips_relative_and_yearless_dates():
    assert _dates("Meeting tomorrow, then December 20.", posted=None) == (None, None)


# Time ranges

@pytest.mark.parametrize("content, start, end", [
    ("Come by tomorrow from 3 to 4pm in the gym", "3 PM", "4 PM"),
    ("Open house 6:30-8:00 PM", "6:30 PM", "8:00 PM"),
    ("Workshop 10am to 12pm", "10 AM", "12 PM"),
])
def test_time_ranges(content, start, end):
    result = extract_event_time({"content": content, "event_time": None})
    assert (result["event_time"], result.get("end_time")) == (start, end)


def test_number_ranges_are_not_times():
    result = extract_event_time({"content": "Do problems 1-20 for homework.", "event_time": None})
    assert result["event_time"] is None


# Priority with due dates and big tasks

def _priority(**data):
    base = {"title": "", "content": "", "registration_deadline": None, "due_date": None,
            "event_date": None, "requires_action": False}
    return calculate_priority({**base, **data})["priority"]


def _in(days):
    return (date.today() + timedelta(days=days)).isoformat()


def test_classroom_due_date_counts_as_deadline():
    assert _priority(due_date=_in(1)) == "high"
    assert _priority(due_date=_in(5)) == "medium"
    assert _priority(due_date=_in(-1)) == "expired"


def test_test_in_three_days_is_high():
    assert _priority(title="Chemistry unit test", event_date=_in(3)) == "high"


def test_event_tomorrow_is_medium_and_next_month_is_low():
    assert _priority(title="Clash of Clubs", event_date=_in(1)) == "medium"
    assert _priority(title="Winter concert", event_date=_in(30)) == "low"


def test_deadline_field_is_filled():
    result = calculate_priority({"due_date": _in(2), "registration_deadline": None})
    assert result["deadline"] == _in(2)


def test_noise_relevance_is_ignored():
    assert priority.score(date.today(), relevance="noise", deadlines=[_in(0)]) == "ignore"


def test_weekday_next_to_a_full_date_uses_the_full_date():
    assert _dates("The Census closes on Thursday, December 31.") == (None, "2026-12-31")
    assert _dates("Join us this Wednesday December 16 in room 216.") == ("2026-12-16", None)
