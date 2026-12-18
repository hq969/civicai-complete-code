"""Complaint database model."""

from datetime import datetime, timezone
from sqlalchemy import Column, DateTime, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import relationship

from app.core.constants import ComplaintStatus, PriorityLevel
from app.core.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Complaint(Base):
    __tablename__ = "complaints"
    __table_args__ = (
        Index("ix_complaints_status_priority", "status", "priority"),
        Index("ix_complaints_dept_status", "assigned_department_id", "status"),
    )

    id = Column(Integer, primary_key=True, index=True)
    tracking_number = Column(String(32), unique=True, nullable=False, index=True)
    citizen_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=False)
    category = Column(String(100), nullable=False, index=True)
    priority = Column(String(20), nullable=False, default=PriorityLevel.MEDIUM.value, index=True)
    status = Column(String(30), nullable=False, default=ComplaintStatus.SUBMITTED.value, index=True)
    location = Column(String(255), nullable=False)
    ward_number = Column(String(50), nullable=False, index=True)
    assigned_department_id = Column(
        Integer,
        ForeignKey("departments.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    assigned_officer_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    attachment_path = Column(String(500), nullable=True)
    preferred_language = Column(String(30), nullable=False, default="English")
    resolution_notes = Column(Text, nullable=True)
    resolution_evidence_path = Column(String(500), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)
    resolved_at = Column(DateTime(timezone=True), nullable=True)

    citizen = relationship(
        "User",
        back_populates="submitted_complaints",
        foreign_keys=[citizen_id],
    )
    assigned_department = relationship("Department", back_populates="complaints")
    assigned_officer = relationship(
        "User",
        back_populates="assigned_complaints",
        foreign_keys=[assigned_officer_id],
    )
    ai_analysis = relationship(
        "AIAnalysis",
        back_populates="complaint",
        uselist=False,
        cascade="all, delete-orphan",
    )
    history = relationship(
        "ComplaintHistory",
        back_populates="complaint",
        order_by="ComplaintHistory.created_at.asc()",
        cascade="all, delete-orphan",
    )
    feedback = relationship(
        "Feedback",
        back_populates="complaint",
        uselist=False,
        cascade="all, delete-orphan",
    )
