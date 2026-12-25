"""Focus sessions, study time and streaks."""

from datetime import date

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend import main
from backend.accounts import current_user
from backend.database import Base, get_db
from backend.focus import streak
from backend.models import User

ME = User(id="u1", email="a@example.com", created_at="2026-12-17")
OTHER = User(id="u2", email="b@example.com", created_at="2026-12-17")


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


def test_streak_counts_back_from_today_or_yesterday():
    today = date(2026, 12, 17)
    assert streak({"2026-12-17", "2026-12-16", "2026-12-15"}, today) == 3
    assert streak({"2026-12-16", "2026-12-15"}, today) == 2          # today isn't over yet
    assert streak({"2026-12-15"}, today) == 0                        # a missed day breaks it
    assert streak({"2026-12-17", "2026-12-15"}, today) == 1
    assert streak(set(), today) == 0


def test_finishing_sessions_adds_up(client):
    client.post("/focus", json={"day": "2026-12-16", "minutes": 50})
    client.post("/focus", json={"day": "2026-12-17", "minutes": 25, "item_id": "essay"})
    body = client.post("/focus", json={"day": "2026-12-17", "minutes": 25}).json()
    assert (body["today_minutes"], body["today_sessions"], body["week_minutes"], body["streak"]) == (50, 2, 100, 2)
    assert body["days"][-1] == {"day": "2026-12-17", "minutes": 50}
    assert len(body["days"]) == 7


def test_week_is_the_last_seven_days(client):
    client.post("/focus", json={"day": "2026-12-10", "minutes": 30})   # 7 days back: outside
    client.post("/focus", json={"day": "2026-12-11", "minutes": 20})   # 6 days back: inside
    assert client.get("/focus/summary?day=2026-12-17").json()["week_minutes"] == 20


@pytest.mark.parametrize("bad", [
    {"day": "2026-12-17", "minutes": 0},
    {"day": "2026-12-17", "minutes": 181},
    {"day": "yesterday", "minutes": 25},
])
def test_bad_sessions_are_refused(client, bad):
    assert client.post("/focus", json=bad).status_code == 422


def test_each_student_sees_only_their_own_time(client):
    client.post("/focus", json={"day": "2026-12-17", "minutes": 25})
    main.app.dependency_overrides[current_user] = lambda: OTHER
    assert client.get("/focus/summary?day=2026-12-17").json()["today_minutes"] == 0


def test_best_streak_is_the_longest_run_ever():
    from backend.focus import best_streak
    assert best_streak(set()) == 0
    assert best_streak({"2026-12-01", "2026-12-02", "2026-12-03", "2026-12-10", "2026-12-11"}) == 3


def test_week_gives_seven_days_from_the_start(client):
    for day, minutes in [("2026-12-13", 25), ("2026-12-14", 25), ("2026-12-14", 15), ("2026-12-16", 50)]:
        client.post("/focus", json={"day": day, "minutes": minutes})
    week = client.get("/focus/week", params={"start": "2026-12-14", "today": "2026-12-16"}).json()
    assert [d["day"] for d in week["days"]] == [f"2026-12-{n}" for n in range(14, 21)]
    assert week["days"][0] == {"day": "2026-12-14", "minutes": 40, "sessions": 2}
    assert week["total_minutes"] == 90  # Sunday the 13th belongs to last week
    assert week["streak"] == 1
    assert week["best_streak"] == 2


def test_sessions_list_newest_first_and_only_yours(client):
    client.post("/focus", json={"day": "2026-12-14", "minutes": 25, "item_id": "lab"})
    client.post("/focus", json={"day": "2026-12-16", "minutes": 50})
    client.post("/focus", json={"day": "2026-12-01", "minutes": 15})  # before "since"
    main.app.dependency_overrides[current_user] = lambda: OTHER
    client.post("/focus", json={"day": "2026-12-16", "minutes": 99})
    main.app.dependency_overrides[current_user] = lambda: ME

    found = client.get("/focus/sessions", params={"since": "2026-12-14"}).json()
    assert [(s["day"], s["minutes"], s["item_id"]) for s in found] == [("2026-12-16", 50, None), ("2026-12-14", 25, "lab")]


def test_history_includes_more_than_fifty_sessions(client):
    for _ in range(51):
        assert client.post("/focus", json={"day": "2026-12-14", "minutes": 1}).is_success
    assert len(client.get("/focus/sessions?since=2026-12-14").json()) == 51
