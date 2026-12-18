"""Tests for registration, password hashing, JWT auth, logout, and RBAC isolation."""

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.constants import UserRole
from app.core.security import verify_password
from app.models.user import User
from tests.conftest import auth_headers_for, create_user_in_db


def test_citizen_registration_hashes_password_and_prevents_duplicates(client: TestClient, db_session: Session):
    payload = {
        "full_name": "Rohan Verma",
        "email": "rohan@raipur.in",
        "phone": "+919826101234",
        "password": "StrongPass@123",
        "confirm_password": "StrongPass@123",
    }
    res = client.post("/api/v1/auth/register", json=payload)
    assert res.status_code == 201
    data = res.json()
    assert data["user"]["email"] == "rohan@raipur.in"
    assert data["user"]["role"] == "CITIZEN"
    assert "access_token" in data

    db_user = db_session.query(User).filter(User.email == "rohan@raipur.in").first()
    assert db_user is not None
    assert db_user.password_hash != "StrongPass@123"
    assert verify_password("StrongPass@123", db_user.password_hash)

    dup = client.post("/api/v1/auth/register", json=payload)
    assert dup.status_code == 409


def test_login_logout_and_brute_force_lockout(client: TestClient, db_session: Session):
    create_user_in_db(db_session, "loginuser@civicai.in", password="Correct@123")

    login_res = client.post(
        "/api/v1/auth/login",
        json={"email": "loginuser@civicai.in", "password": "Correct@123"},
    )
    assert login_res.status_code == 200
    token = login_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    me_res = client.get("/api/v1/auth/me", headers=headers)
    assert me_res.status_code == 200
    assert me_res.json()["email"] == "loginuser@civicai.in"

    logout_res = client.post("/api/v1/auth/logout", headers=headers)
    assert logout_res.status_code == 200

    # Revoked token must fail
    me_after_logout = client.get("/api/v1/auth/me", headers=headers)
    assert me_after_logout.status_code == 401

    # Trigger brute-force lockout (5 failed attempts)
    for _ in range(5):
        bad = client.post(
            "/api/v1/auth/login",
            json={"email": "loginuser@civicai.in", "password": "WrongPassword"},
        )
        assert bad.status_code == 401

    locked = client.post(
        "/api/v1/auth/login",
        json={"email": "loginuser@civicai.in", "password": "Correct@123"},
    )
    assert locked.status_code == 429


def test_strict_rbac_isolation(client: TestClient, db_session: Session):
    citizen_a = create_user_in_db(db_session, "cit_a@civicai.in", UserRole.CITIZEN)
    citizen_b = create_user_in_db(db_session, "cit_b@civicai.in", UserRole.CITIZEN)
    officer_water = create_user_in_db(
        db_session, "off_water@civicai.in", UserRole.OFFICER, department_name="Water Supply Department"
    )
    admin = create_user_in_db(db_session, "admin_rbac@civicai.in", UserRole.ADMIN)

    # Citizen A submits complaint
    create_res = client.post(
        "/api/v1/complaints",
        headers=auth_headers_for(citizen_a),
        json={
            "title": "Garbage overflow in Sector 2",
            "description": "Garbage has piled up near the park entrance for 3 days.",
            "category": "Waste Management",
            "location": "Sector 2, Raipur",
            "ward_number": "Ward 28",
            "preferred_language": "English",
        },
    )
    assert create_res.status_code == 201
    complaint_id = create_res.json()["id"]

    # Citizen B cannot access Citizen A's complaint
    res_b = client.get(f"/api/v1/complaints/{complaint_id}", headers=auth_headers_for(citizen_b))
    assert res_b.status_code == 403

    # Citizen cannot view admin analytics or create departments
    assert client.get("/api/v1/analytics/overview", headers=auth_headers_for(citizen_a)).status_code == 403
    assert (
        client.post(
            "/api/v1/departments",
            headers=auth_headers_for(citizen_a),
            json={"department_name": "Unauthorized Dept"},
        ).status_code
        == 403
    )

    # Admin assigns complaint to Sanitation Department
    depts = client.get("/api/v1/departments").json()
    sanitation_id = next(d["id"] for d in depts if d["department_name"] == "Sanitation Department")
    assign_res = client.patch(
        f"/api/v1/complaints/{complaint_id}",
        headers=auth_headers_for(admin),
        json={"assigned_department_id": sanitation_id},
    )
    assert assign_res.status_code == 200

    # Water Supply Officer cannot access Sanitation complaint
    officer_res = client.get(f"/api/v1/complaints/{complaint_id}", headers=auth_headers_for(officer_water))
    assert officer_res.status_code == 403

    # Admin cannot deactivate themselves
    self_deact = client.patch(
        f"/api/v1/users/{admin.id}",
        headers=auth_headers_for(admin),
        json={"is_active": False},
    )
    assert self_deact.status_code == 400

    # Demoting an Officer to Citizen clears department_id
    demote_res = client.patch(
        f"/api/v1/users/{officer_water.id}",
        headers=auth_headers_for(admin),
        json={"role": "CITIZEN"},
    )
    assert demote_res.status_code == 200
    assert demote_res.json()["department_id"] is None


def test_production_secret_guardrail():
    import pytest
    from app.core.config import Settings

    weak = Settings(ENVIRONMENT="production", JWT_SECRET_KEY="change-this-to-a-long-random-secret-key-at-least-32-chars")
    with pytest.raises(RuntimeError):
        weak.validate_production_security()

    short = Settings(ENVIRONMENT="production", JWT_SECRET_KEY="too-short")
    with pytest.raises(RuntimeError):
        short.validate_production_security()

    strong = Settings(ENVIRONMENT="production", JWT_SECRET_KEY="x9K#mP2vQ8!zR4wL7nB3tY6cF1hJ5dS0")
    strong.validate_production_security()
