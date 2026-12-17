from datetime import date

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend import main, reconcile
from backend.accounts import current_user
from backend.database import Base, get_db
from backend.models import AnnouncementRecord, User
from backend.reconcile import find_proposals
from backend.sync import analyze_with_rules, apply_overrides, reanalyze

TODAY = date(2026, 12, 16)
COURSE = "SPH3U Physics"


def item(item_id, title, content, source="gmail", posted="2026-12-10", **extra):
    return analyze_with_rules({"id": item_id, "title": title, "content": content,
                               "source": source, "date_posted": posted, **extra})


def lab_post():
    return item("cls-1", f"{COURSE}: Physics lab report",
                "The physics lab report is due Friday, December 18.",
                source="classroom", posted="2026-12-08", course=COURSE)


def lab_extension(content="The physics lab report deadline has been extended to Monday, December 21."):
    return item("mail-1", "Physics lab report deadline", content,
                posted="2026-12-14", sender="Ms. Teacher <teacher@example.com>")


# ---------- finding proposals ----------

def test_spec_example_is_a_conflict_with_a_recommendation():
    [p] = find_proposals([lab_post(), lab_extension()], on=TODAY)
    assert p["kind"] == "conflict"
    assert p["older"]["item_id"] == "cls-1" and p["newer"]["item_id"] == "mail-1"
    assert p["changes"] == [{"field": "deadline", "older": "2026-12-18", "newer": "2026-12-21"}]
    assert p["recommended"] == "newer"
    assert any("extended" in r for r in p["reasons"])
    assert "Titles share: lab, physics, report" in p["reasons"]
    assert "extended to Monday, December 21" in p["newer"]["evidence"]


def test_newer_is_not_assumed_correct_without_a_signal():
    newer = lab_extension("The physics lab report is due Monday, December 21.")
    proposals = find_proposals([lab_post(), newer], on=TODAY)
    # Either too unlike to raise, or raised without a recommendation: never a guess.
    assert all(p["recommended"] is None for p in proposals)


def test_same_thing_told_twice_is_a_duplicate():
    again = item("mail-2", "Physics lab report reminder",
                 "Reminder: the physics lab report is due Friday, December 18.",
                 posted="2026-12-15")
    [p] = find_proposals([lab_post(), again], on=TODAY)
    assert p["kind"] == "duplicate" and p["changes"] == [] and p["recommended"] is None


def test_unrelated_items_are_left_alone():
    other = item("mail-3", "Math test on derivatives",
                 "The math test is on Friday, December 18.")
    assert find_proposals([lab_post(), other], on=TODAY) == []


def test_weekly_club_slides_are_not_conflicts():
    week1 = item("s1", "Crochet Club", "Crochet club meets Wednesday, December 9 in room 12.",
                 source="announcements", posted="2026-12-08")
    week2 = item("s2", "Crochet Club", "Crochet club meets Wednesday, December 16 in room 12.",
                 source="announcements", posted="2026-12-15")
    assert find_proposals([week1, week2], on=date(2026, 12, 8)) == []


def test_past_pairs_and_answered_pairs_are_skipped():
    pair = [lab_post(), lab_extension()]
    assert find_proposals(pair, on=date(2027, 1, 5)) == []
    [p] = find_proposals(pair, on=TODAY)
    assert find_proposals(pair, on=TODAY, decided={p["id"]}) == []


def test_dismissed_and_noise_items_are_ignored():
    newer = {**lab_extension(), "status": "dismissed"}
    assert find_proposals([lab_post(), newer], on=TODAY) == []
    newer = {**lab_extension(), "priority": "ignore", "relevance": "noise"}
    assert find_proposals([lab_post(), newer], on=TODAY) == []


def test_proposal_ids_are_stable():
    a = find_proposals([lab_post(), lab_extension()], on=TODAY)
    b = find_proposals([lab_extension(), lab_post()], on=TODAY)
    assert a[0]["id"] == b[0]["id"]


# ---------- applying a correction ----------

def test_overrides_survive_reanalysis():
    result = apply_overrides({**lab_post(), "overrides": {"deadline": "2026-12-21"}}, on=TODAY)
    assert result["deadline"] == "2026-12-21"


# ---------- API ----------

@pytest.fixture
def db():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False},
                           poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    session = sessionmaker(bind=engine)()
    yield session
    session.close()


@pytest.fixture
def client(db, monkeypatch):
    monkeypatch.setattr(reconcile, "today", lambda: TODAY)
    main.app.dependency_overrides[get_db] = lambda: db
    main.app.dependency_overrides[current_user] = lambda: User(id="u1", email="student@example.com", created_at="2026-12-17")
    for analysis in (lab_post(), lab_extension()):
        db.add(AnnouncementRecord(user_id="u1", id=analysis["id"], title=analysis["title"],
                                  content=analysis["content"], source=analysis["source"],
                                  date_posted=analysis["date_posted"],
                                  priority=analysis["priority"], analysis=analysis))
    db.commit()
    yield TestClient(main.app)
    main.app.dependency_overrides.clear()


def _only_proposal(client):
    [p] = client.get("/reconciliations").json()
    return p


def test_apply_changes_the_deadline_and_records_history(client, db):
    p = _only_proposal(client)
    body = client.post(f"/reconciliations/{p['id']}", json={"action": "apply"}).json()
    assert body["older"]["deadline"] == "2026-12-21"
    change = body["older"]["history"][0]
    assert (change["field"], change["from"], change["to"]) == ("deadline", "2026-12-18", "2026-12-21")
    assert body["newer"]["status"] == "dismissed" and body["newer"]["merged_into"] == "cls-1"
    assert client.get("/reconciliations").json() == []

    reanalyze(db, None, user_id="u1", everything=True)
    stored = db.get(AnnouncementRecord, ("u1", "cls-1")).analysis
    assert stored["deadline"] == "2026-12-21" and stored["history"]


def test_keep_merges_without_changing_the_value(client, db):
    p = _only_proposal(client)
    body = client.post(f"/reconciliations/{p['id']}", json={"action": "keep"}).json()
    assert body["older"]["deadline"] == "2026-12-18"
    assert body["newer"]["merged_into"] == "cls-1"


def test_separate_stops_asking_and_changes_nothing(client, db):
    p = _only_proposal(client)
    client.post(f"/reconciliations/{p['id']}", json={"action": "separate"})
    assert client.get("/reconciliations").json() == []
    assert db.get(AnnouncementRecord, ("u1", "mail-1")).analysis.get("status", "open") == "open"
    assert db.get(AnnouncementRecord, ("u1", "cls-1")).analysis["deadline"] == "2026-12-18"


def test_undo_restores_both_items(client, db):
    before = dict(db.get(AnnouncementRecord, ("u1", "cls-1")).analysis)
    p = _only_proposal(client)
    client.post(f"/reconciliations/{p['id']}", json={"action": "apply"})
    assert client.delete(f"/reconciliations/{p['id']}").status_code == 200
    assert db.get(AnnouncementRecord, ("u1", "cls-1")).analysis == before
    newer = db.get(AnnouncementRecord, ("u1", "mail-1")).analysis
    assert newer["status"] == "open" and "merged_into" not in newer
    assert _only_proposal(client)["id"] == p["id"]


def test_bad_requests(client):
    assert client.post("/reconciliations/nope", json={"action": "apply"}).status_code == 404
    p = _only_proposal(client)
    assert client.post(f"/reconciliations/{p['id']}", json={"action": "guess"}).status_code == 422
    assert client.delete("/reconciliations/nope").status_code == 404


def test_times_without_a_date_are_not_compared():
    a = item("m1", "Shift Available: Winter 2027", "Shift available at 3:30 PM. Reply if interested.",
             sender="Coordinator <c@example.com>", posted="2026-12-10")
    b = item("m2", "Available Shifts - Winter 2027", "Shifts available at 7:45 AM. Reply if interested.",
             sender="Coordinator <c@example.com>", posted="2026-12-13")
    assert find_proposals([a, b], on=TODAY) == []


def test_a_moved_time_on_the_same_day_is_a_conflict():
    a = item("m1", "Robotics team meeting", "Robotics team meeting on Thursday, December 17 at 3 PM in room 104.",
             posted="2026-12-10")
    b = item("m2", "Robotics team meeting time change",
             "The robotics team meeting on Thursday, December 17 has moved to 4 PM in room 104.",
             posted="2026-12-14")
    [p] = find_proposals([a, b], on=TODAY)
    assert p["kind"] == "conflict" and p["recommended"] == "newer"
    assert [c["field"] for c in p["changes"]] == ["event_time"]
