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