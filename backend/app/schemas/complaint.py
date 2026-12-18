"""Complaint, history, and feedback schemas."""

from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.constants import COMPLAINT_CATEGORIES, ComplaintStatus, PriorityLevel
from app.schemas.ai import AIAnalysisResponse


class FeedbackCreate(BaseModel):
    complaint_id: int
    rating: int = Field(..., ge=1, le=5)
    comments: Optional[str] = Field(None, max_length=1000)


class FeedbackResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    complaint_id: int
    citizen_id: int
    rating: int
    comments: Optional[str] = None
    created_at: datetime


class ComplaintHistoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    complaint_id: int
    previous_status: Optional[str] = None
    new_status: str
    updated_by: Optional[int] = None
    updated_by_name: Optional[str] = None
    remarks: Optional[str] = None
    created_at: datetime


class ComplaintCreate(BaseModel):
    title: str = Field(..., min_length=5, max_length=255)
    description: str = Field(..., min_length=10, max_length=5000)
    category: str = Field(..., min_length=2, max_length=100)
    location: str = Field(..., min_length=3, max_length=255)
    ward_number: str = Field(..., min_length=1, max_length=50)
    preferred_language: str = Field(default="English", max_length=30)

    @field_validator("category")
    @classmethod
    def validate_category(cls, v: str) -> str:
        if v not in COMPLAINT_CATEGORIES:
            raise ValueError(f"Category must be one of: {', '.join(COMPLAINT_CATEGORIES)}")
        return v

    @field_validator("preferred_language")
    @classmethod
    def validate_language(cls, v: str) -> str:
        cleaned = v.strip()
        if cleaned not in {"English", "Hindi", "en", "hi"}:
            raise ValueError("Preferred language must be English or Hindi")
        return "Hindi" if cleaned in {"Hindi", "hi"} else "English"


class ComplaintUpdate(BaseModel):
    status: Optional[ComplaintStatus] = None
    priority: Optional[PriorityLevel] = None
    category: Optional[str] = None
    assigned_department_id: Optional[int] = None
    assigned_officer_id: Optional[int] = None
    remarks: Optional[str] = Field(None, max_length=1000)
    resolution_notes: Optional[str] = Field(None, max_length=2000)

    @field_validator("category")
    @classmethod
    def validate_category(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in COMPLAINT_CATEGORIES:
            raise ValueError(f"Category must be one of: {', '.join(COMPLAINT_CATEGORIES)}")
        return v


class ComplaintReopenRequest(BaseModel):
    reason: str = Field(..., min_length=5, max_length=1000)


class ComplaintResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    tracking_number: str
    citizen_id: int
    citizen_name: Optional[str] = None
    title: str
    description: str
    category: str
    priority: str
    status: str
    location: str
    ward_number: str
    assigned_department_id: Optional[int] = None
    assigned_department_name: Optional[str] = None
    assigned_officer_id: Optional[int] = None
    assigned_officer_name: Optional[str] = None
    attachment_path: Optional[str] = None
    preferred_language: str
    resolution_notes: Optional[str] = None
    resolution_evidence_path: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    resolved_at: Optional[datetime] = None
    ai_analysis: Optional[AIAnalysisResponse] = None
    history: List[ComplaintHistoryResponse] = Field(default_factory=list)
    feedback: Optional[FeedbackResponse] = None


class ComplaintListResponse(BaseModel):
    items: List[ComplaintResponse]
    total: int
    page: int
    page_size: int
    total_pages: int
