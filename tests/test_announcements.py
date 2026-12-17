import pytest
from datetime import date, timedelta
from backend.announcements import (
    validate_announcement,
    classify_announcement,
    extract_event_time,
    extract_dates,
    extract_location,
    identify_club,
    detect_actions,
    calculate_priority,
    process_announcement
)
def test_valid_announcement():
    data = {
        "id": "001",
        "title": "Math Test",
        "content": "The math test is Friday.",
        "source": "gmail"
    }
    assert validate_announcement(data) is True
def test_missing_title():
    data = {
        "id": "002",
        "content": "The robotics meeting is tomorrow.",
        "source": "classroom"
    }
    assert validate_announcement(data) is False
def test_empty_content():
    data = {
        "id": "003",
        "title": "HOSA Meeting",
        "content": "",
        "source": "gmail"
    }
    assert validate_announcement(data) is False
def test_wrong_data_type():
    data = {
        "id": 4,
        "title": "DECA Meeting",
        "content": "Meeting after school.",
        "source": "classroom"
    }
    assert validate_announcement(data) is False
def test_not_a_dictionary():
    data = ["Math Test", "Friday", "gmail"]
    assert validate_announcement(data) is False
def test_whitespace_content():
    data = {
        "id": "006",
        "title": "School Announcement",
        "content": "     ",
        "source": "gmail"
    }
    assert validate_announcement(data) is False
def test_none_content():
    data = {
        "id": "007",
        "title": "Robotics Meeting",
        "content": None,
        "source": "classroom"
    }
    assert validate_announcement(data) is False
@pytest.mark.parametrize("title, content, expected", [
    ("HOSA Meeting", "Meeting after school.", "club"),
    ("DECA Exam", "Prepare for the exam.", "club"),
    ("Math Test", "Complete your homework.", "academic"),
    ("Robotics Meeting", "Bring your robot.", "club"),
    ("Hackathon", "Applications are open.", "opportunity"),
    ("Volunteer Opportunity", "Sign up today.", "opportunity"),
    ("School Update", "The cafeteria is closed.", "general"),
    ("Physics Quiz", "Study chapter four.", "academic"),
    ("Crochet Meeting", "Bring your materials.", "club"),
    ("Scholarship", "Applications are now open.", "opportunity")
])
def test_classification(title, content, expected):
    data = {
        "title": title,
        "content": content
    }
    result = classify_announcement(data)
    assert result == expected
@pytest.mark.parametrize("content, event_date, deadline", [
    (
        "The meeting is November 20, 2026.",
        "2026-11-20",
        None
    ),
    (
        "Registration closes November 16, 2026.",
        None,
        "2026-11-16"
    ),
    (
        "The exam is November 20, 2026. "
        "Register by November 16, 2026.",
        "2026-11-20",
        "2026-11-16"
    ),
    (
        "The meeting is November 20.",
        "2026-11-20",
        None
    ),
    (
        "The meeting is February 30, 2026.",
        None,
        None
    ),
    (
        "The date will be announced later.",
        None,
        None
    ),
    (
        "The meeting is JANUARY 15, 2027.",
        "2027-01-15",
        None
    )
])
def test_date_extraction(content, event_date, deadline):
    data = {
        "content": content,
        "date_posted": "2026-11-10",
        "event_date": None,
        "registration_deadline": None
    }
    result = extract_dates(data)
    assert result["event_date"] == event_date
    assert result["registration_deadline"] == deadline
@pytest.mark.parametrize("title, content, expected", [
    ("HOSA Meeting", "Meeting tomorrow.", "HOSA"),
    ("DECA Exam", "Prepare for the exam.", "DECA"),
    ("Robotics Update", "Bring your equipment.", "Robotics"),
    ("Weekly Meeting", "Math Club meets today.", "Math Club"),
    ("Programming", "CS Club applications open.", "CS Club"),
    ("hosa registration", "Register today.", "HOSA"),
    ("School Update", "The cafeteria is closed.", None)
])
def test_club_identification(title, content, expected):
    data = {
        "title": title,
        "content": content,
        "club": None
    }
    result = identify_club(data)
    assert result["club"] == expected
@pytest.mark.parametrize("content, expected", [
    (
        "Register for HOSA today.",
        ["Review registration requirements"]
    ),
    (
        "The club meeting is tomorrow.",
        ["Review meeting details"]
    ),
    (
        "Prepare for the upcoming exam.",
        ["Prepare for examination"]
    ),
    (
        "Register for the entrance examination.",
        [
            "Review registration requirements",
            "Prepare for examination"
        ]
    ),
    (
        "The cafeteria is closed today.",
        []
    ),
    (
        "REGISTRATION is now open.",
        ["Review registration requirements"]
    )
])
def test_action_detection(content, expected):
    data = {
        "content": content,
        "actions": [],
        "requires_action": False
    }
    result = detect_actions(data)
    assert result["actions"] == expected
    assert result["requires_action"] == bool(expected)
@pytest.mark.parametrize("content, expected", [
    ("Meeting begins at 3:30 PM.", "3:30 PM"),
    ("Meeting begins at 3 PM.", "3 PM"),
    ("Meeting begins at 15:30.", "15:30"),
    ("Exam begins at 09:15.", "09:15"),
    ("Exam begins at 12:00 AM.", "12:00 AM"),
    ("Meeting begins at 11:45 am.", "11:45 am"),
    ("Meeting begins at 23:59.", "23:59"),
    ("The time will be announced later.", None),
    ("Meeting begins at 25:90.", None),
    ("Meeting begins at 8AM.", "8AM")
])
def test_time_extraction(content, expected):
    data = {
        "content": content,
        "event_time": None
    }
    result = extract_event_time(data)
    assert result["event_time"] == expected
@pytest.mark.parametrize("content, expected", [
    ("Meeting in Room 204.", "Room 204"),
    ("Exam in Room 302A.", "Room 302A"),
    ("Meeting in Room 15.", "Room 15"),
    ("Please attend in room 105.", "room 105"),
    ("Location will be announced later.", None)
])
def test_location_extraction(content, expected):
    data = {
        "content": content,
        "location": None
    }
    result = extract_location(data)
    assert result["location"] == expected
@pytest.mark.parametrize(
    "days_remaining, requires_action, expected",
    [
        (0, True, "high"),
        (1, True, "high"),
        (2, True, "high"),
        (7, True, "medium"),
        (-1, True, "expired"),
        (None, True, "medium"),
        (None, False, "low")
    ]
)
def test_priority_calculation(
    days_remaining,
    requires_action,
    expected
):
    if days_remaining is None:
        deadline = None
    else:
        deadline = (
            date.today() + timedelta(days=days_remaining)
        ).isoformat()
    data = {
        "registration_deadline": deadline,
        "requires_action": requires_action,
        "priority": None,
        "important": False
    }
    result = calculate_priority(data)
    assert result["priority"] == expected
    assert result["important"] == (expected == "high")
def test_complete_pipeline():
    data = {
        "id": "ANN-TEST-001",
        "title": "HOSA Entrance Examination",
        "content": (
            "The examination is November 20, 2026 "
            "at 3:30 PM in Room 204. "
            "Registration closes November 16, 2026."
        ),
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
        "analyzed": False
    }
    result = process_announcement(data)
    assert result["category"] == "club"
    assert result["club"] == "HOSA"
    assert result["event_date"] == "2026-11-20"
    assert result["event_time"] == "3:30 PM"
    assert result["registration_deadline"] == "2026-11-16"
    assert result["location"] == "Room 204"
    assert result["requires_action"] is True
    assert result["analyzed"] is True
def test_invalid_pipeline_input():
    data = {
        "title": "Invalid Announcement"
    }
    with pytest.raises(ValueError):
        process_announcement(data)
def test_original_data_unchanged():
    data = {
        "id": "ANN-TEST-002",
        "title": "Robotics Meeting",
        "content": "The meeting is tomorrow.",
        "source": "classroom",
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
        "analyzed": False
    }
    result = process_announcement(data)
    assert result["analyzed"] is True
    assert result["category"] == "club"
    assert result["club"] == "Robotics"
    assert data["analyzed"] is False
    assert data["category"] is None
    assert data["club"] is None
    assert data["actions"] == []
