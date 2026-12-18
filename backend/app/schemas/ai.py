"""AI complaint analysis schemas."""

from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field

from app.core.constants import COMPLAINT_CATEGORIES


CategoryLiteral = Literal[
    "Roads and Infrastructure",
    "Waste Management",
    "Water Supply",
    "Drainage and Sewage",
    "Electricity and Streetlights",
    "Public Health and Sanitation",
    "Traffic and Transportation",
    "Other",
]

PriorityLiteral = Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]


class GeminiAnalysisPayload(BaseModel):
    """Strict structured output contract expected from Google Gemini."""

    category: CategoryLiteral
    priority: PriorityLiteral
    department: str = Field(..., min_length=2, max_length=120)
    language: str = Field(..., min_length=2, max_length=50)
    summary: str = Field(..., min_length=5, max_length=500)
    keywords: List[str] = Field(default_factory=list, max_length=10)
    recommended_action: str = Field(..., min_length=5, max_length=500)
    confidence: float = Field(..., ge=0.0, le=1.0)


class AIAnalysisResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    complaint_id: int
    model_name: str
    detected_category: str
    detected_priority: str
    detected_language: str
    ai_summary: str
    recommended_department: str
    recommended_action: str
    keywords: List[str] = Field(default_factory=list)
    confidence_score: float
    analysis_status: str
    error_message: Optional[str] = None
    created_at: datetime


class AIAnalysisCorrectionRequest(BaseModel):
    detected_category: Optional[str] = None
    detected_priority: Optional[PriorityLiteral] = None
    recommended_department: Optional[str] = Field(None, min_length=2, max_length=120)
    ai_summary: Optional[str] = Field(None, min_length=5, max_length=500)
    recommended_action: Optional[str] = Field(None, min_length=5, max_length=500)
    apply_to_complaint: bool = True

    @classmethod
    def validate_category_value(cls, category: Optional[str]) -> Optional[str]:
        if category is not None and category not in COMPLAINT_CATEGORIES:
            raise ValueError(f"Unsupported category: {category}")
        return category
