from sqlalchemy import Column, Integer, String, JSON
from backend.database import Base


class User(Base):
    """A student who signed in with Google."""
    __tablename__ = "users"

    id = Column(String, primary_key=True)       # Google's stable account id ("sub")
    email = Column(String, nullable=False)
    name = Column(String)
    picture = Column(String)
    token = Column(String)                      # Google token, encrypted (backend/crypto.py)
    created_at = Column(String, nullable=False)
    last_sign_in = Column(String)


class AIChoices(Base):
    """Absence means rules only. Separate table for existing databases."""
    __tablename__ = "ai_choices"
    user_id = Column(String, primary_key=True)
    study = Column(Integer, nullable=False, default=0)
    sync = Column(Integer, nullable=False, default=0)
    moderation = Column(Integer, nullable=False, default=0)


class SessionRecord(Base):
    """A signed-in browser. Only a hash of the cookie is stored, so a copy of
    the database can't be used to sign in as anyone."""
    __tablename__ = "sessions"

    id = Column(String, primary_key=True)       # sha256 of the cookie value
    user_id = Column(String, nullable=False, index=True)
    created_at = Column(String, nullable=False)
    expires_at = Column(String, nullable=False)


# Items and decisions belong to one student. The key is (user_id, id) because
# two classmates see the same Classroom post, with the same id.

class AnnouncementRecord(Base):
    __tablename__ = "announcements"

    user_id = Column(String, primary_key=True)
    id = Column(String, primary_key=True)
    title = Column(String, nullable=False)
    content = Column(String, nullable=False)
    source = Column(String, nullable=False)
    date_posted = Column(String, nullable=False)
    priority = Column(String)
    analysis = Column(JSON)


class ReconciliationDecision(Base):
    """A student's answer to a reconciliation proposal, kept so it is never
    asked again and can be undone."""
    __tablename__ = "reconciliation_decisions"

    user_id = Column(String, primary_key=True)
    id = Column(String, primary_key=True)
    action = Column(String, nullable=False)  # apply | keep | separate
    older_id = Column(String, nullable=False)
    newer_id = Column(String, nullable=False)
    decided_at = Column(String, nullable=False)
    undo = Column(JSON)


class FocusSession(Base):
    """A finished focus session. Only finished ones are kept: they are what
    study time and streaks count."""
    __tablename__ = "focus_sessions"

    user_id = Column(String, primary_key=True)
    id = Column(String, primary_key=True)
    day = Column(String, nullable=False, index=True)  # the student's local date, YYYY-MM-DD
    minutes = Column(Integer, nullable=False)
    item_id = Column(String)                          # what they focused on, if anything
    finished_at = Column(String, nullable=False)


class StudyCard(Base):
    """A flashcard the student wrote, in a deck (usually a class).

    Review uses Leitner boxes: a right answer moves the card up a box and
    further into the future; a wrong one sends it back to box 1.
    """
    __tablename__ = "study_cards"

    user_id = Column(String, primary_key=True)
    id = Column(String, primary_key=True)
    deck = Column(String, nullable=False, index=True)  # class name, or "Personal"
    front = Column(String, nullable=False)
    back = Column(String, nullable=False)
    box = Column(Integer, nullable=False, default=0)   # 0 = new, 1-5 = learning to mastered
    due = Column(String, nullable=False)                # the student's local date, YYYY-MM-DD
    right = Column(Integer, nullable=False, default=0)
    wrong = Column(Integer, nullable=False, default=0)
    created_at = Column(String, nullable=False)
    reviewed_on = Column(String)


class StudyDay(Base):
    """How many cards the student answered on one of their days, for streaks and the daily goal."""
    __tablename__ = "study_days"

    user_id = Column(String, primary_key=True)
    day = Column(String, primary_key=True)              # the student's local date, YYYY-MM-DD
    reviews = Column(Integer, nullable=False, default=0)
    right = Column(Integer, nullable=False, default=0)


class VoicePost(Base):
    """A Student Voice post that passed the safety check (backend/voice.py).
    user_id is kept so students can delete their own posts and so account
    deletion removes them; it is never shown to other students."""
    __tablename__ = "voice_posts"

    id = Column(String, primary_key=True)
    user_id = Column(String, nullable=False, index=True)
    day = Column(String, nullable=False, index=True)   # the author's local date
    kind = Column(String, nullable=False)              # idea | question | fix
    audience = Column(String, nullable=False, default="everyone")  # who it's for (voice.AUDIENCES)
    text = Column(String, nullable=False)
    created_at = Column(String, nullable=False)
    reports = Column(Integer, nullable=False, default=0)
    hidden = Column(Integer, nullable=False, default=0)


class VoiceAnswer(Base):
    """A student's answer to a question on the board. Checked like a post, and
    anonymous the same way: user_id is never shown to other students."""
    __tablename__ = "voice_answers"

    id = Column(String, primary_key=True)
    post_id = Column(String, nullable=False, index=True)
    user_id = Column(String, nullable=False, index=True)
    day = Column(String, nullable=False)
    text = Column(String, nullable=False)
    created_at = Column(String, nullable=False)
    reports = Column(Integer, nullable=False, default=0)
    hidden = Column(Integer, nullable=False, default=0)


class VoiceLike(Base):
    __tablename__ = "voice_likes"

    user_id = Column(String, primary_key=True)
    post_id = Column(String, primary_key=True, index=True)


class VoiceReport(Base):
    __tablename__ = "voice_reports"

    user_id = Column(String, primary_key=True)
    post_id = Column(String, primary_key=True, index=True)
    reported_at = Column(String, nullable=False)
