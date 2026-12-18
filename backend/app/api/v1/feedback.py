"""Citizen resolution feedback endpoints."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.api.v1.complaints import assert_complaint_access
from app.core.constants import ComplaintStatus, UserRole
from app.core.database import get_db
from app.models.complaint import Complaint
from app.models.feedback import Feedback
from app.models.user import User
from app.schemas.complaint import FeedbackCreate, FeedbackResponse
from app.services.notification_service import create_notification

router = APIRouter(prefix="/feedback", tags=["Feedback"])


@router.post("", response_model=FeedbackResponse, status_code=status.HTTP_201_CREATED)
def submit_feedback(
    payload: FeedbackCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Submit 1-5 star feedback for a resolved complaint owned by the citizen."""
    complaint = db.query(Complaint).filter(Complaint.id == payload.complaint_id).first()
    if not complaint:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Complaint not found")

    if current_user.role != UserRole.CITIZEN.value or complaint.citizen_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the citizen who submitted this complaint can rate its resolution",
        )

    if complaint.status != ComplaintStatus.RESOLVED.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Feedback can only be submitted after the complaint is resolved",
        )

    existing = db.query(Feedback).filter(Feedback.complaint_id == complaint.id).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Feedback has already been submitted for this complaint",
        )

    fb = Feedback(
        complaint_id=complaint.id,
        citizen_id=current_user.id,
        rating=payload.rating,
        comments=payload.comments.strip() if payload.comments else None,
    )
    db.add(fb)

    if complaint.assigned_officer_id:
        create_notification(
            db,
            user_id=complaint.assigned_officer_id,
            title=f"Citizen Feedback Received: {complaint.tracking_number}",
            message=f"Citizen rated resolution {payload.rating}/5 stars.",
        )

    db.commit()
    db.refresh(fb)
    return FeedbackResponse.model_validate(fb)


@router.get("/{complaint_id}", response_model=FeedbackResponse)
def get_feedback(
    complaint_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retrieve feedback for an authorized complaint."""
    complaint = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if not complaint:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Complaint not found")
    assert_complaint_access(complaint, current_user)

    fb = db.query(Feedback).filter(Feedback.complaint_id == complaint_id).first()
    if not fb:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Feedback not found")
    return FeedbackResponse.model_validate(fb)
