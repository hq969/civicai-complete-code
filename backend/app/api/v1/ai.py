"""AI analysis endpoints for triggering, viewing, and reviewing Gemini triage."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, require_roles
from app.api.v1.complaints import assert_complaint_access
from app.core.constants import COMPLAINT_CATEGORIES, UserRole
from app.core.database import get_db
from app.models.ai_analysis import AIAnalysis
from app.models.complaint import Complaint
from app.models.user import User
from app.schemas.ai import AIAnalysisCorrectionRequest, AIAnalysisResponse
from app.services.ai_service import run_and_persist_analysis

router = APIRouter(prefix="/ai", tags=["AI Intelligence"])


@router.post("/analyze/{complaint_id}", response_model=AIAnalysisResponse)
def analyze_complaint(
    complaint_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Run or retry Google Gemini AI complaint analysis for a complaint."""
    complaint = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if not complaint:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Complaint not found")
    assert_complaint_access(complaint, current_user)
    record = run_and_persist_analysis(db, complaint)
    return AIAnalysisResponse.model_validate(record)


@router.get("/analysis/{complaint_id}", response_model=AIAnalysisResponse)
def get_complaint_analysis(
    complaint_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retrieve stored AI analysis for a complaint."""
    complaint = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if not complaint:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Complaint not found")
    assert_complaint_access(complaint, current_user)

    analysis = db.query(AIAnalysis).filter(AIAnalysis.complaint_id == complaint_id).first()
    if not analysis:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="AI analysis not found for this complaint")
    return AIAnalysisResponse.model_validate(analysis)


@router.patch("/analysis/{complaint_id}", response_model=AIAnalysisResponse)
def correct_ai_analysis(
    complaint_id: int,
    payload: AIAnalysisCorrectionRequest,
    _admin: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    """Allow an administrator to review and override AI-generated classification fields."""
    complaint = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if not complaint:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Complaint not found")

    analysis = db.query(AIAnalysis).filter(AIAnalysis.complaint_id == complaint_id).first()
    if not analysis:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="AI analysis not found")

    if payload.detected_category is not None:
        if payload.detected_category not in COMPLAINT_CATEGORIES:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid category")
        analysis.detected_category = payload.detected_category
        if payload.apply_to_complaint:
            complaint.category = payload.detected_category

    if payload.detected_priority is not None:
        analysis.detected_priority = payload.detected_priority
        if payload.apply_to_complaint:
            complaint.priority = payload.detected_priority

    if payload.recommended_department is not None:
        analysis.recommended_department = payload.recommended_department

    if payload.ai_summary is not None:
        analysis.ai_summary = payload.ai_summary

    if payload.recommended_action is not None:
        analysis.recommended_action = payload.recommended_action

    db.commit()
    db.refresh(analysis)
    return AIAnalysisResponse.model_validate(analysis)
