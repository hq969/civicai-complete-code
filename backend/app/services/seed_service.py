"""Database seeding utilities for default departments and optional demo data."""

from datetime import datetime, timedelta, timezone
import logging
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.constants import (
    AnalysisStatus,
    CATEGORY_TO_DEPARTMENT,
    ComplaintStatus,
    DEFAULT_DEPARTMENTS,
    PriorityLevel,
    UserRole,
)
from app.core.security import hash_password
from app.models.ai_analysis import AIAnalysis
from app.models.complaint import Complaint
from app.models.complaint_history import ComplaintHistory
from app.models.department import Department
from app.models.feedback import Feedback
from app.models.notification import Notification
from app.models.user import User

logger = logging.getLogger("civicai.seed")


def ensure_default_departments(db: Session) -> None:
    """Idempotently create default Raipur municipal departments."""
    existing_names = {
        row[0] for row in db.query(Department.department_name).all()
    }
    added = 0
    for item in DEFAULT_DEPARTMENTS:
        if item["department_name"] not in existing_names:
            db.add(
                Department(
                    department_name=item["department_name"],
                    description=item["description"],
                )
            )
            added += 1
    if added > 0:
        db.commit()
        logger.info("Seeded %d default municipal departments", added)


def seed_demo_data(db: Session) -> None:
    """Populate realistic Raipur demo users and complaints if the database has no users yet."""
    ensure_default_departments(db)
    if db.query(User).count() > 0:
        return

    departments = {
        d.department_name: d for d in db.query(Department).all()
    }

    admin = User(
        full_name="Ananya Sharma (Municipal Commissioner)",
        email="admin@civicai.in",
        phone="+919826100001",
        password_hash=hash_password("Admin@1234"),
        role=UserRole.ADMIN.value,
        is_active=True,
    )
    officer_sanitation = User(
        full_name="Rajesh Verma",
        email="sanitation.officer@civicai.in",
        phone="+919826100002",
        password_hash=hash_password("Officer@1234"),
        role=UserRole.OFFICER.value,
        department_id=departments["Sanitation Department"].id,
        is_active=True,
    )
    officer_pwd = User(
        full_name="Priya Deshmukh",
        email="pwd.officer@civicai.in",
        phone="+919826100003",
        password_hash=hash_password("Officer@1234"),
        role=UserRole.OFFICER.value,
        department_id=departments["Public Works Department"].id,
        is_active=True,
    )
    officer_water = User(
        full_name="Vikram Patel",
        email="water.officer@civicai.in",
        phone="+919826100004",
        password_hash=hash_password("Officer@1234"),
        role=UserRole.OFFICER.value,
        department_id=departments["Water Supply Department"].id,
        is_active=True,
    )
    citizen_one = User(
        full_name="Aarav Tiwari",
        email="citizen@civicai.in",
        phone="+919826100005",
        password_hash=hash_password("Citizen@1234"),
        role=UserRole.CITIZEN.value,
        is_active=True,
    )
    citizen_two = User(
        full_name="Meera Sahu",
        email="meera.sahu@civicai.in",
        phone="+919826100006",
        password_hash=hash_password("Citizen@1234"),
        role=UserRole.CITIZEN.value,
        is_active=True,
    )

    db.add_all([admin, officer_sanitation, officer_pwd, officer_water, citizen_one, citizen_two])
    db.commit()
    for user in [admin, officer_sanitation, officer_pwd, officer_water, citizen_one, citizen_two]:
        db.refresh(user)

    now = datetime.now(timezone.utc)
    samples = [
        {
            "tracking_number": "RPR-2026-100001",
            "citizen_id": citizen_one.id,
            "title": "Garbage Overflow Near Shankar Nagar Residential Gate",
            "description": "Garbage has not been collected for three days near Sector 2 residential street, causing foul odor and stray cattle gathering.",
            "category": "Waste Management",
            "priority": PriorityLevel.HIGH.value,
            "status": ComplaintStatus.IN_PROGRESS.value,
            "location": "Sector 2, Shankar Nagar, Raipur, Chhattisgarh",
            "ward_number": "Ward 28",
            "assigned_department_id": departments["Sanitation Department"].id,
            "assigned_officer_id": officer_sanitation.id,
            "preferred_language": "English",
            "created_at": now - timedelta(days=3),
            "summary": "Uncollected residential garbage accumulating for three days in Shankar Nagar Sector 2.",
            "keywords": ["garbage", "overflow", "sanitation", "shankar nagar"],
            "action": "Dispatch sanitation collection truck and disinfecting crew to Ward 28.",
        },
        {
            "tracking_number": "RPR-2026-100002",
            "citizen_id": citizen_two.id,
            "title": "गंभीर गड्ढे और सड़क क्षति — तेलीबांधा चौक",
            "description": "तेलीबांधा मुख्य मार्ग पर बारिश के बाद बड़े गड्ढे हो गए हैं जिससे दोपहिया वाहन चालकों को दुर्घटना का खतरा है।",
            "category": "Roads and Infrastructure",
            "priority": PriorityLevel.CRITICAL.value,
            "status": ComplaintStatus.ASSIGNED.value,
            "location": "Telibandha Chowk, GE Road, Raipur, Chhattisgarh",
            "ward_number": "Ward 35",
            "assigned_department_id": departments["Public Works Department"].id,
            "assigned_officer_id": officer_pwd.id,
            "preferred_language": "Hindi",
            "created_at": now - timedelta(days=2),
            "summary": "Severe potholes on Telibandha main road creating accident risks for two-wheeler commuters.",
            "keywords": ["potholes", "road damage", "telibandha", "safety"],
            "action": "Schedule urgent PWD road patching crew and place temporary warning barricades.",
        },
        {
            "tracking_number": "RPR-2026-100003",
            "citizen_id": citizen_one.id,
            "title": "Low Drinking Water Pressure in Civil Lines",
            "description": "Morning water supply pressure has dropped drastically for the last four days near Civil Lines Tank road.",
            "category": "Water Supply",
            "priority": PriorityLevel.HIGH.value,
            "status": ComplaintStatus.RESOLVED.value,
            "location": "Civil Lines, Raipur, Chhattisgarh",
            "ward_number": "Ward 42",
            "assigned_department_id": departments["Water Supply Department"].id,
            "assigned_officer_id": officer_water.id,
            "preferred_language": "English",
            "created_at": now - timedelta(days=5),
            "resolved_at": now - timedelta(days=1),
            "resolution_notes": "Replaced damaged distribution valve on Civil Lines feeder line and restored normal pressure.",
            "summary": "Four-day drop in morning drinking water pressure in Civil Lines area.",
            "keywords": ["water supply", "low pressure", "pipeline", "civil lines"],
            "action": "Inspect distribution valve and check pipeline pressure along Civil Lines feeder.",
        },
        {
            "tracking_number": "RPR-2026-100004",
            "citizen_id": citizen_two.id,
            "title": "Non-Functional Streetlights Near Pandri Bus Stand",
            "description": "Six consecutive LED street light poles have been dark for a week near Pandri Market entrance.",
            "category": "Electricity and Streetlights",
            "priority": PriorityLevel.MEDIUM.value,
            "status": ComplaintStatus.SUBMITTED.value,
            "location": "Pandri Market Road, Raipur, Chhattisgarh",
            "ward_number": "Ward 19",
            "assigned_department_id": None,
            "assigned_officer_id": None,
            "preferred_language": "English",
            "created_at": now - timedelta(hours=14),
            "summary": "Six street light poles non-functional near Pandri Bus Stand for one week.",
            "keywords": ["streetlights", "darkness", "pandri", "electrical"],
            "action": "Assign Electrical Department maintenance team to inspect feeder timer and LED fixtures.",
        },
    ]

    for s in samples:
        c = Complaint(
            tracking_number=s["tracking_number"],
            citizen_id=s["citizen_id"],
            title=s["title"],
            description=s["description"],
            category=s["category"],
            priority=s["priority"],
            status=s["status"],
            location=s["location"],
            ward_number=s["ward_number"],
            assigned_department_id=s["assigned_department_id"],
            assigned_officer_id=s["assigned_officer_id"],
            preferred_language=s["preferred_language"],
            resolution_notes=s.get("resolution_notes"),
            created_at=s["created_at"],
            updated_at=s.get("resolved_at") or s["created_at"],
            resolved_at=s.get("resolved_at"),
        )
        db.add(c)
        db.flush()

        dept_name = (
            departments[next(k for k, v in departments.items() if v.id == s["assigned_department_id"])].department_name
            if s["assigned_department_id"]
            else CATEGORY_TO_DEPARTMENT.get(s["category"], "Public Works Department")
        )
        db.add(
            AIAnalysis(
                complaint_id=c.id,
                model_name=get_settings().GEMINI_MODEL,
                detected_category=s["category"],
                detected_priority=s["priority"],
                detected_language=s["preferred_language"],
                ai_summary=s["summary"],
                recommended_department=dept_name,
                recommended_action=s["action"],
                keywords=s["keywords"],
                confidence_score=0.93,
                analysis_status=AnalysisStatus.COMPLETED.value,
            )
        )
        db.add(
            ComplaintHistory(
                complaint_id=c.id,
                previous_status=None,
                new_status=ComplaintStatus.SUBMITTED.value,
                updated_by=s["citizen_id"],
                remarks="Complaint submitted by citizen.",
                created_at=s["created_at"],
            )
        )
        if s["status"] != ComplaintStatus.SUBMITTED.value:
            db.add(
                ComplaintHistory(
                    complaint_id=c.id,
                    previous_status=ComplaintStatus.SUBMITTED.value,
                    new_status=s["status"],
                    updated_by=admin.id,
                    remarks=s.get("resolution_notes") or f"Status updated to {s['status']}.",
                    created_at=s.get("resolved_at") or (s["created_at"] + timedelta(hours=4)),
                )
            )

        if s["status"] == ComplaintStatus.RESOLVED.value:
            db.add(
                Feedback(
                    complaint_id=c.id,
                    citizen_id=s["citizen_id"],
                    rating=5,
                    comments="Water pressure was restored promptly after the valve replacement. Thank you!",
                )
            )

    db.add(
        Notification(
            user_id=citizen_one.id,
            title="Complaint Resolved: RPR-2026-100003",
            message="Your Civil Lines water supply complaint has been resolved. Please share your feedback.",
            is_read=False,
        )
    )
    db.add(
        Notification(
            user_id=citizen_one.id,
            title="Complaint In Progress: RPR-2026-100001",
            message="Sanitation Department is currently working on your garbage overflow report.",
            is_read=False,
        )
    )
    db.commit()
    logger.info("Seeded Raipur demo users, complaints, AI analyses, and notifications")
