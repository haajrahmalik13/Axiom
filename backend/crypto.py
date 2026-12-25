"""Encrypt Google tokens before they go in the database.

A refresh token lets whoever holds it read a student's Gmail, so it is never
stored in plain text. The key comes from AXIOM_SECRET_KEY, or is created once
in database/secret.key (gitignored, readable only by you). Losing the key
just means everyone signs in again.
"""

import os
from pathlib import Path

from cryptography.fernet import Fernet, InvalidToken

KEY_FILE = Path(__file__).resolve().parent.parent / "database" / "secret.key"


def _fernet():
    key = os.getenv("AXIOM_SECRET_KEY")
    if not key:
        if not KEY_FILE.exists():
            KEY_FILE.parent.mkdir(exist_ok=True)
            # Private from the moment it exists, not a moment later.
            with os.fdopen(os.open(KEY_FILE, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb") as f:
                f.write(Fernet.generate_key())
        key = KEY_FILE.read_text().strip()
    return Fernet(key)


def encrypt(text: str) -> str:
    return _fernet().encrypt(text.encode()).decode()


def decrypt(token: str) -> str | None:
    """The original text, or None if the key changed or the data was altered."""
    try:
        return _fernet().decrypt(token.encode()).decode()
    except InvalidToken:
        return None
