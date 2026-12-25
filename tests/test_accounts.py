"""Sign-in, sessions, and keeping each student's data to themselves."""

import json
from datetime import date

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend import accounts, crypto, google_auth, main
from backend.database import Base, UNCLAIMED, get_db, prepare
from backend.models import AnnouncementRecord, ReconciliationDecision, SessionRecord, User

TOKEN = json.dumps({"token": "t", "refresh_token": "r", "client_id": "c", "client_secret": "s"})
ANA = {"sub": "sub-ana", "email": "ana@example.com", "name": "Ana Lopez", "picture": None}
BEN = {"sub": "sub-ben", "email": "ben@example.com", "name": "Ben Ito", "picture": None}


@pytest.fixture(autouse=True)
def no_legacy(monkeypatch, tmp_path):
    monkeypatch.setattr(google_auth, "legacy_account_email", lambda: None)
    monkeypatch.setattr(crypto, "KEY_FILE", tmp_path / "secret.key")
    monkeypatch.delenv("AXIOM_SECRET_KEY", raising=False)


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


def _store(db, owner, item_id, title="Lab report"):
    analysis = {"id": item_id, "title": title, "content": "x", "source": "classroom",
                "date_posted": "2026-12-16", "priority": "medium"}
    db.add(AnnouncementRecord(user_id=owner, id=item_id, title=title, content="x",
                              source="classroom", date_posted="2026-12-16",
                              priority="medium", analysis=analysis))
    db.commit()


def _as(client, cookie):
    client.cookies.set(accounts.COOKIE, cookie)
    return client


# ---------- sessions ----------

def test_everything_needs_sign_in(client):
    for method, path in [("get", "/ai/status"), ("get", "/announcements"), ("post", "/sync"), ("get", "/reconciliations"),
                         ("get", "/profile"), ("patch", "/announcements/a/status")]:
        assert getattr(client, method)(path).status_code in (401, 422), path
    assert client.get("/announcements").status_code == 401
    assert client.get("/auth/status").json() == {"signed_in": False, "google_connected": False}


def test_every_endpoint_needs_sign_in_unless_listed(client):
    """A new endpoint is private by default: anything public has to be named here."""
    public = {("GET", "/"), ("GET", "/auth/google/login"), ("GET", "/auth/google/callback"),
              ("GET", "/auth/status"), ("POST", "/auth/signout"), ("POST", "/auth/device/connect")}

    def needs(dependant):
        return any(d.call is accounts.current_user or needs(d) for d in dependant.dependencies)

    checked = 0
    for route in main.app.routes:
        if not hasattr(route, "dependant"):  # the framework's own /docs pages
            continue
        for method in route.methods:
            if (method, route.path) not in public:
                assert needs(route.dependant), f"{method} {route.path} has no sign-in check"
                checked += 1
    assert checked > 35


def test_deleting_an_account_forgets_its_ai_choices(db):
    from backend.models import AIChoices
    db.add_all([User(id=i, email=i + "@example.com", created_at="2026-12-01") for i in ("ana", "ben")])
    db.add_all([AIChoices(user_id=i, study=1, sync=1, moderation=1) for i in ("ana", "ben")])
    db.commit()
    accounts.delete_account(db, db.get(User, "ana"))
    assert db.get(AIChoices, "ana") is None
    assert db.get(AIChoices, "ben").study == 1


def test_the_encryption_key_is_private_from_the_start(tmp_path, monkeypatch):
    monkeypatch.setattr(crypto, "KEY_FILE", tmp_path / "fresh" / "secret.key")
    assert crypto.decrypt(crypto.encrypt("token")) == "token"
    assert crypto.KEY_FILE.stat().st_mode & 0o777 == 0o600


def test_sign_in_creates_account_and_session(client, db, monkeypatch):
    monkeypatch.setattr(google_auth, "credentials_from_json", lambda t: (object(), None))
    cookie = accounts.sign_in(db, ANA, TOKEN)
    status = _as(client, cookie).get("/auth/status").json()
    assert status["signed_in"] and status["google_connected"]
    assert status["user"]["email"] == "ana@example.com"
    assert client.get("/profile").json() == {"name": "Ana"}


def test_only_a_hash_of_the_cookie_and_an_encrypted_token_are_stored(db):
    cookie = accounts.sign_in(db, ANA, TOKEN)
    assert db.get(SessionRecord, cookie) is None
    assert db.query(SessionRecord).one().id != cookie
    stored = db.get(User, "sub-ana").token
    assert "refresh_token" not in stored
    assert json.loads(crypto.decrypt(stored))["refresh_token"] == "r"


def test_repeat_sign_in_keeps_the_refresh_token(db):
    accounts.sign_in(db, ANA, TOKEN)
    accounts.sign_in(db, ANA, json.dumps({"token": "t2", "client_id": "c", "client_secret": "s"}))
    saved = json.loads(crypto.decrypt(db.get(User, "sub-ana").token))
    assert saved["token"] == "t2" and saved["refresh_token"] == "r"


def test_pairing_is_authenticated_one_time_and_creates_an_independent_session(client, db):
    headers = {"X-Axiom-Device": "pair"}
    assert client.post("/auth/device/code", headers=headers).status_code == 401
    original = accounts.sign_in(db, ANA, TOKEN)
    _as(client, original)
    assert client.post("/auth/device/code").status_code == 422
    result = client.post("/auth/device/code", headers=headers)
    assert result.headers["cache-control"] == "no-store"
    code = result.json()["code"]
    client.cookies.clear()
    _as(client, code)
    assert client.get("/profile").status_code == 401
    client.cookies.clear()
    assert client.post("/auth/device/connect", json={"code": code}).status_code == 422
    paired = client.post("/auth/device/connect", headers=headers, json={"code": code})
    assert paired.status_code == 200 and "HttpOnly" in paired.headers["set-cookie"]
    assert client.cookies.get(accounts.COOKIE) != original
    assert client.get("/profile").json()["name"] == "Ana"
    assert client.post("/auth/device/connect", headers=headers, json={"code": code}).status_code == 400
    client.post("/auth/signout")
    _as(client, original)
    assert client.get("/profile").json()["name"] == "Ana"


def test_pairing_expires_and_signout_cancels_unused_codes(client, db, monkeypatch):
    from datetime import timedelta
    headers = {"X-Axiom-Device": "pair"}
    _as(client, accounts.sign_in(db, ANA, TOKEN))
    def issue():
        return client.post("/auth/device/code", headers=headers).json()["code"]

    def rejected(code):
        assert client.post("/auth/device/connect", json={"code": code}, headers=headers).status_code == 400

    first, second = issue(), issue()
    rejected(first)
    later = accounts._now() + timedelta(seconds=121)
    monkeypatch.setattr(accounts, "_now", lambda: later)
    rejected(second)
    last = issue()
    client.post("/auth/signout")
    rejected(last)


def test_sign_out_ends_the_session(client, db):
    _as(client, accounts.sign_in(db, ANA, TOKEN))
    assert client.get("/announcements").status_code == 200
    client.post("/auth/signout")
    assert db.query(SessionRecord).count() == 0
    client.cookies.set(accounts.COOKIE, "anything")
    assert client.get("/announcements").status_code == 401


def test_expired_session_is_refused(client, db):
    cookie = accounts.sign_in(db, ANA, TOKEN)
    db.query(SessionRecord).update({SessionRecord.expires_at: "2000-01-01T00:00:00+00:00"})
    db.commit()
    assert _as(client, cookie).get("/announcements").status_code == 401
    assert db.query(SessionRecord).count() == 0


def test_tampered_token_reads_as_not_connected(db):
    assert crypto.decrypt("not-a-real-token") is None


# ---------- keeping data apart ----------

def test_students_only_see_their_own_items(client, db):
    ana, ben = accounts.sign_in(db, ANA, TOKEN), accounts.sign_in(db, BEN, TOKEN)
    _store(db, "sub-ana", "shared-post", "Ana's copy")
    _store(db, "sub-ben", "shared-post", "Ben's copy")   # same Classroom post id
    _store(db, "sub-ben", "ben-only")

    assert [i["title"] for i in _as(client, ana).get("/announcements").json()] == ["Ana's copy"]
    assert client.get("/announcements/ben-only").status_code == 404
    assert client.patch("/announcements/ben-only/status", json={"status": "done"}).status_code == 404
    assert client.delete("/announcements/ben-only").status_code == 404

    client.patch("/announcements/shared-post/status", json={"status": "done"})
    assert db.get(AnnouncementRecord, ("sub-ben", "shared-post")).analysis.get("status") is None
    assert len(_as(client, ben).get("/announcements").json()) == 2


def test_updates_decisions_are_per_student(client, db, monkeypatch):
    from backend import reconcile
    monkeypatch.setattr(reconcile, "today", lambda: date(2026, 12, 16))
    ana, ben = accounts.sign_in(db, ANA, TOKEN), accounts.sign_in(db, BEN, TOKEN)
    for owner in ("sub-ana", "sub-ben"):
        for item_id, posted, deadline, content in [
            ("lab", "2026-12-10", "2026-12-18", "Physics lab report due Friday Dec 18."),
            ("ext", "2026-12-15", "2026-12-21", "Physics lab report extended to Monday Dec 21."),
        ]:
            analysis = {"id": item_id, "title": "Physics lab report", "content": content,
                        "source": "classroom", "course": "Physics", "date_posted": posted,
                        "deadline": deadline, "priority": "high", "category": "academic"}
            db.add(AnnouncementRecord(user_id=owner, id=item_id, title=analysis["title"],
                                      content=content, source="classroom", date_posted=posted,
                                      priority="high", analysis=analysis))
    db.commit()

    [p] = _as(client, ana).get("/reconciliations").json()
    client.post(f"/reconciliations/{p['id']}", json={"action": "apply"})
    assert client.get("/reconciliations").json() == []
    assert db.query(ReconciliationDecision).one().user_id == "sub-ana"
    assert len(_as(client, ben).get("/reconciliations").json()) == 1
    assert client.delete(f"/reconciliations/{p['id']}").status_code == 404


# ---------- data saved before sign-in existed ----------

def test_old_database_is_upgraded_and_rows_start_unclaimed():
    engine = create_engine("sqlite://", poolclass=StaticPool)
    with engine.begin() as conn:
        conn.execute(text("CREATE TABLE announcements (id VARCHAR PRIMARY KEY, title VARCHAR NOT NULL, "
                          "content VARCHAR NOT NULL, source VARCHAR NOT NULL, date_posted VARCHAR NOT NULL, "
                          "priority VARCHAR, analysis JSON)"))
        conn.execute(text("INSERT INTO announcements VALUES ('a', 't', 'c', 'gmail', '2026-12-16', 'low', '{}')"))
    prepare(engine)
    prepare(engine)  # running again changes nothing
    assert "user_id" in {c["name"] for c in inspect(engine).get_columns("announcements")}
    with engine.connect() as conn:
        assert conn.execute(text("SELECT user_id, id FROM announcements")).all() == [(UNCLAIMED, "a")]
    assert inspect(engine).has_table("users")


def test_old_data_goes_only_to_the_account_it_came_from(db, monkeypatch):
    _store(db, UNCLAIMED, "old")
    forgotten = []
    monkeypatch.setattr(google_auth, "legacy_account_email", lambda: "ana@example.com")
    monkeypatch.setattr(google_auth, "forget_legacy_token", lambda: forgotten.append(True))

    accounts.sign_in(db, BEN, TOKEN)
    assert db.get(AnnouncementRecord, (UNCLAIMED, "old")) is not None

    accounts.sign_in(db, ANA, TOKEN)
    assert db.get(AnnouncementRecord, ("sub-ana", "old")) is not None
    assert forgotten == [True]


# ---------- the Google callback ----------

def test_callback_signs_in_and_sets_the_cookie(client, db, monkeypatch):
    creds = type("C", (), {"to_json": lambda self: TOKEN})()
    monkeypatch.setattr(google_auth, "finish_authorization", lambda url, state: (creds, ANA))
    client.cookies.set(main.STATE_COOKIE, "s")
    response = client.get("/auth/google/callback?state=s&code=c")
    assert response.headers["location"] == f"{main.FRONTEND_URL}/?connected=1"
    assert accounts.COOKIE in response.cookies
    assert f"Max-Age={accounts.SESSION_DAYS * 86400}" in response.headers["set-cookie"]
    assert db.get(User, "sub-ana") is not None


def test_callback_refuses_a_sign_in_this_browser_did_not_start(client, db, monkeypatch):
    monkeypatch.setattr(google_auth, "finish_authorization",
                        lambda url, state: pytest.fail("should not exchange the code"))
    response = client.get("/auth/google/callback?state=s&code=c")
    assert response.headers["location"] == f"{main.FRONTEND_URL}/?auth_error=expired"
    assert db.query(User).count() == 0
