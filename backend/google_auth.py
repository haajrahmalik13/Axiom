"""Google OAuth: sign the user in and keep their access token.

Phase 1 is single-user and local: the OAuth client secret lives in
credentials.json and the user's token in token.json, both at the project
root and both gitignored. Multi-user storage comes later.
"""

import os
from pathlib import Path

from google.auth.exceptions import RefreshError
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import Flow

PROJECT_ROOT = Path(__file__).resolve().parent.parent
CLIENT_SECRETS_FILE = PROJECT_ROOT / "credentials.json"
TOKEN_FILE = PROJECT_ROOT / "token.json"

REDIRECT_URI = os.getenv(
    "AXIOM_REDIRECT_URI", "http://localhost:8000/auth/google/callback"
)

# Read-only access only: Axiom never changes anything in Classroom or Gmail.
SCOPES = [
    "https://www.googleapis.com/auth/classroom.courses.readonly",
    "https://www.googleapis.com/auth/classroom.announcements.readonly",
    "https://www.googleapis.com/auth/classroom.coursework.me.readonly",
    "https://www.googleapis.com/auth/gmail.readonly",
]

# Local development runs over plain http://localhost, which oauthlib refuses
# by default. Google may also return scopes in a different order than asked.
if REDIRECT_URI.startswith("http://localhost"):
    os.environ.setdefault("OAUTHLIB_INSECURE_TRANSPORT", "1")
os.environ.setdefault("OAUTHLIB_RELAX_TOKEN_SCOPE", "1")

# PKCE verifiers for sign-ins in progress, keyed by OAuth state.
_pending_verifiers: dict[str, str] = {}


class GoogleNotConnected(Exception):
    """Raised when there is no usable Google token."""


def _make_flow(state=None):
    if not CLIENT_SECRETS_FILE.exists():
        raise FileNotFoundError(
            f"Missing {CLIENT_SECRETS_FILE.name}: download the OAuth client "
            "JSON from Google Cloud Console and save it at the project root."
        )
    return Flow.from_client_secrets_file(
        str(CLIENT_SECRETS_FILE),
        scopes=SCOPES,
        redirect_uri=REDIRECT_URI,
        state=state,
    )


def get_authorization_url():
    """Return the Google consent-screen URL to send the user to."""
    flow = _make_flow()
    url, state = flow.authorization_url(
        access_type="offline",       # get a refresh token
        prompt="consent",            # always return the refresh token
        include_granted_scopes="true",
    )
    _pending_verifiers[state] = flow.code_verifier
    return url


def finish_authorization(authorization_response, state):
    """Exchange the callback URL for a token and save it."""
    if state not in _pending_verifiers:
        raise ValueError("Unknown or expired sign-in attempt. Start again.")

    flow = _make_flow(state=state)
    flow.code_verifier = _pending_verifiers.pop(state)
    flow.fetch_token(authorization_response=authorization_response)
    _save(flow.credentials)


def get_credentials():
    """Return valid credentials, refreshing them if they have expired."""
    if not TOKEN_FILE.exists():
        raise GoogleNotConnected("Google account not connected.")

    creds = Credentials.from_authorized_user_file(str(TOKEN_FILE), SCOPES)

    if creds.valid:
        return creds

    if creds.expired and creds.refresh_token:
        try:
            creds.refresh(Request())
        except RefreshError as exc:  # access revoked or token expired for good
            raise GoogleNotConnected(
                "Google access expired or was revoked. Sign in again."
            ) from exc
        _save(creds)
        return creds

    raise GoogleNotConnected("Google token is invalid. Sign in again.")


def is_connected():
    try:
        get_credentials()
        return True
    except Exception:
        return False


def disconnect():
    TOKEN_FILE.unlink(missing_ok=True)


def _save(creds):
    TOKEN_FILE.write_text(creds.to_json())
    TOKEN_FILE.chmod(0o600)
