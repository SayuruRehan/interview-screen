from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import relationship

from app.database import Base


class Snapshot(Base):
    __tablename__ = "snapshots"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Integer, ForeignKey("sessions.id"), nullable=False, index=True)
    question_id = Column(Integer, ForeignKey("questions.id"), nullable=True)
    image_path = Column(String, nullable=False)
    captured_at = Column(DateTime, default=datetime.utcnow)

    session = relationship("InterviewSession", back_populates="snapshots")
    question = relationship("Question")
