"""School clubs and calendar come from public pages; check how we read and trim them."""

from datetime import date

import httpx
import pytest

from fastapi.testclient import TestClient

from backend import main, school_feed
from backend.accounts import current_user
from backend.models import User

ICS = "\r\n".join([
    "BEGIN:VCALENDAR",
    "BEGIN:VEVENT", "DTSTART;VALUE=DATE:20261221", "DTEND;VALUE=DATE:20270102",
    "SUMMARY:Winter Break", "UID:a", "END:VEVENT",
    "BEGIN:VEVENT", "DTSTART:20261216T213000Z", "DTEND:20261216T230000Z",
    "SUMMARY:Senior Boys Basketball\\, home", "LOCATION:Gym", "UID:b", "END:VEVENT",
    "BEGIN:VEVENT", "DTSTART;TZID=America/Toronto:20270121T183000",
    "SUMMARY:Course Selection Ev", " ening", "UID:c", "END:VEVENT",
    "BEGIN:VEVENT", "DTSTART;VALUE=DATE:20270125", "DTEND;VALUE=DATE:20270126",
    "SUMMARY:Cancelled thing", "STATUS:CANCELLED", "UID:d", "END:VEVENT",
    "END:VCALENDAR",
])


def test_parse_ics_reads_dates_times_and_folded_lines():
    events = {e["title"]: e for e in school_feed.parse_ics(ICS, "school")}
    assert events["Winter Break"]["start"] == "2026-12-21"
    assert events["Winter Break"]["end"] == "2027-01-01"          # DTEND is exclusive
    assert events["Winter Break"]["time"] is None
    game = events["Senior Boys Basketball, home"]
    assert (game["start"], game["time"], game["location"]) == ("2026-12-16", "16:30", "Gym")
    assert events["Course Selection Evening"]["time"] == "18:30"
    assert "Cancelled thing" not in events


@pytest.fixture(autouse=True)
def fresh_cache():
    school_feed._cache.clear()
    yield
    school_feed._cache.clear()


def test_events_pick_the_window_and_drop_board_duplicates(monkeypatch):
    board = "\r\n".join(["BEGIN:VEVENT", "DTSTART;VALUE=DATE:20261221", "DTEND;VALUE=DATE:20270102",
                         "SUMMARY:Winter Break - No School", "UID:z", "END:VEVENT"])
    texts = {"school": ICS, "board": board}
    monkeypatch.setattr(school_feed, "_get", lambda url: type("R", (), {
        "text": texts["school" if url == school_feed.CALENDARS["school"] else "board"]})())
    result = school_feed.events(date(2026, 12, 20), date(2027, 1, 22))
    titles = [e["title"] for e in result["events"]]
    assert titles == ["Winter Break", "Course Selection Evening"]
    assert result["missing"] == []


def test_clubs_keep_contact_details_but_not_student_names(monkeypatch):
    raw = {"schoolYear": "2026-2027", "clubs": [
        {"id": "2", "name": "Trudeau FBLC", "isOpen": True, "meetingDate": "Every Wednesday",
         "roomNumber": "Room 222", "instagram": "@trudeaufblc", "email": "club@example.com",
         "classroomCode": "abc1234", "clubLeaders": ["A Student"], "teacherAdvisors": ["A Teacher"]},
        {"id": "1", "name": "DECA", "isOpen": False, "instagram": "not a handle!", "email": "nope"},
        {"id": "3", "name": ""},
    ]}
    monkeypatch.setattr(school_feed, "_get", lambda url: type("R", (), {"json": lambda self: raw})())
    result = school_feed.clubs()
    assert [c["name"] for c in result["clubs"]] == ["DECA", "Trudeau FBLC"]
    fblc = result["clubs"][1]
    assert fblc["instagram"] == "trudeaufblc" and fblc["classroom_code"] == "abc1234"
    assert fblc["advisors"] == ["A Teacher"] and "clubLeaders" not in fblc and "A Student" not in str(fblc)
    assert result["clubs"][0]["instagram"] is None and result["clubs"][0]["email"] is None


def test_a_down_site_uses_the_last_copy_then_reports(monkeypatch):
    calls = []

    def fail(url):
        calls.append(url)
        raise httpx.ConnectError("down")

    monkeypatch.setattr(school_feed, "_get", fail)
    with pytest.raises(school_feed.SchoolFeedDown):
        school_feed.clubs()
    school_feed._cache["clubs"] = (0, {"clubs": [], "school_year": None, "source": ""})
    assert school_feed.clubs()["clubs"] == []
    assert school_feed.clubs()["stale"] is True
    for source in school_feed.CALENDARS:
        school_feed._cache["calendar:" + source] = (0, [])
    assert school_feed.events(date(2026, 1, 1), date(2026, 1, 2))["stale"] is True


def test_endpoints_need_sign_in_and_report_a_down_site(monkeypatch):
    assert TestClient(main.app).get("/school/clubs").status_code == 401
    main.app.dependency_overrides[current_user] = lambda: User(id="u1", email="a@example.com", created_at="x")
    signed_in = TestClient(main.app)
    def down(*args):
        raise school_feed.SchoolFeedDown("x")
    monkeypatch.setattr(school_feed, "clubs", down)
    monkeypatch.setattr(school_feed, "events", down)
    assert signed_in.get("/school/clubs").status_code == 503
    assert signed_in.get("/school/events?start=2027-01-02&end=2027-01-01").status_code == 422
    assert signed_in.get("/school/events?start=2027-01-01&end=2027-01-02").status_code == 503
    main.app.dependency_overrides.clear()
