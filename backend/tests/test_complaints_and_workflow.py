"""End-to-end tests for complaint submission, file validation, tracking, officer resolution, reopen, and feedback."""

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.constants import UserRole
from tests.conftest import auth_headers_for, create_user_in_db

# Minimal valid 1x1 PNG bytes
VALID_PNG_BYTES = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\xcf\xc0\x00\x00"
    b"\x03\x01\x01\x00\xc9\xfe\x92\xef\x00\x00\x00\x00IEND\xaeB`\x82"
)


def test_full_complaint_lifecycle_and_notifications(client: TestClient, db_session: Session):
    citizen = create_user_in_db(db_session, "life_citizen@civicai.in", UserRole.CITIZEN)
    admin = create_user_in_db(db_session, "life_admin@civicai.in", UserRole.ADMIN)
    officer = create_user_in_db(
        db_session,
        "life_officer@civicai.in",
        UserRole.OFFICER,
        department_name="Sanitation Department",
    )

    # 1. Citizen submits multipart complaint with valid PNG image
    submit_res = client.post(
        "/api/v1/complaints",
        headers=auth_headers_for(citizen),
        data={
            "title": "Garbage Overflow Near Residential Area",
            "description": "Garbage has not been collected for three days near our residential street, creating an unhealthy environment.",
            "category": "Waste Management",
            "location": "Raipur, Chhattisgarh",
            "ward_number": "Ward 28",
            "preferred_language": "English",
        },
        files={"image": ("evidence.png", VALID_PNG_BYTES, "image/png")},
    )
    assert submit_res.status_code == 201
    complaint = submit_res.json()
    cid = complaint["id"]
    assert complaint["tracking_number"].startswith("RPR-")
    assert complaint["attachment_path"].startswith("/uploads/complaints/")
    assert complaint["status"] == "SUBMITTED"
    assert complaint["ai_analysis"] is not None

    # 2. Citizen receives submission notification
    notif_res = client.get("/api/v1/notifications", headers=auth_headers_for(citizen))
    assert notif_res.status_code == 200
    assert notif_res.json()["unread_count"] >= 1
    first_notif_id = notif_res.json()["items"][0]["id"]
    assert client.patch(f"/api/v1/notifications/{first_notif_id}/read", headers=auth_headers_for(citizen)).status_code == 200

    # 3. Admin assigns department and officer
    depts = client.get("/api/v1/departments").json()
    sanitation_id = next(d["id"] for d in depts if d["department_name"] == "Sanitation Department")
    pwd_id = next(d["id"] for d in depts if d["department_name"] == "Public Works Department")
    assign_res = client.patch(
        f"/api/v1/complaints/{cid}",
        headers=auth_headers_for(admin),
        json={
            "assigned_department_id": sanitation_id,
            "assigned_officer_id": officer.id,
            "priority": "HIGH",
            "remarks": "Assigned to Ward 28 sanitation squad.",
        },
    )
    assert assign_res.status_code == 200
    assert assign_res.json()["status"] == "ASSIGNED"
    assert assign_res.json()["assigned_officer_id"] == officer.id

    # Citizen should have exactly 2 notifications (Submitted + Assigned, no duplicate status notif)
    cit_notifs_after_assign = client.get("/api/v1/notifications", headers=auth_headers_for(citizen)).json()
    assert cit_notifs_after_assign["total"] == 2
    # Officer should have received assignment notification
    off_notifs = client.get("/api/v1/notifications", headers=auth_headers_for(officer)).json()
    assert off_notifs["total"] == 1

    # Reassigning department without specifying officer must clear stale officer from old department
    switch_res = client.patch(
        f"/api/v1/complaints/{cid}",
        headers=auth_headers_for(admin),
        json={"assigned_department_id": pwd_id},
    )
    assert switch_res.status_code == 200
    assert switch_res.json()["assigned_officer_id"] is None

    # Restore sanitation assignment for officer resolution flow
    restore_res = client.patch(
        f"/api/v1/complaints/{cid}",
        headers=auth_headers_for(admin),
        json={"assigned_department_id": sanitation_id, "assigned_officer_id": officer.id},
    )
    assert restore_res.status_code == 200

    # 4. Officer updates progress, uploads resolution evidence, and marks resolved
    progress_res = client.patch(
        f"/api/v1/complaints/{cid}",
        headers=auth_headers_for(officer),
        json={"status": "IN_PROGRESS", "remarks": "Collection truck dispatched."},
    )
    assert progress_res.status_code == 200

    ev_res = client.post(
        f"/api/v1/complaints/{cid}/evidence",
        headers=auth_headers_for(officer),
        files={"image": ("resolved.png", VALID_PNG_BYTES, "image/png")},
    )
    assert ev_res.status_code == 200
    assert ev_res.json()["resolution_evidence_path"].startswith("/uploads/evidence/")

    resolve_res = client.patch(
        f"/api/v1/complaints/{cid}",
        headers=auth_headers_for(officer),
        json={
            "status": "RESOLVED",
            "resolution_notes": "Cleared garbage pile and sanitized the street.",
        },
    )
    assert resolve_res.status_code == 200
    assert resolve_res.json()["status"] == "RESOLVED"
    assert resolve_res.json()["resolved_at"] is not None

    # 5. Citizen views chronological history
    hist_res = client.get(f"/api/v1/complaints/{cid}/history", headers=auth_headers_for(citizen))
    assert hist_res.status_code == 200
    statuses = [h["new_status"] for h in hist_res.json()]
    assert statuses[0] == "SUBMITTED"
    assert statuses[1] == "ASSIGNED"
    assert "IN_PROGRESS" in statuses
    assert statuses[-1] == "RESOLVED"

    # 6. Citizen submits 5-star feedback
    fb_res = client.post(
        "/api/v1/feedback",
        headers=auth_headers_for(citizen),
        json={"complaint_id": cid, "rating": 5, "comments": "Prompt cleanup!"},
    )
    assert fb_res.status_code == 201
    assert fb_res.json()["rating"] == 5

    # 7. Citizen can reopen resolved complaint if needed
    reopen_res = client.post(
        f"/api/v1/complaints/{cid}/reopen",
        headers=auth_headers_for(citizen),
        json={"reason": "Residual waste left behind on corner lane."},
    )
    assert reopen_res.status_code == 200
    assert reopen_res.json()["status"] == "REOPENED"


def test_rejects_malicious_non_image_upload(client: TestClient, db_session: Session):
    citizen = create_user_in_db(db_session, "upload_check@civicai.in", UserRole.CITIZEN)
    res = client.post(
        "/api/v1/complaints",
        headers=auth_headers_for(citizen),
        data={
            "title": "Broken streetlight near school",
            "description": "Streetlight is broken and needs urgent repair.",
            "category": "Electricity and Streetlights",
            "location": "Civil Lines, Raipur",
            "ward_number": "Ward 42",
            "preferred_language": "English",
        },
        files={"image": ("fake.png", b"<?php echo 'evil'; ?>", "image/png")},
    )
    assert res.status_code == 400
