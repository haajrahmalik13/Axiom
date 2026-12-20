"""Exercise setup and both AI paths without real credentials or network calls."""

import json
from unittest.mock import MagicMock

import anthropic
import pytest

from backend import ai_client, ai_usage, ai_analysis, setup_ai, study


@pytest.fixture
def local(monkeypatch, tmp_path):
    monkeypatch.setattr(ai_usage, "PAUSE_FILE", tmp_path / "paused")
    monkeypatch.setattr(ai_usage, "LEDGER", tmp_path / "usage.db")
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    monkeypatch.delenv("ANTHROPIC_AUTH_TOKEN", raising=False)
    monkeypatch.setattr(ai_client, "sys", MagicMock(platform="darwin"))
    ring = MagicMock()
    ring.get_password.return_value = None
    monkeypatch.setattr(ai_client, "keychain", lambda: ring)
    sdk = MagicMock()
    sdk.return_value.__enter__.return_value = sdk.return_value
    monkeypatch.setattr(anthropic, "Anthropic", sdk)
    return ring, sdk


@pytest.mark.parametrize("sync", [False, True])
def test_setup_verifies_model_and_respects_mode(local, sync):
    ring, sdk = local
    setup_ai.save("sk-ant-example", sync)
    sdk.return_value.models.retrieve.assert_called_once_with(ai_client.MODEL)
    sdk.return_value.beta.messages.create.assert_not_called()
    ring.get_password.return_value = ring.set_password.call_args.args[2]
    assert ai_client.status() == {"configured": True, "message_analysis": sync}
    ai_client.connect()
    assert sdk.call_args.kwargs["api_key"] == "sk-ant-example"
    analyzer, reason = ai_analysis.make_analyzer()
    assert bool(analyzer) is sync
    assert bool(reason) is not sync
    assert sdk.return_value.models.retrieve.call_count == 1 + int(sync)


def test_rejected_key_never_replaces_existing_key_or_leaks_error(local):
    ring, sdk = local
    sdk.return_value.models.retrieve.side_effect = anthropic.AnthropicError("sensitive")
    with pytest.raises(ai_client.Unavailable) as failure:
        setup_ai.save("sk-ant-example", True)
    assert "sensitive" not in str(failure.value)
    ring.set_password.assert_not_called()


def test_study_and_sync_fail_safely_when_keychain_is_unavailable(local):
    ring, sdk = local
    ring.get_password.side_effect = RuntimeError("sensitive")
    assert ai_client.status() == {"configured": False, "message_analysis": False}
    with pytest.raises(study.StudyUnavailable):
        study.make_quiz(None, "Math", 3)
    with pytest.raises(study.StudyUnavailable):
        study.draft_cards(None, "Math", 3)
    with pytest.raises(study.StudyUnavailable):
        study.find_resources(None, "Math")
    analyzer, reason = ai_analysis.make_analyzer()
    assert analyzer is None and "sensitive" not in reason
    sdk.assert_not_called()


def test_explicit_server_key_takes_precedence(local, monkeypatch):
    ring, sdk = local
    monkeypatch.setenv("ANTHROPIC_API_KEY", "example")
    ai_client.connect()
    ring.get_password.assert_not_called()
    sdk.assert_called_once_with(max_retries=0)


def test_corrupt_mode_never_enables_sync(local):
    ring, sdk = local
    ring.get_password.return_value = json.dumps({"key": "example", "sync": "false"})
    assert not ai_client.status()["message_analysis"]
    sdk.assert_not_called()


def test_pause_skips_credentials_and_api(local):
    ring, sdk = local
    ai_usage.PAUSE_FILE.touch()
    assert not ai_client.status()["configured"]
    with pytest.raises(study.StudyUnavailable):
        study.make_quiz("Math", "Quadratics", 3)
    assert ai_analysis.make_analyzer()[0] is None
    sdk.assert_not_called()
    ring.get_password.assert_not_called()


def test_limit_is_atomic_and_independent_by_feature(local, monkeypatch):
    from concurrent.futures import ThreadPoolExecutor

    monkeypatch.setitem(ai_usage.LIMITS, "challenge", 2)

    def attempt(_):
        try:
            ai_usage.reserve("challenge")
            return True
        except ai_usage.LimitReached:
            return False

    with ThreadPoolExecutor(6) as pool:
        assert sum(pool.map(attempt, range(12))) == 2
    assert ai_usage.remaining()["challenge"] == 0
    assert ai_usage.remaining()["quiz"] == ai_usage.LIMITS["quiz"]
    import sqlite3
    with sqlite3.connect(ai_usage.LEDGER) as db:
        db.execute("UPDATE usage SET day='2000-01-01'")
    assert ai_usage.remaining()["challenge"] == 2
    ai_usage.reserve("challenge")
    assert ai_usage.remaining()["challenge"] == 1


def test_spent_quota_blocks_dispatch(local, monkeypatch):
    ring, sdk = local
    ring.get_password.return_value = json.dumps({"key": "example", "sync": False})
    monkeypatch.setitem(ai_usage.LIMITS, "challenge", 0)
    with pytest.raises(ai_usage.LimitReached):
        study.make_quiz("Math", "Quadratics", 3, challenge=True)
    sdk.return_value.beta.messages.create.assert_not_called()
