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


@pytest.fixture
def db():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False},
                           poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    session = sessionmaker(bind=engine)()
    yield session
    session.close()


@pytest.fixture
def client(db):
    main.app.dependency_overrides[get_db] = lambda: db
    main.app.dependency_overrides[current_user] = lambda: User(id="u1", email="student@example.com", created_at="2026-12-17")
    yield TestClient(main.app, follow_redirects=False)
    main.app.dependency_overrides.clear()


def _store(db, item_id, priority="medium", **extra):
    analysis = {"id": item_id, "title": "Crochet Club", "content": "Join us today in room 12.",
                "source": "announcements", "date_posted": "2026-12-16", "priority": priority, **extra}
    db.add(AnnouncementRecord(user_id="u1", id=item_id, title=analysis["title"], content=analysis["content"],
                              source="announcements", date_posted="2026-12-16",
                              priority=priority, analysis=analysis))
    db.commit()


def test_mark_done_and_reopen(client, db):
    _store(db, "a")
    assert client.patch("/announcements/a/status", json={"status": "done"}).json()["status"] == "done"
    assert db.get(AnnouncementRecord, ("u1", "a")).analysis["status"] == "done"
    assert client.patch("/announcements/a/status", json={"status": "open"}).json()["status"] == "open"


def test_done_remembers_the_students_day_and_reopening_forgets_it(client, db):
    _store(db, "a")
    done = client.patch("/announcements/a/status", json={"status": "done", "day": "2026-12-15"}).json()
    assert done["done_on"] == "2026-12-15"
    assert "done_on" not in client.patch("/announcements/a/status", json={"status": "open"}).json()
    assert "done_on" not in client.patch("/announcements/a/status", json={"status": "dismissed"}).json()


def test_status_must_be_known(client, db):
    _store(db, "a")
    assert client.patch("/announcements/a/status", json={"status": "archived"}).status_code == 422
    assert client.patch("/announcements/missing/status", json={"status": "done"}).status_code == 404


def test_status_survives_reanalysis(client, db):
    _store(db, "a")
    client.patch("/announcements/a/status", json={"status": "dismissed"})
    reanalyze(db, None, user_id="u1", everything=True)
    assert db.get(AnnouncementRecord, ("u1", "a")).analysis["status"] == "dismissed"


def test_feed_is_sorted_by_priority_and_hides_noise(client, db):
    _store(db, "low", priority="low")
    _store(db, "high", priority="high")
    _store(db, "junk", priority="ignore")
    assert [i["id"] for i in client.get("/announcements").json()] == ["high", "low"]
    assert len(client.get("/announcements?include_noise=true").json()) == 3


def test_google_callback_error_returns_to_the_app(client):
    response = client.get("/auth/google/callback?error=access_denied")
    assert response.headers["location"] == f"{main.FRONTEND_URL}/?auth_error=access_denied"
