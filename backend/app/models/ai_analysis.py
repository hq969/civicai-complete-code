"""AI Analysis database model."""

from datetime import datetime, timezone
from sqlalchemy import JSON, Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.core.constants import AnalysisStatus
from app.core.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class AIAnalysis(Base):
    __tablename__ = "ai_analyses"

    id = Column(Integer, primary_key=True, index=True)
    complaint_id = Column(
        Integer,
        ForeignKey("complaints.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
        index=True,
    )
    model_name = Column(String(100), nullable=False)
    detected_category = Column(String(100), nullable=False)
    detected_priority = Column(String(20), nullable=False)
    detected_language = Column(String(50), nullable=False)
    ai_summary = Column(Text, nullable=False)
    recommended_department = Column(String(120), nullable=False)
    recommended_action = Column(Text, nullable=False)
    keywords = Column(JSON, nullable=False, default=list)
    confidence_score = Column(Float, nullable=False, default=0.0)
    analysis_status = Column(String(20), nullable=False, default=AnalysisStatus.PENDING.value)
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    complaint = relationship("Complaint", back_populates="ai_analysis")
