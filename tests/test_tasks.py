"""The student's own tasks and events."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend import main
from backend.accounts import current_user
from backend.database import Base, get_db
from backend.models import AnnouncementRecord, User
from backend.sync import reanalyze

ME = User(id="u1", email="student@example.com", created_at="2026-12-17")


@pytest.fixture
def db():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    session = sessionmaker(bind=engine)()
    yield session
    session.close()


@pytest.fixture
def client(db):
    main.app.dependency_overrides[get_db] = lambda: db
    main.app.dependency_overrides[current_user] = lambda: ME
    yield TestClient(main.app)
    main.app.dependency_overrides.clear()


def test_add_a_task_due_on_a_day(client):
    body = client.post("/tasks", json={"title": "  Study for bio quiz ", "date": "2026-12-18"}).json()
    assert body["id"].startswith("me-")
    assert (body["title"], body["source"], body["deadline"], body["event_date"]) == \
        ("Study for bio quiz", "me", "2026-12-18", None)
    assert body["id"] in [i["id"] for i in client.get("/announcements").json()]


def test_add_an_event_with_times(client):
    body = client.post("/tasks", json={"title": "Dentist", "date": "2026-12-18", "kind": "event",
                                       "start": "16:00", "end": "17:30", "note": "Bring card"}).json()
    assert (body["event_date"], body["event_time"], body["end_time"], body["content"]) == \
        ("2026-12-18", "16:00", "17:30", "Bring card")
    assert body["deadline"] is None


@pytest.mark.parametrize("bad", [
    {"title": "   ", "date": "2026-12-18"},
    {"title": "x", "date": "not a date"},
    {"title": "x", "date": "2026-12-18", "start": "10:00"},                      # tasks have no times
    {"title": "x", "date": "2026-12-18", "kind": "event", "end": "10:00"},       # end without start
    {"title": "x", "date": "2026-12-18", "kind": "event", "start": "10:00", "end": "09:00"},
    {"title": "x" * 201, "date": "2026-12-18"},
])
def test_bad_tasks_are_refused(client, bad):
    assert client.post("/tasks", json=bad).status_code == 422


def test_edit_keeps_done(client):
    task = client.post("/tasks", json={"title": "Essay", "date": "2026-12-18"}).json()
    client.patch(f"/announcements/{task['id']}/status", json={"status": "done"})
    edited = client.put(f"/tasks/{task['id']}", json={"title": "Essay draft", "date": "2026-12-19"}).json()
    assert (edited["title"], edited["deadline"], edited["status"]) == ("Essay draft", "2026-12-19", "done")


def test_only_your_own_tasks_can_be_edited(client, db):
    db.add(AnnouncementRecord(user_id="u1", id="mail", title="t", content="c", source="gmail",
                              date_posted="2026-12-16", analysis={"id": "mail"}))
    db.add(AnnouncementRecord(user_id="u2", id="me-theirs", title="t", content="c", source="me",
                              date_posted="2026-12-16", analysis={"id": "me-theirs"}))
    db.commit()
    body = {"title": "x", "date": "2026-12-18"}
    assert client.put("/tasks/mail", json=body).status_code == 404       # not a task
    assert client.put("/tasks/me-theirs", json=body).status_code == 404  # someone else's


def test_delete_a_task(client, db):
    task = client.post("/tasks", json={"title": "Essay", "date": "2026-12-18"}).json()
    assert client.delete(f"/announcements/{task['id']}").status_code == 200
    assert db.get(AnnouncementRecord, ("u1", task["id"])) is None


def test_reanalysis_leaves_tasks_alone(client, db):
    task = client.post("/tasks", json={"title": "Test on Friday", "date": "2026-12-28"}).json()
    reanalyze(db, None, user_id="u1", everything=True)
    assert db.get(AnnouncementRecord, ("u1", task["id"])).analysis["deadline"] == "2026-12-28"


def test_tasks_never_appear_in_updates(client):
    for _ in range(2):
        client.post("/tasks", json={"title": "Physics lab report", "date": "2026-12-18"})
    assert client.get("/reconciliations").json() == []


def study_block(client):
    task = client.post("/tasks", json={"title": "Math quiz", "date": "2026-12-19"}).json()
    return {"kind": "event", "title": "Study · Math quiz", "date": "2026-12-17",
            "start": "16:00", "end": "16:25", "study_for": task["id"], "deadline": task["deadline"]}


def test_reviewed_plan_retries_and_edits(client, db):
    block = study_block(client)
    plan = {"blocks": [block, dict(block, start="16:30", end="16:55")]}
    response = client.post("/study/plan", json=plan)
    assert response.status_code == 200
    first, second = response.json()
    assert first["id"] != second["id"]
    assert client.post("/study/plan", json=plan).json() == [first, second]
    assert db.query(AnnouncementRecord).count() == 3
    edited = client.put(f"/tasks/{first['id']}", json={"kind": "event", "title": "Study",
                                                       "date": "2026-12-18", "start": "19:00", "end": "19:25"})
    assert edited.json()["study_for"] == block["study_for"]


@pytest.mark.parametrize("change", ["foreign", "moved", "busy", "done", "due"])
def test_conflict_on_second_block_saves_neither(client, db, change):
    first = study_block(client)
    other = dict(study_block(client), start="17:00", end="17:25")
    if change == "foreign":
        record = db.query(AnnouncementRecord).filter_by(id=other["study_for"]).one()
        record.user_id = "u2"
        db.commit()
    elif change == "moved":
        other["deadline"] = "2026-12-20"
    elif change == "busy":
        client.post("/tasks", json={"title": "Shift", "kind": "event", "date": other["date"], "start": "16:45"})
    elif change == "done":
        client.patch(f"/announcements/{other['study_for']}/status", json={"status": "done"})
    else:
        other["date"] = other["deadline"]
    assert client.post("/study/plan", json={"blocks": [first, other]}).status_code == 409
    assert not any(row.analysis.get("study_for") for row in db.query(AnnouncementRecord))


def test_reject_invalid_study_intervals(client):
    block = study_block(client)
    for blocks in [[], [dict(block, end="16:26")], [block, dict(block, start="16:29", end="16:54")],
                   [dict(block, start="16:00:30")]]:
        assert client.post("/study/plan", json={"blocks": blocks}).status_code == 422
