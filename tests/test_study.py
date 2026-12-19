"""Study help: practice quizzes. Claude is faked; nothing calls the API."""

import json
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend import main, study
from backend.accounts import current_user
from backend.database import Base, get_db
from backend.models import AnnouncementRecord, User

ME = User(id="u1", email="a@example.com", created_at="2026-12-17")

GOOD = {
    "question": "What is the vertex of y = (x - 3)^2 + 2?",
    "choices": ["(3, 2)", "(-3, 2)", "(3, -2)", "(2, 3)"],
    "answer": 0,
    "explanation": "In vertex form y = a(x - h)^2 + k the vertex is (h, k).",
    "skill": "Vertex form",
}


class FakeClient:
    """Records the request and answers like Claude would."""

    def __init__(self, payload=None, stop="end_turn", error=None):
        self.payload, self.stop, self.error, self.calls = payload, stop, error, []
        self.beta = SimpleNamespace(messages=SimpleNamespace(create=self.create))

    def create(self, **kwargs):
        self.calls.append(kwargs)
        if self.error:
            raise self.error
        text = json.dumps(self.payload)
        return SimpleNamespace(stop_reason=self.stop, content=[SimpleNamespace(type="text", text=text)])


def quiz(*questions, note=""):
    return {"title": "Quadratics", "note": note, "questions": list(questions)}


def test_course_codes_give_the_grade():
    assert study.course_code("MPM2D - Period 2") == "MPM2D"
    assert study.grade_of("SCH4U") == 12
    assert study.course_code("Crochet Club") is None
    assert study.course_code("Grade 10 English ENG2D1-3 (period 2)") == "ENG2D"


def test_good_questions_are_kept_and_broken_ones_dropped():
    broken = [
        {**GOOD, "choices": ["a", "b", "c"]},               # three choices
        {**GOOD, "choices": ["a", "a", "b", "c"]},          # a repeat
        {**GOOD, "answer": 4},                              # no such choice
        {"question": "No answer given"},
    ]
    result = study.make_quiz("MPM2D", "quadratics", 5, client=FakeClient(quiz(GOOD, *broken)))
    assert [q.question for q in result.questions] == [GOOD["question"]]


def test_the_request_names_the_course_grade_and_wraps_class_material():
    fake = FakeClient(quiz(GOOD))
    study.make_quiz("MPM2D Math", "quadratics", 4, material="Unit 3 test: vertex form", client=fake)
    call = fake.calls[0]
    text = call["messages"][0]["content"]
    assert "MPM2D (Grade 10)" in text and "Number of questions: 4" in text
    assert "<class_material>\nUnit 3 test: vertex form\n</class_material>" in text
    assert call["output_config"]["format"]["type"] == "json_schema"
    assert call["fallbacks"] == "default"


def test_refusals_and_cut_offs_fail_cleanly():
    for stop in ("refusal", "max_tokens"):
        with pytest.raises(study.QuizFailed):
            study.make_quiz(None, "cells", 5, client=FakeClient(quiz(GOOD), stop=stop))


def test_no_credentials_means_study_is_off():
    with pytest.raises(study.StudyUnavailable):
        study.make_quiz(None, "cells", 5, client=FakeClient(error=TypeError("no auth")))


def test_daily_limit():
    limit = study.DailyLimit(limit=2)
    assert limit.take("u1") and limit.take("u1")
    assert not limit.take("u1")
    assert limit.take("u2")


@pytest.fixture
def db():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    session = sessionmaker(bind=engine)()
    yield session
    session.close()


@pytest.fixture
def client(db, monkeypatch):
    main.app.dependency_overrides[get_db] = lambda: db
    main.app.dependency_overrides[current_user] = lambda: ME
    monkeypatch.setattr(main, "_quiz_limit", study.DailyLimit())
    yield TestClient(main.app)
    main.app.dependency_overrides.clear()


def test_quiz_from_my_own_test_uses_its_text(client, db, monkeypatch):
    db.add(AnnouncementRecord(user_id="u1", id="t1", title="Unit 3 test", content="Vertex form, factoring",
                              source="classroom", date_posted="2026-12-10",
                              analysis={"course": "MPM2D Math"}))
    db.add(AnnouncementRecord(user_id="u2", id="t2", title="Someone else's", content="secret",
                              source="classroom", date_posted="2026-12-10", analysis={}))
    db.commit()
    seen = {}

    def fake_make(course, topic, count, material=None):
        seen.update(course=course, material=material)
        return study.Quiz.model_validate(quiz(GOOD))

    monkeypatch.setattr(study, "make_quiz", fake_make)
    body = client.post("/study/quiz", json={"topic": "Unit 3", "item_id": "t1"}).json()
    assert body["status"] == "ok" and len(body["quiz"]["questions"]) == 1
    assert seen == {"course": "MPM2D Math", "material": "Unit 3 test\n\nVertex form, factoring"}
    # Another student's item is out of reach.
    assert client.post("/study/quiz", json={"topic": "x y", "item_id": "t2"}).status_code == 404


def test_quiz_reports_when_ai_is_off_and_refuses_bad_requests(client, monkeypatch):
    def off(*args, **kwargs):
        raise study.StudyUnavailable("no credentials")

    monkeypatch.setattr(study, "make_quiz", off)
    assert client.post("/study/quiz", json={"topic": "cells"}).json() == {"status": "ai_off"}
    assert client.post("/study/quiz", json={"topic": "x"}).status_code == 422
    assert client.post("/study/quiz", json={"topic": "cells", "count": 50}).status_code == 422
