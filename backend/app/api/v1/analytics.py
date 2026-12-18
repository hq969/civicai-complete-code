"""Database-backed analytics endpoints."""

from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import List
from fastapi import APIRouter, Depends, Query
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.core.constants import COMPLAINT_CATEGORIES, ComplaintStatus, PriorityLevel, UserRole
from app.core.database import get_db
from app.models.complaint import Complaint
from app.models.department import Department
from app.models.feedback import Feedback
from app.models.user import User
from app.schemas.analytics import (
    AnalyticsOverviewResponse,
    CategoryStat,
    DepartmentPerformanceStat,
    PriorityStat,
    TrendPoint,
)

router = APIRouter(prefix="/analytics", tags=["Analytics"])


@router.get("/public-stats")
def get_public_stats(db: Session = Depends(get_db)):
    """Public aggregate statistics for the CivicAI landing page (contains no PII)."""
    total = db.query(Complaint).count()
    resolved = db.query(Complaint).filter(Complaint.status == ComplaintStatus.RESOLVED.value).count()
    departments_count = db.query(Department).count()
    avg_rating_val = db.query(func.avg(Feedback.rating)).scalar()
    resolution_rate = round((resolved / total) * 100, 1) if total > 0 else 0.0
    return {
        "total_complaints": total,
        "resolved_complaints": resolved,
        "departments_count": departments_count,
        "resolution_rate": resolution_rate,
        "avg_rating": round(float(avg_rating_val or 0.0), 2),
    }


@router.get("/overview", response_model=AnalyticsOverviewResponse)
def get_overview(
    _staff: User = Depends(require_roles(UserRole.ADMIN, UserRole.OFFICER)),
    db: Session = Depends(get_db),
):
    """Aggregate overview metrics computed directly from database records."""
    total = db.query(Complaint).count()
    pending = (
        db.query(Complaint)
        .filter(
            Complaint.status.in_(
                [
                    ComplaintStatus.SUBMITTED.value,
                    ComplaintStatus.UNDER_REVIEW.value,
                    ComplaintStatus.ASSIGNED.value,
                    ComplaintStatus.REOPENED.value,
                ]
            )
        )
        .count()
    )
    in_progress = db.query(Complaint).filter(Complaint.status == ComplaintStatus.IN_PROGRESS.value).count()
    resolved = db.query(Complaint).filter(Complaint.status == ComplaintStatus.RESOLVED.value).count()
    rejected = db.query(Complaint).filter(Complaint.status == ComplaintStatus.REJECTED.value).count()
    high_priority = (
        db.query(Complaint)
        .filter(Complaint.priority.in_([PriorityLevel.HIGH.value, PriorityLevel.CRITICAL.value]))
        .count()
    )
    avg_rating_val = db.query(func.avg(Feedback.rating)).scalar()
    resolution_rate = round((resolved / total) * 100, 1) if total > 0 else 0.0

    return AnalyticsOverviewResponse(
        total_complaints=total,
        pending_complaints=pending,
        in_progress_complaints=in_progress,
        resolved_complaints=resolved,
        rejected_complaints=rejected,
        high_priority_complaints=high_priority,
        resolution_rate=resolution_rate,
        avg_rating=round(float(avg_rating_val or 0.0), 2),
    )


@router.get("/categories", response_model=List[CategoryStat])
def get_category_breakdown(
    _staff: User = Depends(require_roles(UserRole.ADMIN, UserRole.OFFICER)),
    db: Session = Depends(get_db),
):
    """Complaint counts grouped by civic category."""
    rows = db.query(Complaint.category, func.count(Complaint.id)).group_by(Complaint.category).all()
    counts = {cat: cnt for cat, cnt in rows}
    return [CategoryStat(category=cat, count=counts.get(cat, 0)) for cat in COMPLAINT_CATEGORIES]


@router.get("/priorities", response_model=List[PriorityStat])
def get_priority_breakdown(
    _staff: User = Depends(require_roles(UserRole.ADMIN, UserRole.OFFICER)),
    db: Session = Depends(get_db),
):
    """Complaint counts grouped by urgency/priority level."""
    rows = db.query(Complaint.priority, func.count(Complaint.id)).group_by(Complaint.priority).all()
    counts = {p: cnt for p, cnt in rows}
    return [PriorityStat(priority=p.value, count=counts.get(p.value, 0)) for p in PriorityLevel]


@router.get("/trends", response_model=List[TrendPoint])
def get_daily_trends(
    days: int = Query(14, ge=7, le=90),
    _staff: User = Depends(require_roles(UserRole.ADMIN, UserRole.OFFICER)),
    db: Session = Depends(get_db),
):
    """Daily submitted vs resolved complaint trends over the trailing N days."""
    today = datetime.now(timezone.utc).date()
    start_date = today - timedelta(days=days - 1)
    start_dt = datetime.combine(start_date, datetime.min.time(), tzinfo=timezone.utc)

    complaints = db.query(Complaint).filter(Complaint.created_at >= start_dt).all()
    resolved_list = (
        db.query(Complaint)
        .filter(Complaint.resolved_at.isnot(None), Complaint.resolved_at >= start_dt)
        .all()
    )

    submitted_by_day = defaultdict(int)
    resolved_by_day = defaultdict(int)
    for c in complaints:
        submitted_by_day[c.created_at.date().isoformat()] += 1
    for c in resolved_list:
        if c.resolved_at:
            resolved_by_day[c.resolved_at.date().isoformat()] += 1

    points: List[TrendPoint] = []
    for offset in range(days):
        day_str = (start_date + timedelta(days=offset)).isoformat()
        points.append(
            TrendPoint(
                date=day_str,
                submitted=submitted_by_day[day_str],
                resolved=resolved_by_day[day_str],
            )
        )
    return points


@router.get("/departments", response_model=List[DepartmentPerformanceStat])
def get_department_performance(
    _staff: User = Depends(require_roles(UserRole.ADMIN, UserRole.OFFICER)),
    db: Session = Depends(get_db),
):
    """Department workload and resolution rate breakdown."""
    depts = db.query(Department).order_by(Department.department_name.asc()).all()
    results: List[DepartmentPerformanceStat] = []
    for dept in depts:
        total_assigned = db.query(Complaint).filter(Complaint.assigned_department_id == dept.id).count()
        resolved_count = (
            db.query(Complaint)
            .filter(
                Complaint.assigned_department_id == dept.id,
                Complaint.status == ComplaintStatus.RESOLVED.value,
            )
            .count()
        )
        pending_count = (
            db.query(Complaint)
            .filter(
                Complaint.assigned_department_id == dept.id,
                Complaint.status.notin_([ComplaintStatus.RESOLVED.value, ComplaintStatus.REJECTED.value]),
            )
            .count()
        )
        rate = round((resolved_count / total_assigned) * 100, 1) if total_assigned > 0 else 0.0
        results.append(
            DepartmentPerformanceStat(
                department_id=dept.id,
                department_name=dept.department_name,
                total_assigned=total_assigned,
                resolved_count=resolved_count,
                pending_count=pending_count,
                resolution_rate=rate,
            )
        )
    return results
