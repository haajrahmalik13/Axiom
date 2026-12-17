from sqlalchemy import Column, String, JSON
from backend.database import Base

class AnnouncementRecord(Base):
    __tablename__ = "announcements"

    id = Column(String, primary_key=True)
    title = Column(String, nullable=False)
    content = Column(String, nullable=False)
    source = Column(String, nullable=False)
    date_posted = Column(String, nullable=False)
    priority = Column(String)
    analysis = Column(JSON)

class ReconciliationDecision(Base):
    """A student's answer to a reconciliation proposal, kept so it is never
    asked again and can be undone."""
    __tablename__ = "reconciliation_decisions"

    id = Column(String, primary_key=True)
    action = Column(String, nullable=False)  # apply | keep | separate
    older_id = Column(String, nullable=False)
    newer_id = Column(String, nullable=False)
    decided_at = Column(String, nullable=False)
    undo = Column(JSON)
