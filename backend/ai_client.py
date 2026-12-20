"""One server-side Claude configuration for Study Hub and message extraction."""

import json
import os
import sys

import anthropic

from backend import ai_usage

MODEL = os.getenv("AXIOM_MODEL", "claude-sonnet-5-5")
QUICK_MODEL = os.getenv("AXIOM_QUICK_MODEL", os.getenv("AXIOM_MODEL", "claude-haiku-5-5"))
CHALLENGE_MODEL = os.getenv("AXIOM_CHALLENGE_MODEL", os.getenv("AXIOM_MODEL", "claude-opus-5-5"))
SERVICE = "Axiom AI"
ACCOUNT = "Claude API"


class Unavailable(Exception):
    """Safe to report without exposing provider errors or credentials."""


def keychain():
    # Explicit backend: never fall back to a plaintext keyring.
    from keyring.backends.macOS import Keyring
    return Keyring()


def _local_settings():
    if sys.platform != "darwin" or os.getenv("ANTHROPIC_API_KEY") or os.getenv("ANTHROPIC_AUTH_TOKEN"):
        return None
    try:
        raw = keychain().get_password(SERVICE, ACCOUNT)
        if raw is None:
            return None
        saved = json.loads(raw)
        if not isinstance(saved["key"], str) or not saved["key"].strip() or type(saved["sync"]) is not bool:
            raise ValueError()
        return saved
    except ImportError:
        # Existing installs without the Mac dependency can still use the SDK.
        return None
    except Exception:
        raise Unavailable("Could not read the Axiom AI entry in Keychain.") from None


def _connection():
    if ai_usage.paused():
        raise Unavailable("Live AI is paused.")
    saved = _local_settings()
    try:
        if saved:
            client = anthropic.Anthropic(api_key=saved["key"], base_url="https://api.anthropic.com", max_retries=0)
            return client, saved["sync"]
        client = anthropic.Anthropic(max_retries=0)
        if not (client.api_key or client.auth_token or getattr(client, "credentials", None)):
            raise Unavailable("Claude is not configured.")
        return client, True
    except (anthropic.AnthropicError, TypeError, ValueError):
        raise Unavailable("Check the server’s Claude configuration.") from None


def connect(*, analysis=False, feature=None):
    client, sync = _connection()
    if analysis and not sync:
        client.close()
        raise Unavailable("Message analysis is off. Study Hub can still use Claude.")
    if feature:
        try:
            ai_usage.reserve(feature)
        except ai_usage.LimitReached:
            client.close()
            raise
    return client


def status():
    """Local configuration only. Opening settings must never submit a prompt."""
    try:
        client, sync = _connection()
    except Unavailable:
        return {"configured": False, "message_analysis": False}
    client.close()
    return {"configured": True, "message_analysis": sync}
