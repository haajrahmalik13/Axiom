from pathlib import Path

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import sessionmaker, DeclarativeBase

DATABASE_URL = "sqlite:///./database/axiom.db"
DATA_DIR = Path("database")


def lock_down(folder: Path = DATA_DIR):
    """Only this computer account can open PETHS Bulletin's data folder.

    Saved school messages are plain text, so other accounts on the same
    computer must not be able to read the database or the encryption key.
    """
    try:
        folder.mkdir(exist_ok=True)
        folder.chmod(0o700)
        for path in folder.iterdir():
            if path.is_file():
                path.chmod(0o600)
    except OSError:
        pass  # a read-only or unusual disk: the app still runs

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False}
)

SessionLocal = sessionmaker(bind=engine)

class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()

    try:
        yield db
    finally:
        db.close()


# Tables that gained an owner when PETHS Bulletin went multi-user.
OWNED_TABLES = ("announcements", "reconciliation_decisions")
UNCLAIMED = ""  # owner of rows saved before sign-in existed
# Columns added after a table first shipped: (table, column, SQL type and default).
ADDED_COLUMNS = (("voice_posts", "audience", "VARCHAR NOT NULL DEFAULT 'everyone'"),)


def prepare(bind):
    """Create missing tables and upgrade ones saved by an older PETHS Bulletin.

    Older databases have no user_id column. SQLite can't change a primary
    key in place, so each such table is renamed, recreated with the new key,
    and its rows copied over as unclaimed (see accounts.claim_legacy).
    """
    old = [t for t in OWNED_TABLES
           if inspect(bind).has_table(t)
           and "user_id" not in {c["name"] for c in inspect(bind).get_columns(t)}]
    with bind.begin() as conn:
        for table in old:
            conn.execute(text(f"ALTER TABLE {table} RENAME TO {table}_before_users"))
    Base.metadata.create_all(bind=bind)
    with bind.begin() as conn:
        for table, column, kind in ADDED_COLUMNS:
            if column not in {c["name"] for c in inspect(conn).get_columns(table)}:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {kind}"))
        for table in old:
            columns = [c["name"] for c in inspect(conn).get_columns(f"{table}_before_users")]
            names = ", ".join(columns)
            conn.execute(text(
                f"INSERT INTO {table} (user_id, {names}) "
                f"SELECT :owner, {names} FROM {table}_before_users"), {"owner": UNCLAIMED})
            conn.execute(text(f"DROP TABLE {table}_before_users"))
