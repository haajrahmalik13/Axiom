"""Local safety limits shared by all users of this server. No prompts or identities."""

from contextlib import closing
from datetime import date
import os
from pathlib import Path
import sqlite3

# A separate database lets parallel sync workers reserve calls even during a
# transaction on the student database. Only keep the current day per feature.
DIRECTORY = Path(__file__).resolve().parents[1] / "database"
PAUSE_FILE = DIRECTORY / "ai-paused"
LEDGER = DIRECTORY / "ai-usage.db"
LIMITS = {
    feature: max(0, int(os.getenv(f"AXIOM_MAX_{feature.upper()}_PER_DAY", default)))
    for feature, default in {"quiz": 10, "challenge": 1, "cards": 12, "resources": 2, "analysis": 50,
                             "solve": 8, "explain": 20, "voice": 60}.items()
}


class LimitReached(Exception):
    pass


def paused():
    return PAUSE_FILE.exists()


def _open():
    db = sqlite3.connect(LEDGER, timeout=5)
    db.execute("CREATE TABLE IF NOT EXISTS usage (feature TEXT PRIMARY KEY, day TEXT, attempts INTEGER)")
    return db


def reserve(feature):
    """Count attempts before dispatch, including retries initiated by a user."""
    cap = LIMITS[feature]
    if paused():
        raise LimitReached("Live AI is paused. You can still use the built-in practice sets.")
    if cap:
        try:
            with closing(_open()) as db, db:
                result = db.execute("""
                    INSERT INTO usage VALUES (?, ?, 1)
                    ON CONFLICT(feature) DO UPDATE SET
                        day = excluded.day,
                        attempts = CASE WHEN day = excluded.day THEN attempts + 1 ELSE 1 END
                    WHERE day != excluded.day OR attempts < ?
                """, (feature, date.today().isoformat(), cap))
                if result.rowcount:
                    return
        except sqlite3.Error:
            raise LimitReached("Couldn’t check today’s AI limit. Try again later.") from None
    raise LimitReached("Today’s AI limit for this activity has been reached. Try again tomorrow.")


def remaining():
    with closing(_open()) as db:
        used = dict(db.execute("SELECT feature, attempts FROM usage WHERE day = ?", (date.today().isoformat(),)))
    return {name: max(0, cap - used.get(name, 0)) for name, cap in LIMITS.items()}
