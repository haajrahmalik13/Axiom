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
                            SessionRecord, StudyCard, StudyDay, User)

COOKIE = "axiom_session"
SESSION_DAYS = 30


def invited(email: str) -> bool:
    """Is this Google account on the pilot's invite list?

    AXIOM_ALLOWED_EMAILS is a comma-separated list of addresses, or "@domain"
    entries for a whole domain. Unset means anyone may sign in, which is fine
    on your own computer but not on a hosted pilot.
    """
    raw = os.getenv("AXIOM_ALLOWED_EMAILS", "").strip()
    if not raw:
        return True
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

    Returns the cookie value. identity is Google's verified sub/email/name/picture.
    """
    user = db.get(User, identity["sub"])
    now = _now().isoformat()
    if user is None:
        user = User(id=identity["sub"], email=identity["email"], created_at=now)
        db.add(user)
    user.email = identity["email"]
    user.name = identity.get("name")
    user.picture = identity.get("picture")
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
        db.query(SessionRecord).filter(SessionRecord.id == _hash(cookie)).delete()
        db.commit()


def delete_account(db: Session, user: User) -> dict:
    """Erase everything Axiom keeps for this student and cancel Google access.

    Rows go first, so a failed call to Google never leaves data behind.
    """
    token = crypto.decrypt(user.token) if user.token else None
    counts = {}
    for name, table in (("items", AnnouncementRecord), ("decisions", ReconciliationDecision),
                        ("focus_sessions", FocusSession), ("study_cards", StudyCard), ("study_days", StudyDay),
                        ("sessions", SessionRecord)):
        counts[name] = db.query(table).filter(table.user_id == user.id).delete()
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
