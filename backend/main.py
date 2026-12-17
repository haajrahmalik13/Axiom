
import os
from typing import Literal
from urllib.parse import urlencode

from fastapi import FastAPI, Depends, HTTPException, Request
from fastapi.responses import RedirectResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from backend.database import Base, engine, get_db
from backend.models import AnnouncementRecord, ReconciliationDecision
from backend import reconcile
from backend.announcements import process_announcement
from backend import google_auth
from backend.sync import sync_all, reanalyze
from backend.ai_analysis import make_analyzer


Base.metadata.create_all(bind=engine)

app = FastAPI(title="Axiom AI")


# Pydantic validation models

class Announcement(BaseModel):
    id: str
    title: str
    content: str
    source: str
    date_posted: str


class PriorityUpdate(BaseModel):
    priority: Literal["low", "medium", "high"]


class StatusUpdate(BaseModel):
    status: Literal["open", "done", "dismissed"]


class ReconcileDecision(BaseModel):
    # apply: use the newer values; keep: keep the older values (both merge);
    # separate: they are different things, stop asking.
    action: Literal["apply", "keep", "separate"]


# Home endpoint

@app.get("/")
def home():
    return {"message": "Welcome to Axiom AI"}


# Retrieve and filter announcements

PRIORITY_ORDER = {"high": 0, "medium": 1, "low": 2, "expired": 3, "ignore": 4}


@app.get("/announcements")
def announcements(
    priority: str | None = None,
    source: str | None = None,
    include_noise: bool = False,
    db: Session = Depends(get_db)
):
    """Most urgent first. Noise (receipts, promos) is hidden unless asked for."""
    query = db.query(AnnouncementRecord)

    if priority is not None:
        query = query.filter(
            AnnouncementRecord.priority == priority
        )

    if source is not None:
        query = query.filter(
            AnnouncementRecord.source == source
        )

    items = [record.analysis for record in query.all()]
    if not include_noise and priority != "ignore":
        items = [i for i in items if i.get("priority") != "ignore"]

    items.sort(key=lambda i: i.get("date_posted") or "", reverse=True)
    items.sort(key=lambda i: PRIORITY_ORDER.get(i.get("priority"), 5))
    return items


# Google sign-in

@app.get("/auth/google/login")
def google_login():
    try:
        return RedirectResponse(google_auth.get_authorization_url())
    except FileNotFoundError as exc:
        raise HTTPException(status_code=500, detail=str(exc))


# Where the website runs; Google sign-in returns the user there.
FRONTEND_URL = os.getenv("AXIOM_FRONTEND_URL", "http://localhost:5173")


@app.get("/auth/google/callback")
def google_callback(request: Request, state: str | None = None, error: str | None = None):
    if error or not state:
        return _back_to_app(auth_error=error or "missing_state")
    try:
        google_auth.finish_authorization(str(request.url), state)
    except ValueError:
        return _back_to_app(auth_error="expired")
    return _back_to_app(connected="1")


def _back_to_app(**params):
    return RedirectResponse(f"{FRONTEND_URL}/?{urlencode(params)}")


@app.get("/auth/status")
def auth_status():
    return {"google_connected": google_auth.is_connected()}


@app.post("/auth/google/disconnect")
def google_disconnect():
    google_auth.disconnect()
    return {"message": "Google account disconnected"}


# Import from Classroom and Gmail

@app.post("/sync")
def sync(db: Session = Depends(get_db)):
    try:
        creds = google_auth.get_credentials()
    except google_auth.GoogleNotConnected as exc:
        raise HTTPException(
            status_code=401,
            detail=f"{exc} Visit /auth/google/login first."
        )
    analyzer, ai_off_reason = make_analyzer()
    summary = sync_all(db, creds, analyzer=analyzer)
    summary["ai"] = "on" if analyzer else ai_off_reason
    return summary


# Re-run AI analysis on stored items

@app.post("/reanalyze")
def reanalyze_items(everything: bool = False, db: Session = Depends(get_db)):
    """AI-analyze stored items that only have rule-based analysis (or all).

    Without AI credentials, re-runs the free rules (junk filter included).
    """
    analyzer, ai_off_reason = make_analyzer()
    summary = reanalyze(db, analyzer, everything=everything)
    summary["ai"] = "on" if analyzer else ai_off_reason
    return summary


# Calendar endpoint (placeholder)

@app.get("/calendar")
def calendar():
    return {"message": "Here is your calendar"}


# Profile endpoint (placeholder)

@app.get("/profile")
def profile():
    return {"name": "Haajrah"}


# Process and store an announcement

@app.post("/announcements", status_code=201)
def receive_announcement(
    data: Announcement,
    db: Session = Depends(get_db)
):
    announcement = data.model_dump()
    announcement["registration_deadline"] = None

    result = process_announcement(announcement)

    record = AnnouncementRecord(
        id=data.id,
        title=data.title,
        content=data.content,
        source=data.source,
        date_posted=data.date_posted,
        priority=result.get("priority"),
        analysis=result
    )

    db.add(record)

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Announcement could not be saved. Check for a duplicate ID."
        )

    db.refresh(record)

    return record.analysis


# Retrieve a specific announcement

@app.get("/announcements/{announcement_id}")
def get_announcement(
    announcement_id: str,
    db: Session = Depends(get_db)
):
    record = db.get(AnnouncementRecord, announcement_id)

    if record is None:
        raise HTTPException(
            status_code=404,
            detail="Announcement not found"
        )

    return record.analysis


# Delete an announcement

@app.delete("/announcements/{announcement_id}")
def delete_announcement(
    announcement_id: str,
    db: Session = Depends(get_db)
):
    record = db.get(AnnouncementRecord, announcement_id)

    if record is None:
        raise HTTPException(
            status_code=404,
            detail="Announcement not found"
        )

    db.delete(record)
    db.commit()

    return {"message": "Announcement deleted"}


# Update announcement priority

@app.patch("/announcements/{announcement_id}/priority")
def update_priority(
    announcement_id: str,
    data: PriorityUpdate,
    db: Session = Depends(get_db)
):
    record = db.get(AnnouncementRecord, announcement_id)

    if record is None:
        raise HTTPException(
            status_code=404,
            detail="Announcement not found"
        )

    record.priority = data.priority

    updated_analysis = dict(record.analysis)
    updated_analysis["priority"] = data.priority
    record.analysis = updated_analysis

    db.commit()
    db.refresh(record)

    return record.analysis


# Mark an item done or dismissed (kept through syncs and re-analysis)

@app.patch("/announcements/{announcement_id}/status")
def update_status(
    announcement_id: str,
    data: StatusUpdate,
    db: Session = Depends(get_db)
):
    record = db.get(AnnouncementRecord, announcement_id)

    if record is None:
        raise HTTPException(
            status_code=404,
            detail="Announcement not found"
        )

    record.analysis = {**record.analysis, "status": data.status}
    db.commit()
    db.refresh(record)

    return record.analysis


# Reconciliation: messages that describe the same thing

def _proposals(db):
    decided = {d.id for d in db.query(ReconciliationDecision.id).all()}
    items = [r.analysis for r in db.query(AnnouncementRecord).all() if r.analysis]
    return reconcile.find_proposals(items, decided=decided)


@app.get("/reconciliations")
def reconciliations(db: Session = Depends(get_db)):
    """Pairs of items that look like one responsibility, conflicts first."""
    return _proposals(db)


@app.post("/reconciliations/{proposal_id}")
def decide_reconciliation(
    proposal_id: str,
    data: ReconcileDecision,
    db: Session = Depends(get_db)
):
    proposal = next((p for p in _proposals(db) if p["id"] == proposal_id), None)
    if proposal is None:
        raise HTTPException(status_code=404, detail="Nothing to reconcile with that id")
    if data.action == "apply" and proposal["kind"] != "conflict":
        raise HTTPException(status_code=422, detail="Only a conflict has values to apply")

    older = db.get(AnnouncementRecord, proposal["older"]["item_id"])
    newer = db.get(AnnouncementRecord, proposal["newer"]["item_id"])
    undo = None
    if data.action != "separate":
        older.analysis, newer.analysis, undo = reconcile.merge(
            older.analysis, newer.analysis, proposal, data.action, proposal_id)
        older.priority = older.analysis.get("priority")

    db.add(ReconciliationDecision(
        id=proposal_id, action=data.action, older_id=older.id, newer_id=newer.id,
        decided_at=reconcile.now_iso(), undo=undo))
    db.commit()
    return {"decision": data.action, "older": older.analysis, "newer": newer.analysis}


@app.delete("/reconciliations/{proposal_id}")
def undo_reconciliation(
    proposal_id: str,
    db: Session = Depends(get_db)
):
    """Undo a decision: both items go back to exactly how they were."""
    decision = db.get(ReconciliationDecision, proposal_id)
    if decision is None:
        raise HTTPException(status_code=404, detail="No decision with that id")

    older = db.get(AnnouncementRecord, decision.older_id)
    newer = db.get(AnnouncementRecord, decision.newer_id)
    if decision.undo and older is not None and newer is not None:
        older.analysis, newer.analysis = reconcile.unmerge(
            older.analysis, newer.analysis, decision.undo, proposal_id)
        older.priority = older.analysis.get("priority")

    db.delete(decision)
    db.commit()
    return {"message": "Decision undone"}
