import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from backend.database import Base
from backend.models import AnnouncementRecord
from backend.sync import sync_all


@pytest.fixture
def db():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    session = sessionmaker(bind=engine)()
    yield session
    session.close()


def _item(item_id, content="The HOSA exam is on November 20 at 3:30 PM."):
    return {
        "id": item_id,
        "title": "HOSA Exam",
        "content": content,
        "source": "gmail",
        "date_posted": "2026-11-10",
    }


def test_sync_stores_and_analyzes_new_items(db):
    summary = sync_all(db, None, user_id="u1", sources={"gmail": lambda creds: [_item("g1")]})

    assert summary == {"gmail": {"added": 1, "skipped": 0}}
    record = db.get(AnnouncementRecord, ("u1", "g1"))
    assert record.analysis["analyzed"] is True
    assert record.analysis["event_date"] == "2026-11-20"
    assert record.analysis["club"] == "HOSA"


def test_sync_skips_items_already_stored(db):
    sources = {"gmail": lambda creds: [_item("g1")]}
    sync_all(db, None, user_id="u1", sources=sources)
    summary = sync_all(db, None, user_id="u1", sources=sources)

    assert summary == {"gmail": {"added": 0, "skipped": 1}}
    assert db.query(AnnouncementRecord).count() == 1


def test_sync_skips_duplicates_within_one_batch(db):
    sources = {"gmail": lambda creds: [_item("g1"), _item("g1")]}
    summary = sync_all(db, None, user_id="u1", sources=sources)

    assert summary == {"gmail": {"added": 1, "skipped": 1}}


def test_one_failing_source_does_not_stop_the_others(db):
    def broken(creds):
        raise RuntimeError("Classroom API disabled")

    summary = sync_all(db, None, user_id="u1", sources={
        "classroom": broken,
        "gmail": lambda creds: [_item("g1")],
    })

    assert summary["classroom"] == {"error": "Classroom API disabled"}
    assert summary["gmail"] == {"added": 1, "skipped": 0}


def test_extra_source_fields_are_kept_in_analysis(db):
    item = {**_item("c1"), "source": "classroom", "due_date": "2026-11-21", "url": "https://x"}
    sync_all(db, None, user_id="u1", sources={"classroom": lambda creds: [item]})

    analysis = db.get(AnnouncementRecord, ("u1", "c1")).analysis
    assert analysis["due_date"] == "2026-11-21"
    assert analysis["url"] == "https://x"
