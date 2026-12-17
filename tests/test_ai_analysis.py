import json
from datetime import date
from types import SimpleNamespace

import anthropic
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend import ai_analysis
from backend.ai_analysis import Analyzer, Extraction, describe, merge, score_priority
from backend.database import Base
from backend.models import AnnouncementRecord
from backend.sync import reanalyze, sync_all

TODAY = date(2026, 12, 16)  # a Wednesday

FACTS = {
    "relevance": "school",
    "category": "club",
    "summary": "Clash of Clubs tournament in the gym tomorrow 3-4 pm.",
    "organization": "TSAC",
    "event_date": "2026-12-17",
    "start_time": "15:00",
    "end_time": "16:00",
    "deadline": None,
    "deadline_label": None,
    "location": "Gym",
    "actions": [],
    "effort": "none",
}

ITEM = {
    "id": "slide-1",
    "title": "Clash of Clubs",
    "content": "Come by TOMORROW from 3 to 4pm in the gym!",
    "source": "announcements",
    "date_posted": "2026-12-16",
    "school": "Trudeau HS",
}


class FakeClient:
    """Stands in for anthropic.Anthropic: returns canned responses."""

    def __init__(self, answer=None, stop_reason="end_turn", error=None):
        self.calls = []
        self.answer, self.stop_reason, self.error = answer, stop_reason, error
        self.beta = SimpleNamespace(messages=SimpleNamespace(create=self._create))

    def _create(self, **kwargs):
        self.calls.append(kwargs)
        if self.error:
            raise self.error
        text = self.answer if isinstance(self.answer, str) else json.dumps(self.answer)
        return SimpleNamespace(
            stop_reason=self.stop_reason,
            content=[SimpleNamespace(type="thinking", thinking=""),
                     SimpleNamespace(type="text", text=text)],
        )


def _facts(**changes):
    return Extraction.model_validate({**FACTS, **changes})


# Asking Claude

def test_extract_sends_schema_effort_and_fallback():
    client = FakeClient(FACTS)
    Analyzer(client, model="m", effort="low").extract(ITEM, TODAY)

    call = client.calls[0]
    assert call["model"] == "m"
    assert call["output_config"]["effort"] == "low"
    assert call["output_config"]["format"]["schema"] is ai_analysis.OUTPUT_SCHEMA
    assert call["fallbacks"] == "default"
    assert "server-side-fallback-2026-07-01" in call["betas"]


def test_item_text_is_described_with_dates_and_context():
    text = describe({**ITEM, "due_date": "2026-12-18"}, TODAY)
    assert "Today: 2026-12-16 (Wednesday)" in text
    assert "Posted: 2026-12-16 (Wednesday)" in text
    assert "Source: School daily announcement slide" in text
    assert "School: Trudeau HS" in text
    assert "Known due date: 2026-12-18" in text
    assert "<item>" in text and "TOMORROW from 3 to 4pm" in text


def test_long_content_is_capped():
    text = describe({**ITEM, "content": "x" * 50_000}, TODAY)
    assert text.count("x") <= ai_analysis.MAX_CONTENT_CHARS + 5


def test_analyze_merges_facts_and_scores_priority():
    result = Analyzer(FakeClient(FACTS)).analyze(ITEM, TODAY)

    assert result["analyzed_by"] == "ai"
    assert result["category"] == "club"
    assert result["club"] == "TSAC"
    assert result["event_date"] == "2026-12-17"
    assert result["event_time"] == "15:00"
    assert result["location"] == "Gym"
    assert result["school"] == "Trudeau HS"   # source fields are kept
    assert result["priority"] == "medium"     # tomorrow, nothing to do


@pytest.mark.parametrize("client, reason", [
    (FakeClient(FACTS, stop_reason="refusal"), "declined"),
    (FakeClient(FACTS, stop_reason="max_tokens"), "cut off"),
    (FakeClient("not json"), "Unexpected answer"),
    (FakeClient({**FACTS, "relevance": "maybe"}), "Unexpected answer"),
    (FakeClient(error=anthropic.APIConnectionError(request=None)), "API error"),
])
def test_failures_keep_rule_analysis(client, reason):
    item = {**ITEM, "priority": "low", "category": "club"}
    result = Analyzer(client).analyze(item, TODAY)

    assert result["analyzed_by"] == "rules"
    assert reason in result["ai_error"]
    assert result["priority"] == "low"


def test_bad_dates_and_times_from_the_model_are_dropped():
    facts = _facts(event_date="December 17", deadline="2026-13-01", start_time="3pm", end_time="25:00")
    assert facts.event_date is None and facts.deadline is None
    assert facts.start_time is None and facts.end_time is None


def test_times_are_normalized():
    assert _facts(start_time="9:05").start_time == "09:05"


# Merging

def test_known_due_date_fills_missing_deadline():
    result = merge({**ITEM, "due_date": "2026-12-18"}, _facts(), TODAY)
    assert result["deadline"] == "2026-12-18"
    assert result["registration_deadline"] == "2026-12-18"


def test_old_ai_error_is_cleared_on_success():
    assert "ai_error" not in merge({**ITEM, "ai_error": "old"}, _facts(), TODAY)


# Priority (Axiom's own rules)

def _score(**fields):
    base = {"relevance": "school", "category": "event", "effort": "none",
            "requires_action": False, "deadline": None, "event_date": None}
    return score_priority({**base, **fields}, TODAY)


@pytest.mark.parametrize("fields, expected", [
    ({"relevance": "noise"}, "ignore"),
    ({"relevance": "personal", "deadline": "2026-12-16"}, "low"),
    ({"category": "assignment", "deadline": "2026-12-17"}, "high"),      # due tomorrow
    ({"category": "test", "event_date": "2026-12-19"}, "high"),          # test in 3 days
    ({"category": "test", "event_date": "2026-12-22"}, "medium"),        # test in 6 days
    ({"requires_action": True, "deadline": "2026-12-16"}, "high"),       # act today
    ({"requires_action": True, "deadline": "2026-12-21"}, "medium"),
    ({"event_date": "2026-12-17"}, "medium"),                            # event tomorrow
    ({"event_date": "2026-12-30"}, "low"),
    ({"event_date": "2026-12-10"}, "expired"),
    ({"relevance": "opportunity", "deadline": "2027-02-01"}, "medium"),  # far-off application
    ({"relevance": "opportunity", "requires_action": True}, "medium"),
    ({}, "low"),
])
def test_priority(fields, expected):
    assert _score(**fields) == expected


def test_past_event_with_future_deadline_is_not_expired():
    assert _score(event_date="2026-12-01", deadline="2026-12-17", requires_action=True) == "high"


# Sync and re-analysis

@pytest.fixture
def db():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False},
                           poolclass=StaticPool)
    Base.metadata.create_all(bind=engine)
    session = sessionmaker(bind=engine)()
    yield session
    session.close()


class FakeAnalyzer:
    def __init__(self):
        self.seen = []

    def analyze(self, item, today=None):
        self.seen.append(item["id"])
        return merge(item, _facts(), TODAY)


def test_sync_runs_ai_on_new_items_only(db):
    analyzer = FakeAnalyzer()
    sources = {"announcements": lambda creds: [ITEM]}
    sync_all(db, None, user_id="u1", sources=sources, analyzer=analyzer)
    sync_all(db, None, user_id="u1", sources=sources, analyzer=analyzer)

    assert analyzer.seen == ["slide-1"]
    assert db.get(AnnouncementRecord, ("u1", "slide-1")).analysis["analyzed_by"] == "ai"


def test_reanalyze_upgrades_rule_only_items(db):
    sync_all(db, None, user_id="u1", sources={"announcements": lambda creds: [ITEM]})
    assert db.get(AnnouncementRecord, ("u1", "slide-1")).analysis["analyzed_by"] == "rules"

    assert reanalyze(db, FakeAnalyzer(), user_id="u1") == {"analyzed": 1, "failed": 0}
    record = db.get(AnnouncementRecord, ("u1", "slide-1"))
    assert record.analysis["analyzed_by"] == "ai"
    assert record.priority == "medium"
    assert record.analysis["school"] == "Trudeau HS"

    assert reanalyze(db, FakeAnalyzer(), user_id="u1") == {"analyzed": 0, "failed": 0}
    assert reanalyze(db, FakeAnalyzer(), user_id="u1", everything=True) == {"analyzed": 1, "failed": 0}
