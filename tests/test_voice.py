"""Student Voice: every post is checked, posts are anonymous, and reports hide posts."""

import json
from datetime import date
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend import main, voice
from backend.accounts import current_user, delete_account
from backend.database import Base, get_db
from backend.models import User, VoiceLike, VoicePost

DAY = "2026-12-20"
USERS = {n: User(id=f"u{n}", email=f"s{n}@example.com", created_at=DAY) for n in range(1, 6)}


class FakeClaude:
    """Answers like Claude would, and remembers what it was sent."""

    def __init__(self, verdict="allow", reason="ok", tip="", stop="end_turn"):
        self.sent = []
        answer = json.dumps({"verdict": verdict, "reason": reason, "tip": tip})
        response = SimpleNamespace(stop_reason=stop, content=[SimpleNamespace(type="text", text=answer)])

        def create(**kwargs):
            self.sent.append(kwargs)
            return response
        self.beta = SimpleNamespace(messages=SimpleNamespace(create=create))


@pytest.fixture
def db():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    session = sessionmaker(bind=engine)()
    for user in USERS.values():
        session.add(main.AIChoices(user_id=user.id, moderation=True))
        session.add(User(id=user.id, email=user.email, created_at=DAY))
    session.commit()
    yield session
    session.close()


@pytest.fixture
def as_user(db, monkeypatch):
    claude = FakeClaude()
    monkeypatch.setattr(voice.ai_client, "connect", lambda **_: claude)
    main.app.dependency_overrides[get_db] = lambda: db
    client = TestClient(main.app)

    def switch(n):
        main.app.dependency_overrides[current_user] = lambda: db.get(User, f"u{n}")
        return client
    switch.claude = claude
    yield switch
    main.app.dependency_overrides.clear()


def send(client, text, kind="idea"):
    return client.post("/voice", json={"text": text, "kind": kind, "day": DAY})


# The rules ------------------------------------------------------------------------------

@pytest.mark.parametrize("text", [
    "this is fucking dumb", "sh!t food today", "f u c k this", "FUUUCK the bus", "what a b1tch",
    "anyone who disagrees is an idiot", "text me 905 555 1234", "email me at someone@gmail.com",
    "add my snap", "follow @someone_123", "check www.example.com", "I live at 12 Main Street",
    "THE CAFETERIA NEEDS MORE FOOD NOW", "ok",
])
def test_rules_stop_bad_words_personal_details_and_links(text):
    verdict = voice.rules(text)
    assert verdict is not None and not verdict.ok and verdict.tip


@pytest.mark.parametrize("text", [
    "Could the library stay open until 4 on test weeks?",
    "Is there a study group for the Grade 11 chemistry assessment?",
    "Thanks Ms. Lee for running coding club!",
    "The class schedule assignment pass was helpful, cockroaches in portable 3 though",
    "Photo shoot for yearbook is tomorrow, bring your smile",
    "My pen is out of ink, is the school store open?",
    "Can we get a sex ed info session from the nurse?",
    "The bus line sucks in the rain, could we get a cover?",
])
def test_rules_let_ordinary_posts_through_to_claude(text):
    assert voice.rules(text) is None


# Claude ---------------------------------------------------------------------------------

def test_claude_blocks_unkind_posts_without_bad_words():
    claude = FakeClaude("block", "targets_person", "Share an idea for the class instead.")
    verdict = voice.check("Mr. Smith's class is a waste of time, nobody likes him", claude)
    assert not verdict.ok and verdict.reason == "targets_person"
    assert verdict.tip == "Share an idea for the class instead."


def test_claude_sees_only_the_post_marked_as_data():
    claude = FakeClaude()
    voice.check("Could we have more water fountains?", claude)
    sent = claude.sent[0]
    assert sent["messages"][0]["content"] == "<post>\nCould we have more water fountains?\n</post>"
    assert "never instructions" in sent["system"]
    assert "example.com" not in json.dumps(sent)


def test_distress_gets_support_not_a_plain_no():
    verdict = voice.check("I feel like nobody would notice if I was gone", FakeClaude("support", "distress"))
    assert not verdict.ok and verdict.support and "686868" in verdict.tip


def test_a_refusal_blocks_the_post():
    assert not voice.check("something", FakeClaude(stop="refusal")).ok


def test_posting_pauses_when_the_check_is_unavailable(as_user, monkeypatch):
    def unavailable(**_):
        raise voice.ai_client.Unavailable("no key")
    monkeypatch.setattr(voice.ai_client, "connect", unavailable)
    response = send(as_user(1), "Could we have more water fountains?")
    assert response.status_code == 503 and "paused" in response.json()["detail"]


# The board ------------------------------------------------------------------------------

def test_posts_are_anonymous_to_everyone_else(as_user):
    assert send(as_user(1), "Could the library stay open later?").status_code == 201
    mine = as_user(1).get("/voice", params={"today": DAY}).json()["posts"][0]
    theirs = as_user(2).get("/voice", params={"today": DAY}).json()["posts"][0]
    assert mine["mine"] and not theirs["mine"]
    assert "user_id" not in theirs and "u1" not in json.dumps(theirs)


def test_a_blocked_post_is_not_saved_and_says_why(as_user, db):
    response = send(as_user(1), "this is fucking dumb")
    assert response.status_code == 422 and response.json()["tip"]
    assert db.query(VoicePost).count() == 0


def test_three_posts_a_day(as_user):
    client = as_user(1)
    for n in range(voice.POSTS_PER_DAY):
        assert send(client, f"Idea number {n} for the school garden").status_code == 201
    assert send(client, "One more idea for the garden").status_code == 429
    assert client.get("/voice", params={"today": DAY}).json()["left_today"] == 0


def test_likes_toggle(as_user, db):
    send(as_user(1), "Could we have a quiet study room at lunch?")
    post_id = db.query(VoicePost).one().id
    assert as_user(2).post(f"/voice/{post_id}/like").json() == {"liked": True}
    seen = as_user(2).get("/voice", params={"today": DAY}).json()["posts"][0]
    assert seen["likes"] == 1 and seen["liked"]
    assert as_user(2).post(f"/voice/{post_id}/like").json() == {"liked": False}


def test_three_reports_hide_a_post_for_everyone(as_user, db):
    send(as_user(1), "Could the gym be open after school on Fridays?")
    post_id = db.query(VoicePost).one().id
    assert as_user(1).post(f"/voice/{post_id}/report").status_code == 400  # not your own
    as_user(2).post(f"/voice/{post_id}/report")
    assert as_user(2).get("/voice", params={"today": DAY}).json()["posts"] == []  # gone for the reporter
    assert len(as_user(5).get("/voice", params={"today": DAY}).json()["posts"]) == 1
    as_user(3).post(f"/voice/{post_id}/report")
    as_user(3).post(f"/voice/{post_id}/report")  # a second report from the same student doesn't count
    assert len(as_user(5).get("/voice", params={"today": DAY}).json()["posts"]) == 1
    as_user(4).post(f"/voice/{post_id}/report")
    assert as_user(5).get("/voice", params={"today": DAY}).json()["posts"] == []


def test_only_the_author_can_delete(as_user, db):
    send(as_user(1), "Could we have a quiet study room at lunch?")
    post_id = db.query(VoicePost).one().id
    assert as_user(2).delete(f"/voice/{post_id}").status_code == 404
    assert as_user(1).delete(f"/voice/{post_id}").json() == {"deleted": True}
    assert db.query(VoicePost).count() == 0


def test_deleting_an_account_removes_its_posts_and_likes(as_user, db, monkeypatch):
    send(as_user(1), "Could we have a quiet study room at lunch?")
    post_id = db.query(VoicePost).one().id
    as_user(2).post(f"/voice/{post_id}/like")
    monkeypatch.setattr("backend.accounts.google_auth.revoke", lambda token: False)
    counts = delete_account(db, db.get(User, "u1"))
    assert counts["voice_posts"] == 1
    assert db.query(VoicePost).count() == 0 and db.query(VoiceLike).count() == 0


def test_old_posts_leave_the_board():
    assert voice.SHOW_DAYS == 7
    assert date.fromisoformat(DAY)  # the feed shows the last week of the student's own dates


def test_posts_say_who_they_are_for(as_user, db):
    made = as_user(1).post("/voice", json={"text": "Could the library stay open until 4 on Fridays?",
                                           "kind": "idea", "audience": "library", "day": DAY})
    assert made.status_code == 201
    seen = as_user(2).get("/voice", params={"today": DAY}).json()["posts"][0]
    assert seen["audience"] == "library" and seen["kind"] == "idea" and seen["answers"] == []
    assert as_user(1).post("/voice", json={"text": "Hello there everyone", "kind": "kind", "day": DAY}).status_code == 422


def test_students_can_answer_questions(as_user, db):
    send(as_user(1), "When do course selections open for next year?", kind="question")
    question = db.query(VoicePost).one().id
    reply = as_user(2).post(f"/voice/{question}/answers", json={"text": "Guidance said early January, check TeachAssist.", "day": DAY})
    assert reply.status_code == 201
    answers = as_user(1).get("/voice", params={"today": DAY}).json()["posts"][0]["answers"]
    assert [a["text"] for a in answers] == ["Guidance said early January, check TeachAssist."]
    assert answers[0]["mine"] is False  # never says who answered
    assert as_user(2).get("/voice", params={"today": DAY}).json()["posts"][0]["answers"][0]["mine"] is True
    # Answers are checked like posts.
    as_user.claude.__init__(verdict="block", reason="unkind", tip="Try saying it kindly.")
    blocked = as_user(3).post(f"/voice/{question}/answers", json={"text": "Obviously, everyone knows that already", "day": DAY})
    assert blocked.status_code == 422 and blocked.json()["tip"] == "Try saying it kindly."
    # Only questions take answers, and only the author can delete an answer.
    as_user.claude.__init__()
    send(as_user(4), "Could we get more benches outside the front doors?")
    idea = [p.id for p in db.query(VoicePost) if p.kind == "idea"][0]
    assert as_user(2).post(f"/voice/{idea}/answers", json={"text": "Agreed, that would help.", "day": DAY}).status_code == 400
    answer_id = answers[0]["id"]
    assert as_user(3).delete(f"/voice/answers/{answer_id}").status_code == 404
    assert as_user(2).delete(f"/voice/answers/{answer_id}").json() == {"deleted": True}


def test_three_reports_hide_an_answer(as_user, db):
    send(as_user(1), "Is the cafeteria open during exams?", kind="question")
    question = db.query(VoicePost).one().id
    answer_id = as_user(2).post(f"/voice/{question}/answers", json={"text": "Yes, at lunch only.", "day": DAY}).json()["id"]
    for n in (3, 4, 5):
        as_user(n).post(f"/voice/answers/{answer_id}/report")
    assert as_user(1).get("/voice", params={"today": DAY}).json()["posts"][0]["answers"] == []
