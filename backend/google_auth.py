"""Google OAuth: sign students in and keep each one's access token.

The OAuth client secret lives in credentials.json at the project root
(gitignored). Each student's token is stored encrypted on their row in the
users table (see accounts.py). token.json is only read once, to hand data
saved before multi-user sign-in to its owner.
"""

import json
import os
import time
from pathlib import Path

from google.auth.exceptions import RefreshError
from google.auth.transport.requests import Request
from google.oauth2 import id_token
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import Flow
from googleapiclient.discovery import build

PROJECT_ROOT = Path(__file__).resolve().parent.parent
CLIENT_SECRETS_FILE = PROJECT_ROOT / "credentials.json"
LEGACY_TOKEN_FILE = PROJECT_ROOT / "token.json"

REDIRECT_URI = os.getenv(
    "AXIOM_REDIRECT_URI", "http://localhost:8000/auth/google/callback"
)

# Who you are (openid, email, profile), plus read-only access: PETHS Bulletin never
# changes anything in Classroom or Gmail.
SCOPES = [
    "openid",
    "https://www.googleapis.com/auth/userinfo.email",
    "https://www.googleapis.com/auth/userinfo.profile",
    "https://www.googleapis.com/auth/classroom.courses.readonly",
    "https://www.googleapis.com/auth/classroom.announcements.readonly",
    "https://www.googleapis.com/auth/classroom.coursework.me.readonly",
    "https://www.googleapis.com/auth/gmail.readonly",
] + [
    # Google Calendar, read-only: the list of your calendars and their events.
    "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
    "https://www.googleapis.com/auth/calendar.events.readonly",
]
CALENDAR_SCOPES = SCOPES[-2:]
GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly"
# Google's Gmail permission covers a whole inbox, so it isn't asked for at
# sign-in. A student turns school email on separately, in their account.
SIGN_IN_SCOPES = [s for s in SCOPES if s != GMAIL_SCOPE]

# Errors Google gives when a school's Workspace admin hasn't approved an app.
_SCHOOL_BLOCK_SIGNS = ("admin_policy_enforced", "restricted by your administrator",
                       "has not been approved by your organization", "blocked by your administrator")


def blocked_by_school(message) -> bool:
    """Is this Google error the school's admin blocking PETHS Bulletin?"""
    text = str(message or "").lower()
    return any(sign.lower() in text for sign in _SCHOOL_BLOCK_SIGNS)


def has_scopes(creds, wanted) -> bool:
    """Did the student grant these? (Google lets them untick boxes.)"""
    return set(wanted) <= set(getattr(creds, "scopes", None) or [])

# Local development runs over plain http://localhost, which oauthlib refuses
# by default. Google may also return scopes in a different order than asked.
if REDIRECT_URI.startswith("http://localhost"):
    os.environ.setdefault("OAUTHLIB_INSECURE_TRANSPORT", "1")
os.environ.setdefault("OAUTHLIB_RELAX_TOKEN_SCOPE", "1")

# Sign-ins in progress: OAuth state -> (PKCE verifier, when it started).
_pending: dict[str, tuple[str, float]] = {}
PENDING_SECONDS = 600


class GoogleNotConnected(Exception):
    """Raised when there is no usable Google token."""


def _make_flow(state=None, scopes=None):
    if not CLIENT_SECRETS_FILE.exists():
        raise FileNotFoundError(
            f"Missing {CLIENT_SECRETS_FILE.name}: download the OAuth client "
            "JSON from Google Cloud Console and save it at the project root."
        )
    return Flow.from_client_secrets_file(
        str(CLIENT_SECRETS_FILE),
        scopes=scopes or SIGN_IN_SCOPES,
        redirect_uri=REDIRECT_URI,
        state=state,
    )


def get_authorization_url(with_gmail=False):
    """Return (consent-screen URL, state). The caller ties state to the browser.

    with_gmail also asks to read school email. Permissions granted before are
    kept (include_granted_scopes), so turning Gmail on doesn't lose Classroom.
    """
    flow = _make_flow(scopes=SIGN_IN_SCOPES + [GMAIL_SCOPE] if with_gmail else SIGN_IN_SCOPES)
    url, state = flow.authorization_url(
        access_type="offline",             # get a refresh token
        # Google shows consent the first time, or when these scopes are new.
        # Do not force it on every reconnect.
        prompt="select_account",
        include_granted_scopes="true",
    )
    now = time.time()
    for old in [s for s, (_, t) in _pending.items() if now - t > PENDING_SECONDS]:
        del _pending[old]
    _pending[state] = (flow.code_verifier, now)
    return url, state


def finish_authorization(authorization_response, state):
    """Exchange the callback URL for a token.

    Returns (credentials, identity) where identity is Google's verified
    {"sub", "email", "name", "picture"} for the account that signed in.
    """
    verifier, _ = _pending.pop(state, (None, 0))
    if verifier is None:
        raise ValueError("Unknown or expired sign-in attempt. Start again.")

    flow = _make_flow(state=state)
    flow.code_verifier = verifier
    flow.fetch_token(authorization_response=authorization_response)
    creds = _with_granted_scopes(flow.credentials, flow.oauth2session.token.get("scope"))
    # The ID token is signed by Google; checking it proves who signed in.
    claims = id_token.verify_oauth2_token(
        creds.id_token, Request(), creds.client_id, clock_skew_in_seconds=10)
    identity = {k: claims.get(k) for k in ("sub", "email", "name", "picture")}
    return creds, identity


def _with_granted_scopes(creds, granted):
    """Keep what Google actually granted, not what PETHS Bulletin asked for.

    Refreshing a token asks for its scopes again, and asking for one the
    student unticked fails, which would sign them out of everything.
    """
    if isinstance(granted, str):
        granted = granted.split()
    if not granted:
        return creds
    info = json.loads(creds.to_json())
    info["scopes"] = sorted(set(granted))
    try:
        return Credentials.from_authorized_user_info(info)
    except ValueError:  # no refresh token in this response: keep Google's object
        return creds


def credentials_from_json(token_json):
    """Usable credentials from a stored token, refreshed if needed.

    Returns (credentials, refreshed_json or None). Raises GoogleNotConnected.
    """
    if not token_json:
        raise GoogleNotConnected("Google account not connected.")
    # The token's own scopes (granted at its sign-in), so a token from before
    # a new permission was added still refreshes.
    info = json.loads(token_json)
    creds = Credentials.from_authorized_user_info(info, None if info.get("scopes") else SCOPES)
    if creds.valid:
        return creds, None
    if creds.expired and creds.refresh_token:
        try:
            creds.refresh(Request())
        except RefreshError as exc:  # access revoked or token expired for good
            raise GoogleNotConnected(
                "Google access expired or was revoked. Sign in again."
            ) from exc
        return creds, creds.to_json()
    raise GoogleNotConnected("Google token is invalid. Sign in again.")


REVOKE_URL = "https://oauth2.googleapis.com/revoke"


def revoke(token_json) -> bool:
    """Ask Google to cancel PETHS Bulletin's access. Best effort: True if Google agreed.

    Revoking the refresh token also ends every access token made from it, and
    removes PETHS Bulletin from the student's "Third-party apps" list in their Google account.
    """
    if not token_json:
        return False
    data = json.loads(token_json)
    token = data.get("refresh_token") or data.get("token")
    if not token:
        return False
    try:
        response = _post_form(REVOKE_URL, token)
    except Exception:  # offline or Google down: the data is still deleted
        return False
    return response.status_code == 200


def _post_form(url, token):
    import requests
    return requests.post(url, data={"token": token}, timeout=10,
                         headers={"content-type": "application/x-www-form-urlencoded"})


def legacy_account_email():
    """Email of the account token.json belongs to, or None.

    Used once, to give data saved before multi-user sign-in to its owner.
    """
    if not LEGACY_TOKEN_FILE.exists():
        return None
    try:
        creds, _ = credentials_from_json(LEGACY_TOKEN_FILE.read_text())
        gmail = build("gmail", "v1", credentials=creds, cache_discovery=False)
        return gmail.users().getProfile(userId="me").execute().get("emailAddress")
    except Exception:
        return None


def forget_legacy_token():
    LEGACY_TOKEN_FILE.unlink(missing_ok=True)
