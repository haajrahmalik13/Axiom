"""Pilot readiness: the invite list and "Delete my data"."""

import json

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend import accounts, crypto, google_auth, main
from backend.database import Base, get_db
from backend.models import (AnnouncementRecord, FocusSession, ReconciliationDecision,
                            SessionRecord, User)

TOKEN = json.dumps({"token": "t", "refresh_token": "r", "client_id": "c", "client_secret": "s"})
ANA = {"sub": "sub-ana", "email": "ana@example.com", "name": "Ana Lopez", "picture": None}
REAL_REVOKE = google_auth.revoke
BEN = {"sub": "sub-ben", "email": "ben@school.example", "name": "Ben Ito", "picture": None}


@pytest.fixture(autouse=True)
def isolated(monkeypatch, tmp_path):
    monkeypatch.setattr(google_auth, "legacy_account_email", lambda: None)
    monkeypatch.setattr(crypto, "KEY_FILE", tmp_path / "secret.key")
    monkeypatch.delenv("AXIOM_SECRET_KEY", raising=False)
    monkeypatch.delenv("AXIOM_ALLOWED_EMAILS", raising=False)
    revoked = []
    monkeypatch.setattr(google_auth, "revoke", lambda token: revoked.append(token) or True)
    return revoked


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
    yield TestClient(main.app, follow_redirects=False)
    main.app.dependency_overrides.clear()


def _own(db, user_id):
    db.add(AnnouncementRecord(user_id=user_id, id="a1", title="Lab", content="x", source="classroom",
                              date_posted="2026-12-16", priority="medium", analysis={}))
    db.add(ReconciliationDecision(user_id=user_id, id="r1", **_decision_fields()))
    db.add(FocusSession(user_id=user_id, id="f1", day="2026-12-16", minutes=25,
                        finished_at="2026-12-16T10:00:00"))
    db.commit()


def _decision_fields():
    cols = {c.name for c in ReconciliationDecision.__table__.columns} - {"user_id", "id"}
    return {c: "x" for c in cols}


# ---------- invite list ----------

@pytest.mark.parametrize("allowed,email,ok", [
    ("", "anyone@example.com", True),
    ("ana@example.com, ben@x.com", "ANA@example.com", True),
    ("ana@example.com", "eve@example.com", False),
    ("@school.example", "ben@school.example", True),
    ("@school.example", "ben@evil-school.example", False),
])
def test_invite_list(monkeypatch, allowed, email, ok):
    monkeypatch.setenv("AXIOM_ALLOWED_EMAILS", allowed)
    assert accounts.invited(email) is ok


def test_uninvited_sign_in_is_refused_and_nothing_kept(client, db, monkeypatch, isolated):
    monkeypatch.setenv("AXIOM_ALLOWED_EMAILS", "ben@school.example")
    creds = type("C", (), {"to_json": lambda self: TOKEN})()
    monkeypatch.setattr(google_auth, "finish_authorization", lambda url, state: (creds, ANA))
    client.cookies.set(main.STATE_COOKIE, "s")
    response = client.get("/auth/google/callback?state=s&code=c")
    assert response.headers["location"] == f"{main.FRONTEND_URL}/?auth_error=not_invited"
    assert accounts.COOKIE not in response.cookies
    assert db.query(User).count() == 0
    assert isolated == [TOKEN]  # the access Google just granted is handed back


def test_removing_someone_from_the_list_ends_their_session(client, db, monkeypatch):
    cookie = accounts.sign_in(db, ANA, TOKEN)
    client.cookies.set(accounts.COOKIE, cookie)
    assert client.get("/profile").status_code == 200
    monkeypatch.setenv("AXIOM_ALLOWED_EMAILS", "ben@school.example")
    assert client.get("/profile").status_code == 401


# ---------- delete my data ----------

def test_delete_my_data_erases_only_my_rows_and_revokes_google(client, db, isolated):
    ana = accounts.sign_in(db, ANA, TOKEN)
    accounts.sign_in(db, BEN, TOKEN)
    _own(db, "sub-ana")
    _own(db, "sub-ben")

    client.cookies.set(accounts.COOKIE, ana)
    response = client.delete("/account")
    assert response.status_code == 200
    body = response.json()
    assert body["items"] == 1 and body["focus_sessions"] == 1 and body["decisions"] == 1
    assert body["google_access_revoked"] is True
    assert isolated == [TOKEN]

    for table in (AnnouncementRecord, ReconciliationDecision, FocusSession, SessionRecord):
        assert db.query(table).filter(table.user_id == "sub-ana").count() == 0
        assert db.query(table).filter(table.user_id == "sub-ben").count() == 1
    assert db.get(User, "sub-ana") is None and db.get(User, "sub-ben") is not None
    assert client.get("/profile").status_code == 401


def test_delete_still_erases_data_when_google_is_unreachable(client, db, monkeypatch):
    monkeypatch.setattr(google_auth, "revoke", lambda token: False)
    client.cookies.set(accounts.COOKIE, accounts.sign_in(db, ANA, TOKEN))
    body = client.delete("/account").json()
    assert body["google_access_revoked"] is False
    assert db.get(User, "sub-ana") is None


def test_delete_needs_sign_in(client):
    assert client.delete("/account").status_code == 401


def test_revoke_prefers_the_refresh_token(monkeypatch):
    sent = []
    monkeypatch.setattr(google_auth, "_post_form",
                        lambda url, token: sent.append(token) or type("R", (), {"status_code": 200})())
    assert REAL_REVOKE(TOKEN) is True
    assert sent == ["r"]
    assert REAL_REVOKE(None) is False
