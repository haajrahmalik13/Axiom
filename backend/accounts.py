"""Students, their sign-in sessions, and whose data is whose.

A session is a random value in an http-only cookie (scripts on the page
can't read it). The database keeps only its sha256 hash.
"""

import hashlib
import json
import os
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session

from backend import crypto, google_auth
from backend.database import UNCLAIMED, get_db
from backend.models import (AnnouncementRecord, FocusSession, ReconciliationDecision,
                            AIChoices, SessionRecord, StudyCard, StudyDay, User)

COOKIE = "axiom_session"
# Keep a signed-in browser session across the school year. Google refresh
# tokens are still stored separately and can be revoked by the user or Google.
# Deployments can choose a shorter lifetime with AXIOM_SESSION_DAYS.
SESSION_DAYS = int(os.getenv("AXIOM_SESSION_DAYS", "365"))


def invited(email: str) -> bool:
    """Is this Google account on the pilot's invite list?

    AXIOM_ALLOWED_EMAILS is a comma-separated list of addresses, or "@domain"
    entries for a whole domain. Unset means anyone may sign in on your own
    computer, and nobody once PETHS Bulletin is hosted: a hosted copy must list exactly
    who is allowed in.
    """
    raw = os.getenv("AXIOM_ALLOWED_EMAILS", "").strip()
    if not raw:
        return google_auth.REDIRECT_URI.startswith(("http://localhost", "http://127.0.0.1"))
    email = (email or "").strip().lower()
    for entry in (e.strip().lower() for e in raw.split(",")):
        if entry and (email == entry or (entry.startswith("@") and email.endswith(entry))):
            return True
    return False


def _now():
    return datetime.now(timezone.utc)


def _hash(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def sign_in(db: Session, identity: dict, token_json: str) -> str:
    """Create or update the student's account and start a session.

    Returns the cookie value. identity is Google's verified sub/email/name.
    The profile picture isn't kept: PETHS Bulletin shows an initial instead.
    """
    user = db.get(User, identity["sub"])
    now = _now().isoformat()
    if user is None:
        user = User(id=identity["sub"], email=identity["email"], created_at=now)
        db.add(user)
    user.email = identity["email"]
    user.name = identity.get("name")
    user.picture = None
    user.last_sign_in = now
    user.token = crypto.encrypt(_keep_refresh_token(user, token_json))

    cookie = secrets.token_urlsafe(32)
    db.add(SessionRecord(id=_hash(cookie), user_id=user.id, created_at=now,
                         expires_at=(_now() + timedelta(days=SESSION_DAYS)).isoformat()))
    db.commit()
    claim_legacy(db, user)
    return cookie


def _keep_refresh_token(user, token_json):
    """Google sometimes leaves the refresh token out on a repeat sign-in."""
    new = json.loads(token_json)
    if not new.get("refresh_token") and user.token:
        old = json.loads(crypto.decrypt(user.token) or "{}")
        if old.get("refresh_token"):
            new["refresh_token"] = old["refresh_token"]
    return json.dumps(new)


def sign_out(db: Session, cookie: str | None):
    if cookie:
        session = db.get(SessionRecord, _hash(cookie))
        if session:
            _cancel_pairing(db, session.user_id)
            db.delete(session)
        db.commit()


def _cancel_pairing(db, user_id):
    db.query(SessionRecord).filter(
        SessionRecord.user_id == user_id, SessionRecord.id.startswith("pair:")
    ).delete(synchronize_session=False)


def pairing_code(db: Session, user: User) -> str:
    """Single-use capability from a signed-in browser. Never valid as a cookie."""
    _cancel_pairing(db, user.id)
    code = secrets.token_urlsafe(24)
    now = _now()
    db.add(SessionRecord(id="pair:" + _hash(code), user_id=user.id, created_at=now.isoformat(),
                         expires_at=(now + timedelta(minutes=2)).isoformat()))
    db.commit()
    return code


def pair_device(db: Session, code: str) -> str:
    now = _now()
    grant_id = "pair:" + _hash(code)
    grant = db.get(SessionRecord, grant_id)
    user = db.get(User, grant.user_id) if grant else None
    if not user or not invited(user.email) or not db.query(SessionRecord).filter(
        SessionRecord.id == grant_id, SessionRecord.expires_at > now.isoformat()
    ).delete(synchronize_session=False):
        raise HTTPException(status_code=400, detail="Code expired or invalid. Get a new one in your browser.")
    cookie = secrets.token_urlsafe(32)
    db.add(SessionRecord(id=_hash(cookie), user_id=user.id, created_at=now.isoformat(),
                         expires_at=(now + timedelta(days=SESSION_DAYS)).isoformat()))
    db.commit()
    return cookie


def delete_account(db: Session, user: User) -> dict:
    """Erase everything PETHS Bulletin keeps for this student and cancel Google access.

    Rows go first, so a failed call to Google never leaves data behind.
    """
    token = crypto.decrypt(user.token) if user.token else None
    counts = {}
    for name, table in (("items", AnnouncementRecord), ("decisions", ReconciliationDecision),
                        ("focus_sessions", FocusSession), ("study_cards", StudyCard), ("study_days", StudyDay),
                        ("sessions", SessionRecord)):
        counts[name] = db.query(table).filter(table.user_id == user.id).delete()
    from backend import voice  # imported here: voice imports models, accounts is imported early
    db.query(AIChoices).filter_by(user_id=user.id).delete()
    counts["voice_posts"] = voice.forget(db, user.id)
    db.delete(user)
    db.commit()
    counts["google_access_revoked"] = google_auth.revoke(token)
    return counts


def current_user(request: Request, db: Session = Depends(get_db)) -> User:
    """FastAPI dependency: the signed-in student, or 401."""
    user = optional_user(request, db)
    if user is None:
        raise HTTPException(status_code=401, detail="Sign in with Google first.")
    return user


def optional_user(request: Request, db: Session) -> User | None:
    cookie = request.cookies.get(COOKIE)
    if not cookie:
        return None
    session = db.get(SessionRecord, _hash(cookie))
    if session is None:
        return None
    if session.expires_at < _now().isoformat():
        db.delete(session)
        db.commit()
        return None
    user = db.get(User, session.user_id)
    if user is None or not invited(user.email):  # removed from the pilot
        return None
    return user


def google_credentials(db: Session, user: User):
    """The student's Google credentials, refreshed and re-saved if needed."""
    stored = crypto.decrypt(user.token) if user.token else None
    creds, refreshed = google_auth.credentials_from_json(stored)
    if refreshed:
        user.token = crypto.encrypt(refreshed)
        db.commit()
    return creds


def claim_legacy(db: Session, user: User) -> int:
    """Give data saved before multi-user sign-in to the account it came from.

    Only the Google account that token.json belongs to can claim it, so a
    classmate signing in on the same computer never sees it.
    """
    owned = (AnnouncementRecord, ReconciliationDecision)
    if not any(db.query(t).filter(t.user_id == UNCLAIMED).first() for t in owned):
        return 0
    email = google_auth.legacy_account_email()
    if not email or email.lower() != user.email.lower():
        return 0
    moved = 0
    for table in owned:
        moved += db.query(table).filter(table.user_id == UNCLAIMED).update(
            {table.user_id: user.id})
    db.commit()
    google_auth.forget_legacy_token()
    return moved
