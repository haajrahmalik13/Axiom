"""PETHS Bulletin keeps only what it needs, and Claude never learns who the student is."""

from types import SimpleNamespace

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend import privacy
from backend.database import Base
from backend.models import AnnouncementRecord
from backend.sync import sync_all


@pytest.fixture
def db():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False},
                           poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    session = sessionmaker(bind=engine)()
    yield session
    session.close()


def _email(item_id, title, sender, content="See you Saturday at grandma's.", **extra):
    return {"id": item_id, "title": title, "content": content, "source": "gmail",
            "date_posted": "2026-12-10", "sender": sender,
            "url": f"https://mail.google.com/mail/u/0/#all/{item_id}", **extra}


class SpyAnalyzer:
    """Records what would be sent to Claude."""

    def __init__(self):
        self.seen = []

    def analyze(self, item):
        self.seen.append(item)
        return {**item, "analyzed_by": "ai", "relevance": "school", "summary": "ok"}


def test_personal_email_is_never_saved_or_sent_to_claude(db):
    spy = SpyAnalyzer()
    mail = _email("g1", "Dinner Sunday?", "Aunt May <may@gmail.com>")
    summary = sync_all(db, None, user_id="u1", analyzer=spy, sources={"gmail": lambda c: [mail]})

    assert spy.seen == []
    record = db.get(AnnouncementRecord, ("u1", "g1"))
    assert record.content == "" and record.title == "Personal email (not saved)"
    assert "grandma" not in str(record.analysis) and "may@gmail.com" not in str(record.analysis)
    assert record.analysis["url"].endswith("g1")  # the student can still open it in Gmail
    assert summary["gmail"]["not_saved"] == 1


def test_a_person_writing_about_school_is_kept():
    mail = _email("g1", "DECA meeting moved to Thursday", "Sam <sam@gmail.com>")
    assert not privacy.is_personal(mail)
    assert not privacy.is_personal(_email("g2", "Hi", "Office <office@yrdsb.ca>"))
    assert not privacy.is_personal(_email("g3", "Hi", "Sam <sam@gmail.com>", bulk=True))


def test_junk_keeps_no_body_and_hides_private_subjects(db):
    code = _email("g1", "Your verification code is 482913", "Bank <alerts@bank.com>",
                  content="Use 482913 to sign in.")
    sync_all(db, None, user_id="u1", sources={"gmail": lambda c: [code]})

    record = db.get(AnnouncementRecord, ("u1", "g1"))
    assert record.content == ""
    assert "482913" not in record.title and "482913" not in str(record.analysis)
    assert record.analysis["priority"] == "ignore" and record.analysis["noise_reasons"]


def test_claude_never_sees_the_students_name_or_email(db):
    spy = SpyAnalyzer()
    user = SimpleNamespace(name="Ana Lopez", email="ana.lopez@example.com")
    mail = _email("g1", "Ana, robotics tryouts Friday", "Coach <coach@yrdsb.ca>",
                  content="Hi Ana Lopez (ana.lopez@example.com), tryouts are Friday in room 204.")
    sync_all(db, None, user_id="u1", analyzer=spy, hide=privacy.private_words(user),
             sources={"gmail": lambda c: [mail]})

    sent = spy.seen[0]["title"] + spy.seen[0]["content"]
    assert "Ana" not in sent and "Lopez" not in sent and "ana.lopez" not in sent
    assert "room 204" in sent
    record = db.get(AnnouncementRecord, ("u1", "g1"))
    assert "Ana Lopez" in record.content  # the student's own copy is unchanged


def test_email_saved_before_these_rules_is_cleaned_up(db):
    db.add(AnnouncementRecord(user_id="u1", id="g1", title="Your receipt", content="Card ending 4242",
                              source="gmail", date_posted="2026-12-01", priority="ignore",
                              analysis={"id": "g1", "source": "gmail", "priority": "ignore",
                                        "relevance": "noise", "sender": "shop@store.com",
                                        "content": "Card ending 4242"}))
    db.commit()

    assert privacy.scrub(db, "u1") == 1
    record = db.get(AnnouncementRecord, ("u1", "g1"))
    assert record.content == "" and "4242" not in str(record.analysis)
    assert privacy.scrub(db, "u1") == 0


def test_a_cleaned_email_stays_cleaned_on_the_next_sync(db):
    mail = _email("g1", "Dinner Sunday?", "Aunt May <may@gmail.com>")
    sources = {"gmail": lambda c: [mail]}
    sync_all(db, None, user_id="u1", sources=sources)
    sync_all(db, None, user_id="u1", sources=sources)

    assert db.get(AnnouncementRecord, ("u1", "g1")).analysis.get("sender") is None


def test_profile_picture_is_not_kept():
    from backend import accounts
    from backend.models import User

    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    session = sessionmaker(bind=engine)()
    accounts.sign_in(session, {"sub": "s1", "email": "ana@example.com", "name": "Ana",
                               "picture": "https://example.com/me.jpg"}, '{"token": "t"}')
    assert session.get(User, "s1").picture is None


def test_a_picture_saved_by_an_older_axiom_is_dropped(db):
    from backend.models import User

    db.add(User(id="u1", email="ana@example.com", picture="https://example.com/me.jpg", created_at="2026-12-01"))
    db.commit()
    privacy.scrub(db, "u1")
    assert db.get(User, "u1").picture is None
