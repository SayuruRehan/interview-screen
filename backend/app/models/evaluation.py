import enum
from datetime import datetime

from sqlalchemy import Column, DateTime, Enum, ForeignKey, Integer, Text
from sqlalchemy.orm import relationship

from app.database import Base


class FitLevel(str, enum.Enum):
    strong = "strong"
    maybe = "maybe"
    not_a_fit = "not_a_fit"


class Evaluation(Base):
    __tablename__ = "evaluations"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Integer, ForeignKey("sessions.id"), nullable=False)
    question_id = Column(Integer, ForeignKey("questions.id"), nullable=True)  # NULL = overall
    score = Column(Integer, nullable=True)
    reasoning = Column(Text, nullable=True)
    overall_fit = Column(Enum(FitLevel), nullable=True)
    recommendation = Column(Text, nullable=True)
    resume_alignment = Column(Text, nullable=True)
    # Per-question extended fields
    language_score = Column(Integer, nullable=True)
    language_assessment = Column(Text, nullable=True)
    strengths = Column(Text, nullable=True)       # JSON array stored as string
    weaknesses = Column(Text, nullable=True)      # JSON array stored as string
    # Overall extended fields
    executive_summary = Column(Text, nullable=True)
    global_scores = Column(Text, nullable=True)   # JSON object stored as string
    created_at = Column(DateTime, default=datetime.utcnow)

    session = relationship("InterviewSession", back_populates="evaluations")
    question = relationship("Question")
