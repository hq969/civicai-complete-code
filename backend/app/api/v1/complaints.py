"""Complaint submission, tracking, assignment, and resolution endpoints."""

from datetime import datetime, timezone
import math
from typing import List, Optional
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, Request, UploadFile, File, status
from pydantic import ValidationError
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user, require_roles
from app.core.constants import ComplaintStatus, PriorityLevel, UserRole
from app.core.database import get_db
from app.models.complaint import Complaint
from app.models.complaint_history import ComplaintHistory
from app.models.department import Department
from app.models.user import User
from app.schemas.ai import AIAnalysisResponse
from app.schemas.complaint import (
    ComplaintCreate,
    ComplaintHistoryResponse,
    ComplaintListResponse,
    ComplaintReopenRequest,
    ComplaintResponse,
    ComplaintUpdate,
    FeedbackResponse,
)
from app.services.ai_service import run_and_persist_analysis
from app.services.file_service import save_uploaded_image
from app.services.notification_service import create_notification

router = APIRouter(prefix="/complaints", tags=["Complaints"])


def generate_tracking_number() -> str:
    """Generate a unique human-readable Raipur complaint tracking reference."""
    year = datetime.now(timezone.utc).year
    suffix = uuid.uuid4().hex[:6].upper()
    return f"RPR-{year}-{suffix}"


def _complaint_query_with_relations(db: Session):
    return db.query(Complaint).options(
        joinedload(Complaint.citizen),
        joinedload(Complaint.assigned_department),
        joinedload(Complaint.assigned_officer),
        joinedload(Complaint.ai_analysis),
        joinedload(Complaint.history).joinedload(ComplaintHistory.actor),
        joinedload(Complaint.feedback),
    )


def assert_complaint_access(complaint: Complaint, user: User) -> None:
    """Enforce strict role-based isolation on complaint access."""
    if user.role == UserRole.ADMIN.value:
        return
    if user.role == UserRole.CITIZEN.value:
        if complaint.citizen_id != user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not authorized to access another citizen's complaint",
            )
        return
    if user.role == UserRole.OFFICER.value:
        if not user.department_id or complaint.assigned_department_id != user.department_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only access complaints assigned to your department",
            )
        return
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")


def serialize_complaint(complaint: Complaint) -> ComplaintResponse:
    history_items = [
        ComplaintHistoryResponse(
            id=h.id,
            complaint_id=h.complaint_id,
            previous_status=h.previous_status,
            new_status=h.new_status,
            updated_by=h.updated_by,
            updated_by_name=h.actor.full_name if h.actor else None,
            remarks=h.remarks,
            created_at=h.created_at,
        )
        for h in sorted(complaint.history, key=lambda x: x.created_at)
    ]

    return ComplaintResponse(
        id=complaint.id,
        tracking_number=complaint.tracking_number,
        citizen_id=complaint.citizen_id,
        citizen_name=complaint.citizen.full_name if complaint.citizen else None,
        title=complaint.title,
        description=complaint.description,
        category=complaint.category,
        priority=complaint.priority,
        status=complaint.status,
        location=complaint.location,
        ward_number=complaint.ward_number,
        assigned_department_id=complaint.assigned_department_id,
        assigned_department_name=(
            complaint.assigned_department.department_name if complaint.assigned_department else None
        ),
        assigned_officer_id=complaint.assigned_officer_id,
        assigned_officer_name=complaint.assigned_officer.full_name if complaint.assigned_officer else None,
        attachment_path=complaint.attachment_path,
        preferred_language=complaint.preferred_language,
        resolution_notes=complaint.resolution_notes,
        resolution_evidence_path=complaint.resolution_evidence_path,
        created_at=complaint.created_at,
        updated_at=complaint.updated_at,
        resolved_at=complaint.resolved_at,
        ai_analysis=(
            AIAnalysisResponse.model_validate(complaint.ai_analysis) if complaint.ai_analysis else None
        ),
        history=history_items,
        feedback=FeedbackResponse.model_validate(complaint.feedback) if complaint.feedback else None,
    )


async def _parse_complaint_submission(request: Request) -> tuple[ComplaintCreate, Optional[UploadFile]]:
    """Support both JSON and multipart/form-data complaint submissions."""
    content_type = (request.headers.get("content-type") or "").lower()
    if "multipart/form-data" in content_type:
        form = await request.form()
        raw_data = {
            "title": str(form.get("title", "")),
            "description": str(form.get("description", "")),
            "category": str(form.get("category", "")),
            "location": str(form.get("location", "")),
            "ward_number": str(form.get("ward_number", "")),
            "preferred_language": str(form.get("preferred_language", "English")),
        }
        upload = form.get("image")
        image_file = upload if hasattr(upload, "filename") and getattr(upload, "filename", None) else None
    else:
        try:
            raw_data = await request.json()
        except Exception:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid JSON request body")
        image_file = None

    try:
        validated = ComplaintCreate.model_validate(raw_data)
    except ValidationError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=exc.errors())

    return validated, image_file


@router.post("", response_model=ComplaintResponse, status_code=status.HTTP_201_CREATED)
async def create_complaint(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Submit a new civic complaint (JSON or multipart with image attachment).
    Persists complaint before running Gemini AI analysis so AI failures never lose data.
    """
    payload, image_file = await _parse_complaint_submission(request)

    attachment_path: Optional[str] = None
    if image_file is not None:
        attachment_path = await save_uploaded_image(image_file, subdir="complaints")

    tracking_number = generate_tracking_number()
    while db.query(Complaint).filter(Complaint.tracking_number == tracking_number).first():
        tracking_number = generate_tracking_number()

    complaint = Complaint(
        tracking_number=tracking_number,
        citizen_id=current_user.id,
        title=payload.title.strip(),
        description=payload.description.strip(),
        category=payload.category,
        priority=PriorityLevel.MEDIUM.value,
        status=ComplaintStatus.SUBMITTED.value,
        location=payload.location.strip(),
        ward_number=payload.ward_number.strip(),
        attachment_path=attachment_path,
        preferred_language=payload.preferred_language,
    )
    db.add(complaint)
    db.flush()

    db.add(
        ComplaintHistory(
            complaint_id=complaint.id,
            previous_status=None,
            new_status=ComplaintStatus.SUBMITTED.value,
            updated_by=current_user.id,
            remarks="Complaint registered by citizen.",
        )
    )
    create_notification(
        db,
        user_id=current_user.id,
        title=f"Complaint Submitted: {tracking_number}",
        message=f"Your complaint '{complaint.title}' has been registered and queued for municipal review.",
    )
    db.commit()
    db.refresh(complaint)

    # AI analysis runs after complaint persistence; errors fall back gracefully
    run_and_persist_analysis(db, complaint)

    loaded = _complaint_query_with_relations(db).filter(Complaint.id == complaint.id).first()
    return serialize_complaint(loaded)


@router.get("", response_model=ComplaintListResponse)
def list_complaints(
    search: Optional[str] = Query(None, max_length=120),
    category: Optional[str] = Query(None),
    priority: Optional[PriorityLevel] = Query(None),
    status_filter: Optional[ComplaintStatus] = Query(None, alias="status"),
    department_id: Optional[int] = Query(None),
    ward_number: Optional[str] = Query(None),
    date_from: Optional[datetime] = Query(None),
    date_to: Optional[datetime] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List complaints scoped strictly by caller role with filtering and pagination."""
    query = _complaint_query_with_relations(db)

    if current_user.role == UserRole.CITIZEN.value:
        query = query.filter(Complaint.citizen_id == current_user.id)
    elif current_user.role == UserRole.OFFICER.value:
        if not current_user.department_id:
            return ComplaintListResponse(items=[], total=0, page=page, page_size=page_size, total_pages=0)
        query = query.filter(Complaint.assigned_department_id == current_user.department_id)

    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Complaint.tracking_number.ilike(pattern),
                Complaint.title.ilike(pattern),
                Complaint.description.ilike(pattern),
                Complaint.location.ilike(pattern),
                Complaint.ward_number.ilike(pattern),
            )
        )
    if category:
        query = query.filter(Complaint.category == category)
    if priority is not None:
        query = query.filter(Complaint.priority == priority.value)
    if status_filter is not None:
        query = query.filter(Complaint.status == status_filter.value)
    if department_id is not None and current_user.role == UserRole.ADMIN.value:
        query = query.filter(Complaint.assigned_department_id == department_id)
    if ward_number:
        query = query.filter(Complaint.ward_number.ilike(f"%{ward_number.strip()}%"))
    if date_from:
        query = query.filter(Complaint.created_at >= date_from)
    if date_to:
        query = query.filter(Complaint.created_at <= date_to)

    total = query.count()
    total_pages = math.ceil(total / page_size) if total > 0 else 0
    items = (
        query.order_by(Complaint.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return ComplaintListResponse(
        items=[serialize_complaint(c) for c in items],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


@router.get("/{complaint_id}", response_model=ComplaintResponse)
def get_complaint(
    complaint_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Fetch full details for a single complaint if authorized."""
    complaint = _complaint_query_with_relations(db).filter(Complaint.id == complaint_id).first()
    if not complaint:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Complaint not found")
    assert_complaint_access(complaint, current_user)
    return serialize_complaint(complaint)


@router.patch("/{complaint_id}", response_model=ComplaintResponse)
def update_complaint(
    complaint_id: int,
    payload: ComplaintUpdate,
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.OFFICER)),
    db: Session = Depends(get_db),
):
    """
    Update complaint status, priority, department/officer assignment, or resolution notes.
    Admins can manage all fields; department officers can update assigned complaints in their department.
    """
    complaint = _complaint_query_with_relations(db).filter(Complaint.id == complaint_id).first()
    if not complaint:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Complaint not found")

    assert_complaint_access(complaint, current_user)

    if current_user.role == UserRole.OFFICER.value:
        if (
            payload.assigned_department_id is not None
            or payload.assigned_officer_id is not None
            or payload.category is not None
            or payload.priority is not None
        ):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Department officers cannot reassign departments, categories, or priority",
            )

    prev_status = complaint.status
    prev_dept_id = complaint.assigned_department_id
    prev_officer_id = complaint.assigned_officer_id
    assigned_dept_in_payload = "assigned_department_id" in payload.model_fields_set
    assigned_officer_in_payload = "assigned_officer_id" in payload.model_fields_set

    if assigned_dept_in_payload:
        if payload.assigned_department_id is None:
            complaint.assigned_department_id = None
            complaint.assigned_officer_id = None
        else:
            dept = db.query(Department).filter(Department.id == payload.assigned_department_id).first()
            if not dept:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Department not found")
            if complaint.assigned_department_id != dept.id and not assigned_officer_in_payload:
                # Clear stale officer from previous department when switching departments
                complaint.assigned_officer_id = None
            complaint.assigned_department_id = dept.id
            if payload.status is None and complaint.status == ComplaintStatus.SUBMITTED.value:
                complaint.status = ComplaintStatus.ASSIGNED.value

    if assigned_officer_in_payload:
        if payload.assigned_officer_id is None:
            complaint.assigned_officer_id = None
        else:
            officer = db.query(User).filter(User.id == payload.assigned_officer_id).first()
            if not officer or officer.role != UserRole.OFFICER.value:
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid officer user")
            if complaint.assigned_department_id and officer.department_id != complaint.assigned_department_id:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Selected officer does not belong to the assigned department",
                )
            complaint.assigned_officer_id = officer.id

    if payload.priority is not None:
        complaint.priority = payload.priority.value

    if payload.category is not None:
        complaint.category = payload.category

    if payload.resolution_notes is not None:
        complaint.resolution_notes = payload.resolution_notes.strip()

    if payload.status is not None:
        complaint.status = payload.status.value
        if payload.status == ComplaintStatus.RESOLVED:
            complaint.resolved_at = datetime.now(timezone.utc)
        elif payload.status in {ComplaintStatus.IN_PROGRESS, ComplaintStatus.ASSIGNED, ComplaintStatus.REOPENED}:
            complaint.resolved_at = None

    new_status = complaint.status
    status_changed = new_status != prev_status
    dept_changed = complaint.assigned_department_id != prev_dept_id

    if status_changed or dept_changed or payload.remarks or payload.resolution_notes:
        remark_text = payload.remarks or payload.resolution_notes
        if not remark_text and dept_changed and complaint.assigned_department_id:
            dept = db.query(Department).filter(Department.id == complaint.assigned_department_id).first()
            remark_text = f"Assigned to {dept.department_name}." if dept else "Department assigned."
        db.add(
            ComplaintHistory(
                complaint_id=complaint.id,
                previous_status=prev_status,
                new_status=new_status,
                updated_by=current_user.id,
                remarks=remark_text or f"Complaint updated to {new_status}.",
            )
        )

    if dept_changed and complaint.assigned_department_id:
        dept = db.query(Department).filter(Department.id == complaint.assigned_department_id).first()
        dept_name = dept.department_name if dept else "a municipal department"
        create_notification(
            db,
            user_id=complaint.citizen_id,
            title=f"Complaint Assigned: {complaint.tracking_number}",
            message=f"Your complaint has been assigned to {dept_name}.",
        )
    elif status_changed:
        status_label = new_status.replace("_", " ").title()
        notif_title = f"Status Updated ({status_label}): {complaint.tracking_number}"
        if new_status == ComplaintStatus.RESOLVED.value:
            notif_msg = "Your complaint has been marked as resolved. You can review the resolution and share feedback."
        else:
            notif_msg = f"Your complaint status changed from {prev_status.replace('_', ' ')} to {status_label}."
        create_notification(db, user_id=complaint.citizen_id, title=notif_title, message=notif_msg)

    if complaint.assigned_officer_id and complaint.assigned_officer_id != prev_officer_id:
        create_notification(
            db,
            user_id=complaint.assigned_officer_id,
            title=f"New Case Assigned: {complaint.tracking_number}",
            message=f"Complaint '{complaint.title}' ({complaint.ward_number}) has been assigned to you.",
        )

    db.commit()
    loaded = _complaint_query_with_relations(db).filter(Complaint.id == complaint.id).first()
    return serialize_complaint(loaded)


@router.post("/{complaint_id}/evidence", response_model=ComplaintResponse)
async def upload_resolution_evidence(
    complaint_id: int,
    image: UploadFile = File(...),
    current_user: User = Depends(require_roles(UserRole.ADMIN, UserRole.OFFICER)),
    db: Session = Depends(get_db),
):
    """Upload photographic resolution evidence for an assigned complaint."""
    complaint = _complaint_query_with_relations(db).filter(Complaint.id == complaint_id).first()
    if not complaint:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Complaint not found")
    assert_complaint_access(complaint, current_user)

    evidence_url = await save_uploaded_image(image, subdir="evidence")
    complaint.resolution_evidence_path = evidence_url
    db.add(
        ComplaintHistory(
            complaint_id=complaint.id,
            previous_status=complaint.status,
            new_status=complaint.status,
            updated_by=current_user.id,
            remarks="Uploaded resolution verification evidence photo.",
        )
    )
    db.commit()
    loaded = _complaint_query_with_relations(db).filter(Complaint.id == complaint.id).first()
    return serialize_complaint(loaded)


@router.delete("/{complaint_id}", status_code=status.HTTP_200_OK)
def delete_complaint(
    complaint_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete a complaint (Admin anytime; Citizen only if own and still SUBMITTED)."""
    complaint = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if not complaint:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Complaint not found")

    if current_user.role == UserRole.ADMIN.value:
        pass
    elif current_user.role == UserRole.CITIZEN.value:
        if complaint.citizen_id != current_user.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized")
        if complaint.status != ComplaintStatus.SUBMITTED.value:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Only newly submitted complaints can be withdrawn by the citizen",
            )
    else:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized")

    db.delete(complaint)
    db.commit()
    return {"message": "Complaint deleted successfully"}


@router.get("/{complaint_id}/history", response_model=List[ComplaintHistoryResponse])
def get_complaint_history(
    complaint_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return chronological audit trail of status transitions for an authorized complaint."""
    complaint = _complaint_query_with_relations(db).filter(Complaint.id == complaint_id).first()
    if not complaint:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Complaint not found")
    assert_complaint_access(complaint, current_user)
    return serialize_complaint(complaint).history


@router.post("/{complaint_id}/reopen", response_model=ComplaintResponse)
def reopen_complaint(
    complaint_id: int,
    payload: ComplaintReopenRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Reopen an eligible RESOLVED or REJECTED complaint."""
    complaint = _complaint_query_with_relations(db).filter(Complaint.id == complaint_id).first()
    if not complaint:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Complaint not found")

    if current_user.role == UserRole.CITIZEN.value:
        if complaint.citizen_id != current_user.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized")
    elif current_user.role != UserRole.ADMIN.value:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only citizens or admins may reopen complaints")

    if complaint.status not in {ComplaintStatus.RESOLVED.value, ComplaintStatus.REJECTED.value}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only RESOLVED or REJECTED complaints can be reopened",
        )

    prev_status = complaint.status
    complaint.status = ComplaintStatus.REOPENED.value
    complaint.resolved_at = None

    db.add(
        ComplaintHistory(
            complaint_id=complaint.id,
            previous_status=prev_status,
            new_status=ComplaintStatus.REOPENED.value,
            updated_by=current_user.id,
            remarks=f"Reopened: {payload.reason.strip()}",
        )
    )
    create_notification(
        db,
        user_id=complaint.citizen_id,
        title=f"Complaint Reopened: {complaint.tracking_number}",
        message="Your complaint has been reopened and flagged for municipal follow-up.",
    )
    if complaint.assigned_officer_id:
        create_notification(
            db,
            user_id=complaint.assigned_officer_id,
            title=f"Reopened Complaint: {complaint.tracking_number}",
            message=f"Citizen reopened complaint '{complaint.title}': {payload.reason.strip()}",
        )

    db.commit()
    loaded = _complaint_query_with_relations(db).filter(Complaint.id == complaint.id).first()
    return serialize_complaint(loaded)
