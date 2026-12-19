"""Study Hub flashcards: adding, editing, spaced review and privacy."""

from datetime import date

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend import accounts, cards, main
from backend.accounts import current_user
from backend.database import Base, get_db
from backend.models import StudyCard, StudyDay, User

ME = User(id="u1", email="a@example.com", created_at="2026-12-19")
OTHER = User(id="u2", email="b@example.com", created_at="2026-12-19")
DAY = "2026-12-19"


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


def add(client, *pairs, deck="SNC2D Science"):
    body = {"deck": deck, "day": DAY, "cards": [{"front": f, "back": b} for f, b in pairs]}
    return client.post("/study/cards", json=body)


def test_right_answers_space_reviews_out_and_a_wrong_one_starts_over():
    day = date(2026, 12, 19)
    assert cards.schedule(0, "right", day) == (1, "2026-12-20")
    assert cards.schedule(1, "right", day) == (2, "2026-12-22")
    assert cards.schedule(3, "right", day) == (4, "2027-01-02")
    assert cards.schedule(5, "right", day) == (5, "2027-01-18")   # mastered stays mastered
    assert cards.schedule(4, "wrong", day) == (1, "2026-12-20")


def test_cards_are_added_in_order_and_due_now(client):
    made = add(client, ("Mitochondria", "Makes the cell's energy (ATP)"), ("Ribosome", "Builds proteins")).json()
    assert [c["front"] for c in made] == ["Mitochondria", "Ribosome"]
    assert all(c["box"] == 0 and c["due"] == DAY for c in made)
    assert [c["front"] for c in client.get("/study/cards").json()] == ["Mitochondria", "Ribosome"]


def test_review_edit_and_delete(client):
    card = add(client, ("Photosynthesis", "Light to sugar")).json()[0]
    after = client.post(f"/study/cards/{card['id']}/review", json={"result": "right", "day": DAY}).json()
    assert (after["box"], after["due"], after["right"]) == (1, "2026-12-20", 1)
    after = client.post(f"/study/cards/{card['id']}/review", json={"result": "wrong", "day": DAY}).json()
    assert (after["box"], after["wrong"], after["reviewed_on"]) == (1, 1, DAY)
    edited = client.put(f"/study/cards/{card['id']}", json={"front": " Photosynthesis ", "back": "Light energy to glucose"}).json()
    assert edited["front"] == "Photosynthesis" and edited["box"] == 1
    assert client.delete(f"/study/cards/{card['id']}").status_code == 200
    assert client.get("/study/cards").json() == []


def test_blank_or_oversized_cards_are_refused(client):
    assert add(client, ("  ", "x")).status_code == 422
    assert add(client, ("x", "y"), deck=" ").status_code == 422
    assert add(client).status_code == 422
    assert add(client, *[("q", "a")] * (cards.MAX_BATCH + 1)).status_code == 422
    assert client.post("/study/cards/x/review", json={"result": "maybe", "day": DAY}).status_code == 422


def test_each_student_sees_and_changes_only_their_own_cards(client, db):
    db.add(StudyCard(user_id="u2", id="theirs", deck="d", front="f", back="b", box=0, due=DAY,
                     right=0, wrong=0, created_at="t"))
    db.commit()
    assert client.get("/study/cards").json() == []
    assert client.post("/study/cards/theirs/review", json={"result": "right", "day": DAY}).status_code == 404
    assert client.put("/study/cards/theirs", json={"front": "a", "back": "b"}).status_code == 404
    assert client.delete("/study/cards/theirs").status_code == 404


def test_delete_my_data_removes_cards(client, db, monkeypatch):
    made = add(client, ("a", "b")).json()
    client.post(f"/study/cards/{made[0]['id']}/review", json={"result": "right", "day": DAY})
    db.add(OTHER)
    db.add(User(id="u1", email="a@example.com", created_at="2026-12-19"))
    db.commit()
    monkeypatch.setattr(accounts.google_auth, "revoke", lambda token: False)
    counts = accounts.delete_account(db, db.get(User, "u1"))
    assert counts["study_cards"] == 1 and counts["study_days"] == 1
    assert db.query(StudyCard).count() == 0 and db.query(StudyDay).count() == 0


def test_answers_are_counted_per_day_for_streaks(client, db):
    made = add(client, ("a", "1"), ("b", "2")).json()
    client.post(f"/study/cards/{made[0]['id']}/review", json={"result": "right", "day": DAY})
    client.post(f"/study/cards/{made[1]['id']}/review", json={"result": "wrong", "day": DAY})
    client.post(f"/study/cards/{made[1]['id']}/review", json={"result": "right", "day": "2026-12-20"})
    assert client.get("/study/activity?since=2026-12-19").json() == [
        {"day": "2026-12-19", "reviews": 2, "right": 1},
        {"day": "2026-12-20", "reviews": 1, "right": 1},
    ]
    assert client.get("/study/activity?since=2026-12-20").json()[0]["day"] == "2026-12-20"
    db.add(StudyDay(user_id="u2", day=DAY, reviews=9, right=9))
    db.commit()
    assert len(client.get("/study/activity?since=2026-12-01").json()) == 2
