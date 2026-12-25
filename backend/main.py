
import os
from datetime import date
from typing import Literal
from urllib.parse import urlencode

from fastapi import FastAPI, Depends, Header, HTTPException, Request
from fastapi.responses import JSONResponse, RedirectResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from backend.database import engine, get_db, lock_down, prepare
from backend.models import AIChoices, AnnouncementRecord, ReconciliationDecision, User
from backend import reconcile
from backend.announcements import process_announcement
from backend import accounts, ai_client, ai_usage, cards, focus, google_auth, privacy, school_feed, study, tasks, voice
from backend import google_calendar as google_calendar_api
from backend.accounts import current_user
from backend.sync import SOURCES as SYNC_SOURCES, sync_all, reanalyze
from backend.ai_analysis import make_analyzer


lock_down()
prepare(engine)

app = FastAPI(title="PETHS Bulletin AI")


# Pydantic validation models

class Announcement(BaseModel):
    id: str = Field(min_length=1, max_length=200)
    title: str = Field(max_length=500)
    content: str = Field(max_length=20000)
    source: str = Field(max_length=40)
    date_posted: str = Field(max_length=40)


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
    return {"message": "Welcome to PETHS Bulletin AI"}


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
def google_login(gmail: bool = False):
    try:
        url, state = google_auth.get_authorization_url(with_gmail=gmail)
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
        if google_auth.blocked_by_school(error):
            error = "school_blocked"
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
        creds = accounts.google_credentials(db, user)
        connected = True
        gmail = google_auth.has_scopes(creds, [google_auth.GMAIL_SCOPE])
    except google_auth.GoogleNotConnected:
        connected = gmail = False
    return {"signed_in": True, "google_connected": connected, "gmail": gmail,
            "user": {"name": user.name, "email": user.email, "picture": user.picture}}


@app.post("/auth/signout")
def sign_out(request: Request, db: Session = Depends(get_db)):
    accounts.sign_out(db, request.cookies.get(accounts.COOKIE))
    response = JSONResponse({"message": "Signed out"})
    response.delete_cookie(accounts.COOKIE)
    return response


class PairDevice(BaseModel):
    code: str = Field(pattern=r"^[a-zA-Z0-9_-]{32}$")


# Require a custom header so a cross-site HTML form cannot sign a device in.
@app.post("/auth/device/code")
def issue_pairing_code(x_axiom_device: Literal["pair"] = Header(),
                       user: User = Depends(current_user), db: Session = Depends(get_db)):
    return JSONResponse({"code": accounts.pairing_code(db, user)}, headers={"Cache-Control": "no-store"})


@app.post("/auth/device/connect")
def pair_device(data: PairDevice, x_axiom_device: Literal["pair"] = Header(),
                db: Session = Depends(get_db)):
    cookie = accounts.pair_device(db, data.code)
    response = JSONResponse({"connected": True}, headers={"Cache-Control": "no-store"})
    response.set_cookie(accounts.COOKIE, cookie, max_age=accounts.SESSION_DAYS * 86400,
                        httponly=True, samesite="lax", secure=SECURE_COOKIES)
    return response


@app.delete("/account")
def delete_account(user: User = Depends(accounts.current_user), db: Session = Depends(get_db)):
    """Delete my data: every item, task, focus session, decision and sign-in."""
    owner = user.id
    counts = accounts.delete_account(db, user)
    _resource_cache.forget(owner)
    response = JSONResponse({"message": "Your PETHS Bulletin data is deleted.", **counts})
    response.delete_cookie(accounts.COOKIE)
    return response


@app.get("/me/data")
def my_data(user: User = Depends(current_user), db: Session = Depends(get_db)):
    """What PETHS Bulletin keeps for this student, counted, so the app can show it."""
    from backend.models import FocusSession, StudyCard

    privacy.scrub(db, user.id)
    counts = {"class_posts": 0, "school_emails": 0, "announcement_slides": 0,
              "emails_not_saved": 0, "own_tasks": 0, "sent_to_claude": 0}
    for record in db.query(AnnouncementRecord).filter(AnnouncementRecord.user_id == user.id):
        analysis = record.analysis or {}
        if analysis.get("stripped"):
            counts["emails_not_saved"] += 1
        elif record.source == "classroom":
            counts["class_posts"] += 1
        elif record.source == "gmail":
            counts["school_emails"] += 1
        elif record.source == "announcements":
            counts["announcement_slides"] += 1
        elif record.source == "me":
            counts["own_tasks"] += 1
        if analysis.get("analyzed_by") == "ai":
            counts["sent_to_claude"] += 1
    counts["flashcards"] = db.query(StudyCard).filter(StudyCard.user_id == user.id).count()
    counts["focus_sessions"] = db.query(FocusSession).filter(FocusSession.user_id == user.id).count()
    from backend.models import VoicePost
    counts["voice_posts"] = db.query(VoicePost).filter(VoicePost.user_id == user.id).count()
    return {"profile": {"name": user.name, "email": user.email, "picture_saved": bool(user.picture)},
            **counts}


# Import from Classroom and Gmail

class AISettings(BaseModel):
    study: bool = Field(strict=True)
    sync: bool = Field(strict=True)
    moderation: bool = Field(strict=True)


def ai_choices(db: Session, user: User) -> AISettings:
    row = db.get(AIChoices, user.id)
    return AISettings(study=bool(row and row.study), sync=bool(row and row.sync),
                      moderation=bool(row and row.moderation))


@app.put("/ai/preferences")
def save_ai_choices(data: AISettings, user: User = Depends(current_user), db: Session = Depends(get_db)):
    db.merge(AIChoices(user_id=user.id, **data.model_dump()))
    db.commit()
    return data


@app.post("/sync")
def sync(user: User = Depends(current_user), db: Session = Depends(get_db)):
    try:
        creds = accounts.google_credentials(db, user)
    except google_auth.GoogleNotConnected as exc:
        raise HTTPException(status_code=401, detail=f"{exc} Sign in with Google again.")
    analyzer, ai_off_reason = make_analyzer() if ai_choices(db, user).sync else (None, "off")
    summary = sync_all(db, creds, user_id=user.id, analyzer=analyzer, sources=sync_sources(creds),
                       hide=privacy.private_words(user))
    for result in summary.values():
        if isinstance(result, dict) and google_auth.blocked_by_school(result.get("error")):
            result.update(error="Your school's Google admin blocks PETHS Bulletin from this.", blocked=True)
        elif isinstance(result, dict) and "error" in result:
            result["error"] = "Could not refresh this source."
    summary["ai"] = "on" if analyzer else ai_off_reason
    return summary


def sync_sources(creds):
    """Classroom always; Gmail only if the student turned school email on."""
    return {name: fetch for name, fetch in SYNC_SOURCES.items()
            if name != "gmail" or google_auth.has_scopes(creds, [google_auth.GMAIL_SCOPE])}


# Re-run AI analysis on stored items

@app.post("/reanalyze")
def reanalyze_items(everything: bool = False, user: User = Depends(current_user),
                    db: Session = Depends(get_db)):
    """AI-analyze stored items that only have rule-based analysis (or all).

    Without AI credentials, re-runs the free rules (junk filter included).
    """
    analyzer, ai_off_reason = make_analyzer() if ai_choices(db, user).sync else (None, "off")
    summary = reanalyze(db, analyzer, user_id=user.id, everything=everything,
                        hide=privacy.private_words(user))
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


@app.post("/study/plan")
def save_study_plan(data: tasks.StudyPlan, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Save one reviewed week as a single transaction on the current account."""
    ids = {block.study_for for block in data.blocks}
    rows = db.query(AnnouncementRecord).filter(
        AnnouncementRecord.user_id == user.id,
        (AnnouncementRecord.id.in_(ids)) | (AnnouncementRecord.source == tasks.SOURCE),
    ).all()
    records = {row.id: row.analysis for row in rows}
    try:
        results = tasks.plan_changes(data, records, reconcile.today().isoformat())
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    for result in results:
        if result["id"] not in records:
            db.add(AnnouncementRecord(user_id=user.id, id=result["id"], title=result["title"],
                                      content=result["content"], source=tasks.SOURCE,
                                      date_posted=result["date_posted"], priority=result["priority"],
                                      analysis=result))
    db.commit()
    return results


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


# Study Hub with Claude: practice quizzes, flashcard drafts and resources for a piece of work


@app.get("/ai/status")
def ai_status(user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Report enabled features without returning any credentials."""
    return {**ai_client.status(), "choices": ai_choices(db, user), "paused": ai_usage.paused(), "remaining": ai_usage.remaining()}


class StudyRequest(BaseModel):
    topic: str = Field(min_length=2, max_length=200)
    course: str | None = Field(default=None, max_length=200)
    # One of the student's own items (a test or assignment) to quiz on. Its
    # text is read here from their data, never taken from the request.
    item_id: str | None = None
    notes: str | None = Field(default=None, min_length=20, max_length=study.MAX_MATERIAL_CHARS)
    count: int = Field(default=5, ge=3, le=10)

    def material(self, db, user):
        if self.notes is None:
            return _material(db, user, self.item_id, self.course)
        if self.item_id is not None or len(self.notes.strip()) < 20:
            raise HTTPException(status_code=422, detail="Choose one post or paste at least 20 characters of notes.")
        return self.notes.strip(), self.course


class QuizRequest(StudyRequest):
    challenge: bool = False


_quiz_limit = study.DailyLimit()


def _material(db, user, item_id: str | None, course: str | None) -> tuple[str | None, str | None]:
    """The text of one of the student's own items, read from their data, never from the request."""
    if not item_id:
        return None, course
    record = db.get(AnnouncementRecord, (user.id, item_id))
    if record is None:
        raise HTTPException(status_code=404, detail="That item isn't in your account")
    return f"{record.title}\n\n{record.content}", course or (record.analysis or {}).get("course")


@app.post("/study/quiz")
def study_quiz(data: QuizRequest, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """A practice quiz made by Claude. Nothing about it is stored."""
    if not ai_choices(db, user).study:
        return {"status": "ai_off"}
    material, course = data.material(db, user)
    if not _quiz_limit.take(user.id):
        raise HTTPException(status_code=429, detail="That's today's limit of practice quizzes. More tomorrow.")
    try:
        quiz = study.make_quiz(course, data.topic.strip(), data.count, material, challenge=data.challenge)
    except ai_usage.LimitReached as exc:
        raise HTTPException(status_code=429, detail=str(exc))
    except study.StudyUnavailable:
        return {"status": "ai_off"}
    except study.QuizFailed as exc:
        study.log.warning("Quiz failed: %s", exc)
        raise HTTPException(status_code=503, detail="Couldn't make that quiz. Try again or change the topic.")
    return {"status": "ok", "quiz": quiz.model_dump()}


class DraftRequest(StudyRequest):
    count: int = Field(default=10, ge=3, le=20)
    # Photos or PDFs of the student's notes. Read once for the cards, never stored.
    files: list[study.Attachment] = Field(default=[], max_length=study.MAX_FILES)


_draft_limit = study.DailyLimit()


@app.post("/study/cards/draft")
def draft_study_cards(data: DraftRequest, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Flashcards Claude suggests from a topic or a class post. The student picks which to save."""
    if not ai_choices(db, user).study:
        return {"status": "ai_off"}
    material, course = data.material(db, user)
    if not _draft_limit.take(user.id):
        raise HTTPException(status_code=429, detail="That's today's limit of card drafts. More tomorrow.")
    try:
        draft = study.draft_cards(course, data.topic.strip(), data.count, material, files=data.files)
    except ai_usage.LimitReached as exc:
        raise HTTPException(status_code=429, detail=str(exc))
    except study.StudyUnavailable:
        return {"status": "ai_off"}
    except study.QuizFailed as exc:
        study.log.warning("Card draft failed: %s", exc)
        raise HTTPException(status_code=503, detail="Couldn't make cards for that. Try again or change the topic.")
    return {"status": "ok", **draft.model_dump()}


class SolveRequest(BaseModel):
    text: str | None = Field(default=None, max_length=study.MAX_MATERIAL_CHARS)
    image: study.Attachment | None = None
    course: str | None = Field(default=None, max_length=200)


@app.post("/study/solve")
def solve_problem(data: SolveRequest, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Stuck on a problem: the method step by step, then a similar problem to try alone. Nothing is stored."""
    if not ai_choices(db, user).study:
        return {"status": "ai_off"}
    text = (data.text or "").strip()
    if len(text) < 3 and data.image is None:
        raise HTTPException(status_code=422, detail="Type the problem or add a photo of it.")
    try:
        solution = study.solve_problem(data.course, text or None, data.image)
    except ai_usage.LimitReached as exc:
        raise HTTPException(status_code=429, detail=str(exc))
    except study.StudyUnavailable:
        return {"status": "ai_off"}
    except study.QuizFailed as exc:
        study.log.warning("Solve failed: %s", exc)
        raise HTTPException(status_code=503, detail="Couldn't work through that one. Try again or type the problem.")
    return {"status": "ok", "solution": solution.model_dump()}


class ExplainRequest(BaseModel):
    front: str = Field(min_length=1, max_length=500)
    back: str = Field(min_length=1, max_length=2000)
    given: str | None = Field(default=None, max_length=500)
    course: str | None = Field(default=None, max_length=200)


@app.post("/study/explain")
def explain_card(data: ExplainRequest, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Why a missed flashcard's answer is right, with a memory tip and an example."""
    if not ai_choices(db, user).study:
        return {"status": "ai_off"}
    try:
        explained = study.explain_card(data.course, data.front, data.back, data.given)
    except ai_usage.LimitReached as exc:
        raise HTTPException(status_code=429, detail=str(exc))
    except study.StudyUnavailable:
        return {"status": "ai_off"}
    except study.QuizFailed as exc:
        study.log.warning("Explain failed: %s", exc)
        raise HTTPException(status_code=503, detail="Couldn't explain that card just now. Try again.")
    return {"status": "ok", "explanation": explained.model_dump()}


class ResourceRequest(BaseModel):
    topic: str | None = Field(default=None, min_length=2, max_length=200)
    course: str | None = Field(default=None, max_length=200)
    item_id: str | None = None


# Each search costs more than a quiz, so fewer a day; the same work is answered from the cache.
_resource_limit = study.DailyLimit(limit=int(os.getenv("AXIOM_RESOURCE_DAILY_LIMIT", "12")))
_resource_cache = study.ResultCache()


@app.post("/study/resources")
def find_study_resources(data: ResourceRequest, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Resources for one piece of work, matched to the Ontario curriculum by Claude with web search."""
    if not ai_choices(db, user).study:
        return {"status": "ai_off"}
    material, course = _material(db, user, data.item_id, data.course)
    work = material or (data.topic or "").strip()
    if not work:
        raise HTTPException(status_code=422, detail="Choose a post or type a topic")
    key = user.id + ":" + _resource_cache.key(course, work)
    if (hit := _resource_cache.get(key)) is not None:
        return {"status": "ok", "found": hit}
    if not _resource_limit.take(user.id):
        raise HTTPException(status_code=429, detail="That's today's limit of resource searches. More tomorrow.")
    try:
        found = study.find_resources(course, work).model_dump()
    except ai_usage.LimitReached as exc:
        raise HTTPException(status_code=429, detail=str(exc))
    except study.StudyUnavailable:
        return {"status": "ai_off"}
    except study.QuizFailed as exc:
        study.log.warning("Resource search failed: %s", exc)
        raise HTTPException(status_code=503, detail="Couldn't search for resources just now. Try again.")
    _resource_cache.put(key, found)
    return {"status": "ok", "found": found}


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

# Student Voice: the school bulletin board (backend/voice.py)

@app.get("/voice")
def voice_feed(today: date, user: User = Depends(current_user), db: Session = Depends(get_db)):
    return voice.feed(db, user.id, today)


@app.post("/voice", status_code=201)
def voice_post(data: voice.PostIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if not ai_choices(db, user).moderation:
        raise HTTPException(403, "Posting needs external safety checks. Review sharing in Account & privacy first.")
    try:
        record, verdict = voice.post(db, user.id, data)
    except voice.TooMany as exc:
        raise HTTPException(429, str(exc))
    except voice.CheckUnavailable as exc:
        raise HTTPException(503, str(exc))
    if record is None:
        return JSONResponse({"posted": False, "reason": verdict.reason, "tip": verdict.tip,
                             "support": verdict.support}, status_code=422)
    return {"posted": True, "id": record.id}


def _voice_post(db, post_id: str):
    from backend.models import VoicePost
    found = db.get(VoicePost, post_id)
    if not found or found.hidden:
        raise HTTPException(404, "Post not found")
    return found


@app.post("/voice/{post_id}/answers", status_code=201)
def voice_answer(post_id: str, data: voice.AnswerIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if not ai_choices(db, user).moderation:
        raise HTTPException(403, "Posting needs external safety checks. Review sharing in Account & privacy first.")
    found = _voice_post(db, post_id)
    if found.kind != "question":
        raise HTTPException(400, "Only questions can be answered.")
    try:
        record, verdict = voice.answer(db, user.id, found, data)
    except voice.TooMany as exc:
        raise HTTPException(429, str(exc))
    except voice.CheckUnavailable as exc:
        raise HTTPException(503, str(exc))
    if record is None:
        return JSONResponse({"posted": False, "reason": verdict.reason, "tip": verdict.tip,
                             "support": verdict.support}, status_code=422)
    return {"posted": True, "id": record.id}


def _voice_answer(db, answer_id: str):
    from backend.models import VoiceAnswer
    found = db.get(VoiceAnswer, answer_id)
    if not found or found.hidden:
        raise HTTPException(404, "Answer not found")
    return found


@app.post("/voice/answers/{answer_id}/report")
def voice_answer_report(answer_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    found = _voice_answer(db, answer_id)
    if found.user_id == user.id:
        raise HTTPException(400, "You can delete your own answer instead.")
    voice.report(db, user.id, found)
    return {"reported": True}


@app.delete("/voice/answers/{answer_id}")
def voice_answer_delete(answer_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    from backend.models import VoiceReport
    found = _voice_answer(db, answer_id)
    if found.user_id != user.id:
        raise HTTPException(404, "Answer not found")
    db.query(VoiceReport).filter(VoiceReport.post_id == answer_id).delete()
    db.delete(found)
    db.commit()
    return {"deleted": True}


@app.post("/voice/{post_id}/like")
def voice_like(post_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    _voice_post(db, post_id)
    return {"liked": voice.toggle_like(db, user.id, post_id)}


@app.post("/voice/{post_id}/report")
def voice_report(post_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    found = _voice_post(db, post_id)
    if found.user_id == user.id:
        raise HTTPException(400, "You can delete your own post instead.")
    voice.report(db, user.id, found)
    return {"reported": True}


@app.delete("/voice/{post_id}")
def voice_delete(post_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    from backend.models import VoiceAnswer, VoiceLike, VoicePost, VoiceReport
    found = db.get(VoicePost, post_id)
    if not found or found.user_id != user.id:
        raise HTTPException(404, "Post not found")
    db.query(VoiceAnswer).filter(VoiceAnswer.post_id == post_id).delete()
    db.query(VoiceLike).filter(VoiceLike.post_id == post_id).delete()
    db.query(VoiceReport).filter(VoiceReport.post_id == post_id).delete()
    db.delete(found)
    db.commit()
    return {"deleted": True}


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
