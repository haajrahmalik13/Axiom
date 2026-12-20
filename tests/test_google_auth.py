"""Google OAuth should ask for consent when needed, then stay quiet on reuse."""

from backend import google_auth


def test_authorization_does_not_force_consent_every_time(monkeypatch):
    asked = {}

    class Flow:
        code_verifier = "verifier"

        def authorization_url(self, **kwargs):
            asked.update(kwargs)
            return "https://accounts.google.test/auth", "state"

    monkeypatch.setattr(google_auth, "_make_flow", lambda **_: Flow())
    url, state = google_auth.get_authorization_url()

    assert url.endswith("auth") and state == "state"
    assert asked["prompt"] == "select_account"
    assert asked["access_type"] == "offline"
    assert asked["include_granted_scopes"] == "true"
