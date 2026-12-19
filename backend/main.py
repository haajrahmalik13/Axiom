
import os
from datetime import date
from typing import Literal
from urllib.parse import urlencode

from fastapi import FastAPI, Depends, HTTPException, Request
from fastapi.responses import JSONResponse, RedirectResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from backend.database import engine, get_db, prepare
from backend.models import AnnouncementRecord, ReconciliationDecision, User
from backend import reconcile
from backend.announcements import process_announcement
from backend import accounts, cards, focus, google_auth, school_feed, study, tasks
from backend import google_calendar as google_calendar_api
from backend.accounts import current_user
from backend.sync import sync_all, reanalyze
from backend.ai_analysis import make_analyzer


prepare(engine)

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
    # The student's local date, so "done today" means their today. For the weekly recap.
    day: date | None = None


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
    user: User = Depends(current_user),
    db: Session = Depends(get_db)
):
    """Most urgent first. Noise (receipts, promos) is hidden unless asked for."""
    query = db.query(AnnouncementRecord).filter(AnnouncementRecord.user_id == user.id)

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

# Where the website runs; Google sign-in returns the user there.
FRONTEND_URL = os.getenv("AXIOM_FRONTEND_URL", "http://localhost:5173")
# Cookies only travel over https once the site is hosted.
SECURE_COOKIES = FRONTEND_URL.startswith("https://")
STATE_COOKIE = "axiom_oauth_state"


@app.get("/auth/google/login")
def google_login():
    try:
        url, state = google_auth.get_authorization_url()
    except FileNotFoundError as exc:
        raise HTTPException(status_code=500, detail=str(exc))
    response = RedirectResponse(url)
    # Remember which sign-in this browser started. The callback checks it, so
    # nobody can finish a sign-in they started on someone else's computer.
    response.set_cookie(STATE_COOKIE, state, max_age=google_auth.PENDING_SECONDS,
                        httponly=True, samesite="lax", secure=SECURE_COOKIES)
    return response


@app.get("/auth/google/callback")
def google_callback(request: Request, state: str | None = None, error: str | None = None,
                    db: Session = Depends(get_db)):
    if error or not state:
        return _back_to_app(auth_error=error or "missing_state")
    if request.cookies.get(STATE_COOKIE) != state:
        return _back_to_app(auth_error="expired")
    try:
        creds, identity = google_auth.finish_authorization(str(request.url), state)
    except ValueError:
        return _back_to_app(auth_error="expired")
    if not accounts.invited(identity.get("email")):
        google_auth.revoke(creds.to_json())  # keep nothing from someone not invited
        return _back_to_app(auth_error="not_invited")
    cookie = accounts.sign_in(db, identity, creds.to_json())
    response = _back_to_app(connected="1")
    response.delete_cookie(STATE_COOKIE)
    response.set_cookie(accounts.COOKIE, cookie, max_age=accounts.SESSION_DAYS * 86400,
                        httponly=True, samesite="lax", secure=SECURE_COOKIES)
    return response


def _back_to_app(**params):
    return RedirectResponse(f"{FRONTEND_URL}/?{urlencode(params)}")


@app.get("/auth/status")
def auth_status(request: Request, db: Session = Depends(get_db)):
    user = accounts.optional_user(request, db)
    if user is None:
        return {"signed_in": False, "google_connected": False}
    try:
        accounts.google_credentials(db, user)
        connected = True
    except google_auth.GoogleNotConnected:
        connected = False
    return {"signed_in": True, "google_connected": connected,
            "user": {"name": user.name, "email": user.email, "picture": user.picture}}


@app.post("/auth/signout")
def sign_out(request: Request, db: Session = Depends(get_db)):
    accounts.sign_out(db, request.cookies.get(accounts.COOKIE))
    response = JSONResponse({"message": "Signed out"})
    response.delete_cookie(accounts.COOKIE)
    return response


@app.delete("/account")
def delete_account(user: User = Depends(accounts.current_user), db: Session = Depends(get_db)):
    """Delete my data: every item, task, focus session, decision and sign-in."""
    counts = accounts.delete_account(db, user)
    response = JSONResponse({"message": "Your Axiom data is deleted.", **counts})
    response.delete_cookie(accounts.COOKIE)
    return response


# Import from Classroom and Gmail

@app.post("/sync")
def sync(user: User = Depends(current_user), db: Session = Depends(get_db)):
    try:
        creds = accounts.google_credentials(db, user)
    except google_auth.GoogleNotConnected as exc:
        raise HTTPException(status_code=401, detail=f"{exc} Sign in with Google again.")
    analyzer, ai_off_reason = make_analyzer()
    summary = sync_all(db, creds, user_id=user.id, analyzer=analyzer)
    summary["ai"] = "on" if analyzer else ai_off_reason
    return summary


# Re-run AI analysis on stored items

@app.post("/reanalyze")
def reanalyze_items(everything: bool = False, user: User = Depends(current_user),
                    db: Session = Depends(get_db)):
    """AI-analyze stored items that only have rule-based analysis (or all).

    Without AI credentials, re-runs the free rules (junk filter included).
    """
    analyzer, ai_off_reason = make_analyzer()
    summary = reanalyze(db, analyzer, user_id=user.id, everything=everything)
    summary["ai"] = "on" if analyzer else ai_off_reason
    return summary


# Google Calendar: read live for the days on screen, never stored

@app.get("/google-calendar")
def google_calendar(start: date, end: date, offset: int = 0,
                    user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Events from the student's own calendars between two local days.

    offset is the browser's UTC offset in minutes (Toronto in winter: -300).
    status says why there are no events: needs_permission (sign in again and
    allow Calendar), api_disabled (switch the API on in Google Cloud) or
    not_connected.
    """
    if not -840 <= offset <= 840:
        raise HTTPException(status_code=422, detail="offset must be minutes from UTC.")
    try:
        creds = accounts.google_credentials(db, user)
    except google_auth.GoogleNotConnected:
        return {"status": "not_connected", "calendars": [], "events": []}
    courses = {r.analysis.get("course") for r in db.query(AnnouncementRecord)
               .filter(AnnouncementRecord.user_id == user.id, AnnouncementRecord.source == "classroom")
               if isinstance(r.analysis, dict)}
    try:
        time_min, time_max = google_calendar_api.day_window(start, end, offset)
        found = google_calendar_api.events(creds, time_min, time_max, course_names=courses)
    except google_calendar_api.CalendarUnavailable as exc:
        return {"status": exc.reason, "calendars": [], "events": []}
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    return {"status": "ok", **found}


# Profile endpoint (placeholder)

@app.get("/profile")
def profile(user: User = Depends(current_user)):
    """First name for greetings, from the Google account."""
    return {"name": (user.name or "").split(" ")[0] or None}


# Process and store an announcement

@app.post("/announcements", status_code=201)
def receive_announcement(
    data: Announcement,
    user: User = Depends(current_user),
    db: Session = Depends(get_db)
):
    announcement = data.model_dump()
    announcement["registration_deadline"] = None

    result = process_announcement(announcement)

    record = AnnouncementRecord(
        user_id=user.id,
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
    user: User = Depends(current_user),
    db: Session = Depends(get_db)
):
    record = db.get(AnnouncementRecord, (user.id, announcement_id))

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
    user: User = Depends(current_user),
    db: Session = Depends(get_db)
):
    record = db.get(AnnouncementRecord, (user.id, announcement_id))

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
    user: User = Depends(current_user),
    db: Session = Depends(get_db)
):
    record = db.get(AnnouncementRecord, (user.id, announcement_id))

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
    user: User = Depends(current_user),
    db: Session = Depends(get_db)
):
    record = db.get(AnnouncementRecord, (user.id, announcement_id))

    if record is None:
        raise HTTPException(
            status_code=404,
            detail="Announcement not found"
        )

    analysis = {**record.analysis, "status": data.status}
    analysis.pop("done_on", None)
    if data.status == "done":
        analysis["done_on"] = (data.day or date.today()).isoformat()
    record.analysis = analysis
    db.commit()
    db.refresh(record)

    return record.analysis


# The student's own tasks and events

def _own_task(db, user, task_id):
    record = db.get(AnnouncementRecord, (user.id, task_id))
    if record is None or record.source != tasks.SOURCE:
        raise HTTPException(status_code=404, detail="No task of yours with that id")
    return record


@app.post("/tasks", status_code=201)
def add_task(data: tasks.TaskIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    item_id = tasks.new_id()
    result = tasks.analysis(data, item_id, posted=reconcile.today().isoformat())
    db.add(AnnouncementRecord(user_id=user.id, id=item_id, title=result["title"], content=result["content"],
                              source=tasks.SOURCE, date_posted=result["date_posted"],
                              priority=result["priority"], analysis=result))
    db.commit()
    return result


@app.put("/tasks/{task_id}")
def edit_task(task_id: str, data: tasks.TaskIn, user: User = Depends(current_user),
              db: Session = Depends(get_db)):
    record = _own_task(db, user, task_id)
    record.analysis = tasks.analysis(data, task_id, posted=record.date_posted, keep=record.analysis)
    record.title, record.content = record.analysis["title"], record.analysis["content"]
    db.commit()
    return record.analysis


# Study Hub flashcards

def _own_card(db, user, card_id):
    card = cards.get(db, user.id, card_id)
    if card is None:
        raise HTTPException(status_code=404, detail="No card of yours with that id")
    return card


@app.get("/study/activity")
def study_activity(since: date, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Cards answered per day from a date on, for the streak and daily goal."""
    return cards.activity(db, user.id, since)


@app.get("/study/cards")
def study_cards(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return cards.list_cards(db, user.id)


@app.post("/study/cards", status_code=201)
def add_study_cards(data: cards.NewCards, user: User = Depends(current_user), db: Session = Depends(get_db)):
    try:
        return cards.add(db, user.id, data, reconcile.now_iso())
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@app.put("/study/cards/{card_id}")
def edit_study_card(card_id: str, data: cards.CardText, user: User = Depends(current_user),
                    db: Session = Depends(get_db)):
    return cards.edit(db, _own_card(db, user, card_id), data)


@app.post("/study/cards/{card_id}/review")
def review_study_card(card_id: str, data: cards.Review, user: User = Depends(current_user),
                      db: Session = Depends(get_db)):
    return cards.review(db, _own_card(db, user, card_id), data)


@app.delete("/study/cards/{card_id}")
def delete_study_card(card_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    db.delete(_own_card(db, user, card_id))
    db.commit()
    return {"message": "Card deleted"}


# AI practice quizzes (kept for later; Study Hub doesn't use them yet)


class QuizRequest(BaseModel):
    topic: str = Field(min_length=2, max_length=200)
    course: str | None = Field(default=None, max_length=200)
    # One of the student's own items (a test or assignment) to quiz on. Its
    # text is read here from their data, never taken from the request.
    item_id: str | None = None
    count: int = Field(default=5, ge=3, le=10)


_quiz_limit = study.DailyLimit()


@app.post("/study/quiz")
def study_quiz(data: QuizRequest, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """A practice quiz made by Claude. Nothing about it is stored."""
    material, course = None, data.course
    if data.item_id:
        record = db.get(AnnouncementRecord, (user.id, data.item_id))
        if record is None:
            raise HTTPException(status_code=404, detail="That item isn't in your Axiom")
        material = f"{record.title}\n\n{record.content}"
        course = course or (record.analysis or {}).get("course")
    if not _quiz_limit.take(user.id):
        raise HTTPException(status_code=429, detail="That's today's limit of practice quizzes. More tomorrow.")
    try:
        quiz = study.make_quiz(course, data.topic.strip(), data.count, material)
    except study.StudyUnavailable:
        return {"status": "ai_off"}
    except study.QuizFailed as exc:
        study.log.warning("Quiz failed: %s", exc)
        raise HTTPException(status_code=502, detail="Couldn't make that quiz. Try again or change the topic.")
    return {"status": "ok", "quiz": quiz.model_dump()}


# Focus sessions

@app.post("/focus", status_code=201)
def finish_focus(data: focus.FocusIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Record a finished focus session; returns the updated summary."""
    focus.record(db, user.id, data, reconcile.now_iso())
    return focus.summary(db, user.id, data.day)


@app.get("/focus/sessions")
def focus_sessions(since: date, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """The student's finished sessions from a day on, newest first."""
    return focus.sessions(db, user.id, since)


@app.get("/focus/week")
def focus_week(start: date, today: date, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Focus time for the 7 days from start, with the current and best streak."""
    return focus.week(db, user.id, start, today)


@app.get("/focus/summary")
def focus_summary(day: date, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Study time and streak, counted from the student's local date."""
    return focus.summary(db, user.id, day)


# Public school information: TSAC's club list and the school calendar

@app.get("/school/clubs")
def school_clubs(user: User = Depends(current_user)):
    """Every club in TSAC's public directory for this school year."""
    try:
        return school_feed.clubs()
    except school_feed.SchoolFeedDown:
        raise HTTPException(status_code=503, detail="TSAC's club list can't be reached right now")


@app.get("/school/events")
def school_events(start: date, end: date, user: User = Depends(current_user)):
    """Events on the school's public calendar and the YRDSB calendar between two dates."""
    if end < start:
        raise HTTPException(status_code=422, detail="end must not be before start")
    try:
        return school_feed.events(start, end)
    except school_feed.SchoolFeedDown:
        raise HTTPException(status_code=503, detail="The school calendar can't be reached right now")


# Reconciliation: messages that describe the same thing

def _proposals(db, user):
    decided = {d.id for d in db.query(ReconciliationDecision.id)
               .filter(ReconciliationDecision.user_id == user.id)}
    items = [r.analysis for r in db.query(AnnouncementRecord)
             .filter(AnnouncementRecord.user_id == user.id,
                     AnnouncementRecord.source != tasks.SOURCE) if r.analysis]
    return reconcile.find_proposals(items, decided=decided)


@app.get("/reconciliations")
def reconciliations(user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Pairs of items that look like one responsibility, conflicts first."""
    return _proposals(db, user)


@app.post("/reconciliations/{proposal_id}")
def decide_reconciliation(
    proposal_id: str,
    data: ReconcileDecision,
    user: User = Depends(current_user),
    db: Session = Depends(get_db)
):
    proposal = next((p for p in _proposals(db, user) if p["id"] == proposal_id), None)
    if proposal is None:
        raise HTTPException(status_code=404, detail="Nothing to reconcile with that id")
    if data.action == "apply" and proposal["kind"] != "conflict":
        raise HTTPException(status_code=422, detail="Only a conflict has values to apply")

    older = db.get(AnnouncementRecord, (user.id, proposal["older"]["item_id"]))
    newer = db.get(AnnouncementRecord, (user.id, proposal["newer"]["item_id"]))
    undo = None
    if data.action != "separate":
        older.analysis, newer.analysis, undo = reconcile.merge(
            older.analysis, newer.analysis, proposal, data.action, proposal_id)
        older.priority = older.analysis.get("priority")

    db.add(ReconciliationDecision(
        user_id=user.id, id=proposal_id, action=data.action, older_id=older.id, newer_id=newer.id,
        decided_at=reconcile.now_iso(), undo=undo))
    db.commit()
    return {"decision": data.action, "older": older.analysis, "newer": newer.analysis}


@app.delete("/reconciliations/{proposal_id}")
def undo_reconciliation(
    proposal_id: str,
    user: User = Depends(current_user),
    db: Session = Depends(get_db)
):
    """Undo a decision: both items go back to exactly how they were."""
    decision = db.get(ReconciliationDecision, (user.id, proposal_id))
    if decision is None:
        raise HTTPException(status_code=404, detail="No decision with that id")

    older = db.get(AnnouncementRecord, (user.id, decision.older_id))
    newer = db.get(AnnouncementRecord, (user.id, decision.newer_id))
    if decision.undo and older is not None and newer is not None:
        older.analysis, newer.analysis = reconcile.unmerge(
            older.analysis, newer.analysis, decision.undo, proposal_id)
        older.priority = older.analysis.get("priority")

    db.delete(decision)
    db.commit()
    return {"message": "Decision undone"}
