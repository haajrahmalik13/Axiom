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
    assert "fallbacks" not in call
    assert call["model"] == study.MODEL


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
    client = TestClient(main.app)
    # Exercise the generation paths with explicit account consent and fakes.
    assert client.put("/ai/preferences", json={"study": True, "sync": False, "moderation": False}).status_code == 200
    yield client
    main.app.dependency_overrides.clear()


def test_quiz_from_my_own_test_uses_its_text(client, db, monkeypatch):
    db.add(AnnouncementRecord(user_id="u1", id="t1", title="Unit 3 test", content="Vertex form, factoring",
                              source="classroom", date_posted="2026-12-10",
                              analysis={"course": "MPM2D Math"}))
    db.add(AnnouncementRecord(user_id="u2", id="t2", title="Someone else's", content="secret",
                              source="classroom", date_posted="2026-12-10", analysis={}))
    db.commit()
    seen = {}

    def fake_make(course, topic, count, material=None, *, challenge=False):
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


# Flashcard drafts and resources -------------------------------------------------

def test_card_drafts_drop_empty_long_and_repeated_cards():
    payload = {"note": "", "cards": [
        {"front": "What is a thesis?", "back": "A claim the essay argues."},
        {"front": "what is a thesis?", "back": "Again"},
        {"front": " ", "back": "No front"},
        {"front": "Long", "back": "x" * 2001},
        {"front": "Name one MLA rule", "back": "Last name and page in brackets."},
    ]}
    fake = FakeClient(payload)
    draft = study.draft_cards("ENG2D", "essays", 10, material="Essay due Friday", client=fake)
    assert [c.front for c in draft.cards] == ["What is a thesis?", "Name one MLA rule"]
    text = fake.calls[0]["messages"][0]["content"]
    assert "Number of cards: 10" in text and "<class_material>" in text


def block(kind, **fields):
    return SimpleNamespace(type=kind, **fields)


class SearchClient:
    """Answers like Claude with web search: results, then text split by citations."""

    def __init__(self, turns):
        self.turns, self.calls = list(turns), []
        self.beta = SimpleNamespace(messages=SimpleNamespace(create=self.create))

    def create(self, **kwargs):
        self.calls.append(kwargs)
        return self.turns.pop(0)


def search_turn(results, text, stop="end_turn"):
    content = [
        block("server_tool_use", id="s1", name="web_search", input={"query": "TEJ2O curriculum"}),
        block("web_search_tool_result", tool_use_id="s1",
              content=[SimpleNamespace(type="web_search_result", url=u, title=t) for u, t in results]),
    ]
    # Citations split the answer into pieces; joined they make the JSON.
    content += [block("text", text=text[:40]), block("text", text=text[40:])] if text else []
    return SimpleNamespace(stop_reason=stop, content=content)


ANSWER = {
    "curriculum": {"course": "Computer Technology, TEJ2O", "strand": "B. Technical Skills",
                   "expectations": ["build simple circuits", "explain logic gates"],
                   "url": "https://www.dcp.edu.gov.on.ca/en/curriculum/secondary-tech/courses/tej2o"},
    "resources": [
        {"url": "https://phet.colorado.edu/en/simulations/circuit-construction-kit-dc/", "title": "Circuit kit",
         "kind": "Tool", "why": "Matches building series and parallel circuits.", "try_this": "Build both."},
        {"url": "https://made-up.example.com/logic", "title": "Invented", "kind": "Lesson",
         "why": "x", "try_this": "y"},
        {"url": "http://phet.colorado.edu/en/simulations/circuit-construction-kit-dc", "title": "Repeat",
         "kind": "Tool", "why": "x", "try_this": "y"},
    ],
    "note": "",
}


def test_resources_keep_only_links_from_search_results():
    results = [("https://www.dcp.edu.gov.on.ca/en/curriculum/secondary-tech/courses/tej2o", "TEJ2O"),
               ("https://phet.colorado.edu/en/simulations/circuit-construction-kit-dc", "Circuit Construction Kit")]
    fake = SearchClient([search_turn(results, "Here is what I found. " + json.dumps(ANSWER))])
    found = study.find_resources("Grade 10 Computer Technology TEJ2O1-1", "Circuits test: series, parallel, logic gates", client=fake)
    assert [r.site for r in found.resources] == ["phet.colorado.edu"]   # the made-up link and the repeat are gone
    assert found.resources[0].kind == "Tool"
    assert found.curriculum.url and found.curriculum.strand == "B. Technical Skills"
    call = fake.calls[0]
    tool = call["tools"][0]
    assert tool["type"] == "web_search_20260318" and "dcp.edu.gov.on.ca" in tool["allowed_domains"]
    assert tool["allowed_callers"] == ["direct"]
    assert "TEJ2O (Grade 10)" in call["messages"][0]["content"]
    assert "<class_work>" in call["messages"][0]["content"]


def test_a_paused_search_is_sent_back_and_unfound_curriculum_links_are_dropped():
    answer = {**ANSWER, "curriculum": {**ANSWER["curriculum"], "url": "https://www.dcp.edu.gov.on.ca/made-up"}}
    paused = search_turn([("https://phet.colorado.edu/en/simulations/circuit-construction-kit-dc", "Kit")], "", stop="pause_turn")
    done = search_turn([], json.dumps(answer))
    fake = SearchClient([paused, done])
    found = study.find_resources("TEJ2O", "circuits", client=fake)
    assert len(fake.calls) == 2
    assert fake.calls[1]["messages"][-1]["role"] == "assistant"   # the paused turn, sent back as it was
    assert len(found.resources) == 1 and found.curriculum.url is None


def test_search_cannot_replenish_tools_or_continue_indefinitely(monkeypatch):
    monkeypatch.setattr(study, "MAX_SEARCHES", 1)
    fake = SearchClient([search_turn([], "", stop="pause_turn"), search_turn([], "", stop="pause_turn")])
    with pytest.raises(study.QuizFailed, match="pause_turn"):
        study.find_resources("TEJ2O", "circuits", client=fake)
    assert len(fake.calls) == 2
    assert fake.calls[1]["tools"] == []


def test_resource_search_without_a_json_answer_fails_cleanly():
    with pytest.raises(study.QuizFailed):
        study.find_resources("TEJ2O", "circuits", client=SearchClient([search_turn([], "Sorry, nothing.")]))


def test_resource_endpoint_reads_my_post_caches_and_limits(client, db, monkeypatch):
    db.add(AnnouncementRecord(user_id="u1", id="t1", title="Circuits test", content="Series and parallel",
                              source="classroom", date_posted="2026-12-10", analysis={"course": "TEJ2O1-1"}))
    db.commit()
    monkeypatch.setattr(main, "_resource_cache", study.ResultCache())
    monkeypatch.setattr(main, "_resource_limit", study.DailyLimit(limit=1))
    calls = []

    def fake_find(course, work):
        calls.append((course, work))
        return study.FoundResources(curriculum=study.CurriculumMatch(), resources=[], note="nothing exact")

    monkeypatch.setattr(study, "find_resources", fake_find)
    first = client.post("/study/resources", json={"item_id": "t1"}).json()
    again = client.post("/study/resources", json={"item_id": "t1"}).json()
    assert first == again and first["found"]["note"] == "nothing exact"
    assert calls == [("TEJ2O1-1", "Circuits test\n\nSeries and parallel")]       # the second came from the cache
    assert client.post("/study/resources", json={"topic": "logic gates"}).status_code == 429
    assert client.post("/study/resources", json={}).status_code == 422
    assert client.post("/study/resources", json={"item_id": "nope"}).status_code == 404


def test_draft_endpoint_reports_ai_off(client, monkeypatch):
    def off(*args, **kwargs):
        raise study.StudyUnavailable("no credentials")

    monkeypatch.setattr(study, "draft_cards", off)
    assert client.post("/study/cards/draft", json={"topic": "cells"}).json() == {"status": "ai_off"}


def test_quiz_models_and_hint():
    question = {**GOOD, "hint": "Look at the sign inside the brackets."}
    for challenge, model in [(False, study.ai_client.MODEL), (True, study.ai_client.CHALLENGE_MODEL)]:
        fake = FakeClient(quiz(question))
        result = study.make_quiz("MPM2D", "quadratics", 3, client=fake, challenge=challenge)
        assert result.questions[0].hint == question["hint"]
        assert len(fake.calls) == 1 and fake.calls[0]["model"] == model
        assert "fallbacks" not in fake.calls[0]
    fake = FakeClient({"cards":[]})
    study.draft_cards("MPM2D", "quadratics", 3, client=fake)
    assert fake.calls[0]["model"] == study.ai_client.QUICK_MODEL


def test_paused_status_and_all_endpoints_stay_local(client, tmp_path, monkeypatch):
    monkeypatch.setattr(main.ai_usage, "PAUSE_FILE", tmp_path / "paused")
    monkeypatch.setattr(main.ai_usage, "LEDGER", tmp_path / "usage.db")
    main.ai_usage.PAUSE_FILE.touch()
    monkeypatch.setattr(main.ai_client, "keychain", lambda: pytest.fail("Accessed Keychain"))
    monkeypatch.setattr(main.ai_client.anthropic, "Anthropic", lambda **kw: pytest.fail("Used SDK"))
    status = client.get("/ai/status").json()
    assert status["paused"] and not status["configured"]
    for endpoint in ("quiz", "cards/draft", "resources"):
        assert client.post("/study/" + endpoint, json={"topic":"Grade 10 linear functions"}).json() == {"status":"ai_off"}
    assert client.get("/ai/status").json()["remaining"] == status["remaining"]


@pytest.mark.parametrize("endpoint", ["quiz", "cards/draft"])
def test_explicit_notes_exclude_post_and_reject_invalid_excerpts(client, monkeypatch, endpoint):
    sent = []

    def make(course, topic, count, material, **kwargs):
        sent.append((course, material))
        return study.Quiz.model_validate(quiz(GOOD)) if endpoint == "quiz" else study.CardDraft(note="", cards=[])

    monkeypatch.setattr(study, "make_quiz" if endpoint == "quiz" else "draft_cards", make)
    path = "/study/" + endpoint
    notes = "The x-intercepts of a parabola are its real roots."
    payload = {"topic": "Quadratics", "course": "Math", "notes": notes}
    for invalid in [{"item_id": "t1"}, {"notes": " " * 25}, {"notes": "x" * 5001}, {"notes": "too short"}]:
        assert client.post(path, json={**payload, **invalid}).status_code == 422
    assert client.post(path, json=payload).json()["status"] == "ok"
    assert sent == [("Math", notes)]


# Stuck on a problem, notes to cards, explain ------------------------------------

PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="

SOLVED = {
    "readable": True, "problem": "Solve 2x + 3 = 11", "topic": "Linear equations",
    "steps": [{"title": "Subtract 3", "work": "2x = 8"}, {"title": "Divide by 2", "work": "x = 4"}],
    "answer": "x = 4",
    "practice": {"question": "Solve 3x - 5 = 10", "answer": "x = 5", "hint": "Add 5 to both sides first."},
    "card": {"front": "How do you solve ax + b = c?", "back": "Undo + b, then divide by a."},
    "note": "",
}


def test_solve_sends_the_photo_and_returns_steps_practice_and_a_card():
    fake = FakeClient(SOLVED)
    image = study.Attachment(media_type="image/png", data="data:image/png;base64," + PNG)
    solution = study.solve_problem("MPM1D", "", image, client=fake)
    assert solution.readable and [s.title for s in solution.steps] == ["Subtract 3", "Divide by 2"]
    assert solution.practice.answer == "x = 5" and solution.card.front.startswith("How do you solve")
    content = fake.calls[0]["messages"][0]["content"]
    assert content[0] == {"type": "image", "source": {"type": "base64", "media_type": "image/png", "data": PNG}}
    assert "MPM1D (Grade 9)" in content[1]["text"]


def test_an_unreadable_photo_gives_no_steps():
    fake = FakeClient({**SOLVED, "readable": False, "note": "The photo is blurry. Retake it closer."})
    solution = study.solve_problem(None, "??", client=fake)
    assert not solution.readable and solution.steps == [] and solution.practice is None and solution.card is None
    assert "blurry" in solution.note


def test_attachments_check_type_and_size():
    with pytest.raises(ValueError):
        study.Attachment(media_type="text/html", data=PNG)
    with pytest.raises(ValueError):
        study.Attachment(media_type="image/png", data="A" * (12 * 1024 * 1024))
    pdf = study.Attachment(media_type="application/pdf", data="JVBERi0xLjQ=")
    assert pdf.block()["type"] == "document"


def test_cards_from_a_pdf_send_the_file_first():
    fake = FakeClient({"note": "", "cards": [{"front": "Mitosis", "back": "Cell division into two identical cells."}]})
    pdf = study.Attachment(media_type="application/pdf", data="JVBERi0xLjQ=")
    draft = study.draft_cards("SNC2D", "My notes", 10, files=[pdf], client=fake)
    assert [c.front for c in draft.cards] == ["Mitosis"]
    content = fake.calls[0]["messages"][0]["content"]
    assert content[0]["type"] == "document" and "student's notes" in content[-1]["text"]


def test_explain_a_missed_card():
    fake = FakeClient({"explanation": "OR is on if any input is on.", "tip": "OR = at least one.", "example": "1 OR 0 = 1"})
    result = study.explain_card("TEJ2O", "1 OR 1?", "1", given="2", client=fake)
    assert result.tip == "OR = at least one."
    assert "<student_answer>\n2\n</student_answer>" in fake.calls[0]["messages"][0]["content"]
    assert fake.calls[0]["output_config"]["effort"] == "low"


def test_solve_and_explain_endpoints(client, monkeypatch):
    assert client.post("/study/solve", json={"text": ""}).status_code == 422
    monkeypatch.setattr(study, "solve_problem", lambda course, text, image: study.Solution.model_validate(
        {**SOLVED, "practice": SOLVED["practice"], "card": SOLVED["card"]}))
    body = client.post("/study/solve", json={"text": "Solve 2x + 3 = 11"}).json()
    assert body["status"] == "ok" and body["solution"]["answer"] == "x = 4"
    assert client.post("/study/solve", json={"image": {"media_type": "image/bmp", "data": PNG}}).status_code == 422

    def off(*args, **kwargs):
        raise study.StudyUnavailable("no credentials")

    monkeypatch.setattr(study, "explain_card", off)
    assert client.post("/study/explain", json={"front": "a", "back": "b"}).json() == {"status": "ai_off"}


def test_external_sharing_is_account_scoped_and_revocable(client, db, monkeypatch):
    off = {"study": False, "sync": False, "moderation": False}
    monkeypatch.setattr(main.ai_client, "status", lambda: {"configured": True, "message_analysis": True})
    monkeypatch.setattr(main, "make_analyzer", lambda: pytest.fail("Unexpected analyzer"))
    assert client.get("/ai/status").json()["choices"] == {**off, "study": True}
    assert client.put("/ai/preferences", json={**off, "study": "true"}).status_code == 422
    assert client.put("/ai/preferences", json=off).json() == off
    assert client.post("/reanalyze").json()["ai"] == "off"
    for endpoint, body in [("quiz", {"topic": "cells"}), ("cards/draft", {"topic": "cells"}),
                           ("resources", {"topic": "cells"}), ("solve", {"text": "2x = 6"}),
                           ("explain", {"front": "x", "back": "3"})]:
        assert client.post("/study/" + endpoint, json=body).json() == {"status": "ai_off"}
    assert client.put("/ai/preferences", json={**off, "sync": True}).is_success
    main.app.dependency_overrides[current_user] = lambda: User(id="second")
    assert client.get("/ai/status").json()["choices"] == off
    assert client.post("/voice", json={"kind":"idea", "text":"Add benches", "day":"2026-12-21"}).status_code == 403
