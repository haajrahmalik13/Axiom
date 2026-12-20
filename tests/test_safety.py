"""Guarantees about what PETHS Bulletin can touch in a student's Google account."""

from types import SimpleNamespace
from urllib.parse import parse_qs, urlparse

from backend import accounts, google_auth, main

IDENTITY = {"openid", "https://www.googleapis.com/auth/userinfo.email",
            "https://www.googleapis.com/auth/userinfo.profile"}


def test_every_google_permission_is_read_only():
    # PETHS Bulletin must never be able to send mail or change Classroom or Calendar.
    for scope in google_auth.SCOPES:
        assert scope in IDENTITY or scope.endswith(".readonly"), scope


def test_sign_in_does_not_ask_for_gmail():
    assert google_auth.GMAIL_SCOPE not in google_auth.SIGN_IN_SCOPES
    assert set(google_auth.CALENDAR_SCOPES) <= set(google_auth.SIGN_IN_SCOPES)


def _scopes_in(url):
    return set(parse_qs(urlparse(url).query)["scope"][0].split())


def test_gmail_is_asked_for_only_when_the_student_turns_it_on(monkeypatch):
    monkeypatch.setattr(google_auth, "CLIENT_SECRETS_FILE", SimpleNamespace(exists=lambda: True))
    asked = []

    class Flow:
        code_verifier = "v"

        def authorization_url(self, **_):
            return "https://accounts.google.com/o?scope=" + "+".join(asked[-1]), "state"

    monkeypatch.setattr(google_auth, "_make_flow", lambda scopes=None, **_: asked.append(scopes) or Flow())
    plain, _ = google_auth.get_authorization_url()
    with_mail, _ = google_auth.get_authorization_url(with_gmail=True)
    assert google_auth.GMAIL_SCOPE not in _scopes_in(plain)
    assert google_auth.GMAIL_SCOPE in _scopes_in(with_mail)


def test_sync_reads_gmail_only_with_permission():
    without = SimpleNamespace(scopes=google_auth.SIGN_IN_SCOPES)
    with_mail = SimpleNamespace(scopes=google_auth.SCOPES)
    assert set(main.sync_sources(without)) == {"classroom"}
    assert set(main.sync_sources(with_mail)) == {"classroom", "gmail"}


def test_hosted_copy_without_an_invite_list_lets_nobody_in(monkeypatch):
    monkeypatch.delenv("AXIOM_ALLOWED_EMAILS", raising=False)
    monkeypatch.setattr(google_auth, "REDIRECT_URI", "https://axiom.example/auth/google/callback")
    assert accounts.invited("anyone@school.example") is False
    monkeypatch.setattr(google_auth, "REDIRECT_URI", "http://localhost:8000/auth/google/callback")
    assert accounts.invited("anyone@school.example") is True


def test_school_block_is_recognised():
    assert google_auth.blocked_by_school("admin_policy_enforced")
    assert google_auth.blocked_by_school("Access blocked: Axiom has not been approved by your organization")
    assert not google_auth.blocked_by_school("access_denied")
    assert not google_auth.blocked_by_school(None)


def test_school_block_at_sign_in_goes_back_with_a_clear_reason():
    from fastapi.testclient import TestClient
    response = TestClient(main.app).get("/auth/google/callback?error=admin_policy_enforced", follow_redirects=False)
    assert response.headers["location"].endswith("auth_error=school_blocked")


def test_data_folder_is_readable_only_by_this_account(tmp_path):
    from backend.database import lock_down

    folder = tmp_path / "database"
    folder.mkdir(mode=0o755)
    (folder / "axiom.db").write_text("saved messages")
    (folder / "axiom.db").chmod(0o644)

    lock_down(folder)

    assert folder.stat().st_mode & 0o777 == 0o700
    assert (folder / "axiom.db").stat().st_mode & 0o777 == 0o600
