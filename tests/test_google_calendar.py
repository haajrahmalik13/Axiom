"""Google Calendar: read live, read-only, and never breaking older sign-ins."""

import json
from datetime import date, datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from googleapiclient.errors import HttpError
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend import accounts, crypto, google_auth, google_calendar as gcal, main
from backend.database import Base, get_db
from backend.models import AnnouncementRecord

CAL = {"id": "me@example.com", "summary": "me@example.com", "backgroundColor": "#9fe1e7"}
CLASS_CAL = {"id": "c1@group.calendar.google.com", "summary": "Grade 10 Academic English"}
TEAM_CAL = {"id": "swim@group.calendar.google.com", "summary": "Swim Team", "backgroundColor": "#f691b2"}


class Creds:
    def __init__(self, scopes):
        self.scopes = scopes


ALL = Creds(google_auth.SCOPES)


class Call:
    def __init__(self, result):
        self.result = result

    def execute(self):
        if isinstance(self.result, Exception):
            raise self.result
        return self.result


class FakeService:
    def __init__(self, calendars, events):
        self._calendars, self._events, self.asked = calendars, events, []

    def calendarList(self):
        return self

    def events(self):
        outer = self

        class Events:
            def list(self, calendarId, **kw):
                outer.asked.append(calendarId)
                return Call(outer._events.get(calendarId, {"items": []}))
        return Events()

    def list(self, **kw):
        return Call(self._calendars if isinstance(self._calendars, Exception) else {"items": self._calendars})


def _http(status, reason=""):
    resp = type("R", (), {"status": status, "reason": reason})()
    return HttpError(resp, json.dumps({"error": {"message": reason}}).encode())


WINDOW = (datetime(2026, 12, 1, tzinfo=timezone.utc), datetime(2027, 1, 1, tzinfo=timezone.utc))


# ---------- reading events ----------

def test_normalize_timed_all_day_and_untitled():
    timed = gcal.normalize({"id": "e1", "summary": " Dentist ", "start": {"dateTime": "2026-12-21T15:00:00-05:00"},
                            "end": {"dateTime": "2026-12-21T16:00:00-05:00"}, "location": "Main St"}, CAL)
    assert timed["title"] == "Dentist" and not timed["all_day"] and timed["start"].startswith("2026-12-21T15")
    assert timed["calendar"] == "me@example.com" and timed["color"] == "#9fe1e7"
    allday = gcal.normalize({"id": "e2", "start": {"date": "2026-12-24"}, "end": {"date": "2026-12-26"}}, CAL)
    assert allday["all_day"] and allday["title"] == "(No title)" and allday["end"] == "2026-12-26"


def test_cancelled_and_declined_events_are_left_out():
    assert gcal.normalize({"id": "x", "status": "cancelled", "start": {"date": "2026-12-24"}}, CAL) is None
    declined = {"id": "y", "start": {"date": "2026-12-24"},
                "attendees": [{"self": True, "responseStatus": "declined"}]}
    assert gcal.normalize(declined, CAL) is None


def test_events_skip_classroom_calendars_and_sort(monkeypatch):
    service = FakeService([CAL, CLASS_CAL, TEAM_CAL], {
        CAL["id"]: {"items": [{"id": "b", "summary": "Later", "start": {"dateTime": "2026-12-20T10:00:00-05:00"}}]},
        TEAM_CAL["id"]: {"items": [{"id": "a", "summary": "Swim meet", "start": {"date": "2026-12-19"}}]},
    })
    monkeypatch.setattr(gcal, "build", lambda *a, **k: service)
    found = gcal.events(ALL, *WINDOW, course_names={"Grade 10 Academic English"})
    assert CLASS_CAL["id"] not in service.asked
    assert [e["title"] for e in found["events"]] == ["Swim meet", "Later"]
    assert [c["name"] for c in found["calendars"]] == ["me@example.com", "Swim Team"]


def test_a_calendar_that_cant_be_read_is_skipped(monkeypatch):
    service = FakeService([CAL, TEAM_CAL], {TEAM_CAL["id"]: _http(404, "notFound"),
                                            CAL["id"]: {"items": [{"id": "a", "start": {"date": "2026-12-19"}}]}})
    monkeypatch.setattr(gcal, "build", lambda *a, **k: service)
    assert len(gcal.events(ALL, *WINDOW)["events"]) == 1


def test_needs_permission_without_the_calendar_scopes(monkeypatch):
    monkeypatch.setattr(gcal, "build", lambda *a, **k: pytest.fail("should not call Google"))
    old_sign_in = Creds([s for s in google_auth.SCOPES if s not in google_auth.CALENDAR_SCOPES])
    with pytest.raises(gcal.CalendarUnavailable) as info:
        gcal.events(old_sign_in, *WINDOW)
    assert info.value.reason == "needs_permission"


def test_api_switched_off_in_google_cloud(monkeypatch):
    error = _http(403, "accessNotConfigured: Google Calendar API has not been used in project")
    monkeypatch.setattr(gcal, "build", lambda *a, **k: FakeService(error, {}))
    with pytest.raises(gcal.CalendarUnavailable) as info:
        gcal.events(ALL, *WINDOW)
    assert info.value.reason == "api_disabled"


def test_window_is_limited():
    with pytest.raises(ValueError):
        gcal.events(ALL, WINDOW[0], WINDOW[0] + timedelta(days=gcal.MAX_DAYS + 1))


def test_day_window_uses_the_browsers_offset():
    start, end = gcal.day_window(date(2026, 12, 1), date(2026, 12, 31), -300)
    assert start.isoformat() == "2026-12-01T00:00:00-05:00"
    assert end.isoformat() == "2027-01-01T00:00:00-05:00"


# ---------- older sign-ins keep working ----------

OLD_TOKEN = {"token": "t", "refresh_token": "r", "client_id": "c", "client_secret": "s",
             "scopes": [s for s in google_auth.SCOPES if s not in google_auth.CALENDAR_SCOPES]}


def test_stored_token_keeps_its_own_scopes_so_refresh_doesnt_ask_for_calendar(monkeypatch):
    asked = {}

    def fake_refresh(self, request):
        asked["scopes"] = list(self.scopes)
        self.token = "fresh"
        self.expiry = datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(hours=1)
    monkeypatch.setattr(google_auth.Credentials, "refresh", fake_refresh)
    expired = {**OLD_TOKEN, "expiry": "2020-01-01T00:00:00Z"}
    creds, refreshed = google_auth.credentials_from_json(json.dumps(expired))
    assert not set(google_auth.CALENDAR_SCOPES) & set(asked["scopes"])
    assert refreshed and not google_auth.has_scopes(creds, google_auth.CALENDAR_SCOPES)


def test_sign_in_records_what_google_granted_not_what_axiom_asked():
    asked = google_auth.Credentials.from_authorized_user_info({**OLD_TOKEN, "scopes": google_auth.SCOPES})
    granted = " ".join(OLD_TOKEN["scopes"])  # the student unticked Calendar
    kept = google_auth._with_granted_scopes(asked, granted)
    assert set(kept.scopes) == set(OLD_TOKEN["scopes"])
    assert google_auth._with_granted_scopes(asked, None) is asked


# ---------- the endpoint ----------

@pytest.fixture
def client(monkeypatch, tmp_path):
    monkeypatch.setattr(google_auth, "legacy_account_email", lambda: None)
    monkeypatch.setattr(crypto, "KEY_FILE", tmp_path / "secret.key")
    monkeypatch.delenv("AXIOM_SECRET_KEY", raising=False)
    monkeypatch.delenv("AXIOM_ALLOWED_EMAILS", raising=False)
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    db = sessionmaker(bind=engine)()
    main.app.dependency_overrides[get_db] = lambda: db
    c = TestClient(main.app)
    c.cookies.set(accounts.COOKIE, accounts.sign_in(
        db, {"sub": "s1", "email": "ana@example.com", "name": "Ana"}, json.dumps(OLD_TOKEN)))
    db.add(AnnouncementRecord(user_id="s1", id="c1", title="x", content="x", source="classroom",
                              date_posted="2026-12-01", priority="low", analysis={"course": "Grade 10 Academic English"}))
    db.commit()
    yield c
    main.app.dependency_overrides.clear()


def test_endpoint_returns_events_and_hides_class_calendars(client, monkeypatch):
    monkeypatch.setattr(google_auth, "credentials_from_json", lambda t: (ALL, None))
    seen = {}

    def fake_events(creds, tmin, tmax, course_names=()):
        seen.update(tmin=tmin, names=set(course_names))
        return {"calendars": [], "events": [{"title": "Dentist"}]}
    monkeypatch.setattr(gcal, "events", fake_events)
    body = client.get("/google-calendar?start=2026-12-01&end=2026-12-31&offset=-300").json()
    assert body["status"] == "ok" and body["events"][0]["title"] == "Dentist"
    assert seen["names"] == {"Grade 10 Academic English"}
    assert seen["tmin"].utcoffset() == timedelta(hours=-5)


def test_endpoint_says_why_there_are_no_events(client, monkeypatch):
    monkeypatch.setattr(google_auth, "credentials_from_json",
                        lambda t: (google_auth.Credentials.from_authorized_user_info(OLD_TOKEN), None))
    body = client.get("/google-calendar?start=2026-12-01&end=2026-12-31").json()
    assert body == {"status": "needs_permission", "calendars": [], "events": []}
    monkeypatch.setattr(google_auth, "credentials_from_json",
                        lambda t: (_ for _ in ()).throw(google_auth.GoogleNotConnected("x")))
    assert client.get("/google-calendar?start=2026-12-01&end=2026-12-31").json()["status"] == "not_connected"


def test_endpoint_checks_its_inputs(client, monkeypatch):
    assert client.get("/google-calendar?start=2026-12-01&end=2026-12-31&offset=5000").status_code == 422
    monkeypatch.setattr(google_auth, "credentials_from_json", lambda t: (ALL, None))
    assert client.get("/google-calendar?start=2026-12-01&end=2027-06-01").status_code == 422


def test_endpoint_needs_sign_in():
    assert TestClient(main.app).get("/google-calendar?start=2026-12-01&end=2026-12-31").status_code == 401
