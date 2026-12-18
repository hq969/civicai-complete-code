"""Municipal department management endpoints."""

from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.core.constants import ComplaintStatus, UserRole
from app.core.database import get_db
from app.models.complaint import Complaint
from app.models.department import Department
from app.models.user import User
from app.schemas.department import DepartmentCreate, DepartmentResponse, DepartmentUpdate

router = APIRouter(prefix="/departments", tags=["Departments"])


def _serialize_department(db: Session, dept: Department) -> DepartmentResponse:
    officer_count = (
        db.query(User)
        .filter(User.department_id == dept.id, User.role == UserRole.OFFICER.value, User.is_active.is_(True))
        .count()
    )
    active_complaints_count = (
        db.query(Complaint)
        .filter(
            Complaint.assigned_department_id == dept.id,
            Complaint.status.notin_([ComplaintStatus.RESOLVED.value, ComplaintStatus.REJECTED.value]),
        )
        .count()
    )
    return DepartmentResponse(
        id=dept.id,
        department_name=dept.department_name,
        description=dept.description,
        created_at=dept.created_at,
        officer_count=officer_count,
        active_complaints_count=active_complaints_count,
    )


@router.get("", response_model=List[DepartmentResponse])
def list_departments(db: Session = Depends(get_db)):
    """List all municipal departments with officer and active workload counts."""
    depts = db.query(Department).order_by(Department.department_name.asc()).all()
    return [_serialize_department(db, d) for d in depts]


@router.post("", response_model=DepartmentResponse, status_code=status.HTTP_201_CREATED)
def create_department(
    payload: DepartmentCreate,
    _admin: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    """Create a new municipal department (Admin only)."""
    name = " ".join(payload.department_name.strip().split())
    existing = db.query(Department).filter(Department.department_name == name).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A department with this name already exists",
        )
    dept = Department(department_name=name, description=payload.description)
    db.add(dept)
    db.commit()
    db.refresh(dept)
    return _serialize_department(db, dept)


@router.patch("/{department_id}", response_model=DepartmentResponse)
def update_department(
    department_id: int,
    payload: DepartmentUpdate,
    _admin: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    """Update department name or description (Admin only)."""
    dept = db.query(Department).filter(Department.id == department_id).first()
    if not dept:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Department not found")

    if payload.department_name is not None:
        new_name = " ".join(payload.department_name.strip().split())
        conflict = (
            db.query(Department)
            .filter(Department.department_name == new_name, Department.id != department_id)
            .first()
        )
        if conflict:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Another department already uses this name",
            )
        dept.department_name = new_name

    if payload.description is not None:
        dept.description = payload.description

    db.commit()
    db.refresh(dept)
    return _serialize_department(db, dept)
