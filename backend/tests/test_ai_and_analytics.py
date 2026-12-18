"""Tests for Gemini AI structured analysis, error handling, retry/fallback behavior, and analytics."""

import os
from fastapi.testclient import TestClient
from google.genai import errors as genai_errors
import httpx
import pytest
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.constants import UserRole
from app.schemas.ai import GeminiAnalysisPayload
from app.services import ai_service
from tests.conftest import LIVE_GEMINI_API_KEY, auth_headers_for, create_user_in_db


def test_ai_fallback_on_failure_and_successful_gemini_retry(
    client: TestClient, db_session: Session, monkeypatch
):
    citizen = create_user_in_db(db_session, "ai_citizen@civicai.in", UserRole.CITIZEN)
    admin = create_user_in_db(db_session, "ai_admin@civicai.in", UserRole.ADMIN)

    monkeypatch.setattr(ai_service, "_is_real_api_key", lambda _k: True)
    monkeypatch.setattr(ai_service.time, "sleep", lambda _s: None)

    def _failing_call(**_kwargs):
        raise ValueError("Simulated malformed Gemini output")

    monkeypatch.setattr(ai_service, "_call_gemini_once", _failing_call)

    res = client.post(
        "/api/v1/complaints",
        headers=auth_headers_for(citizen),
        json={
            "title": "सड़क पर बड़े गड्ढे और जलभराव",
            "description": "तेलीबांधा रोड पर नाली जाम है और सड़क पर गड्ढे होने से दुर्घटना का खतरा है।",
            "category": "Roads and Infrastructure",
            "location": "Telibandha, Raipur",
            "ward_number": "Ward 35",
            "preferred_language": "Hindi",
        },
    )
    assert res.status_code == 201
    complaint = res.json()
    assert complaint["ai_analysis"]["analysis_status"] == "FALLBACK"
    assert complaint["ai_analysis"]["model_name"] == "rule-based-fallback"
    assert complaint["ai_analysis"]["detected_language"] == "Hindi"

    def _working_call(**_kwargs):
        return GeminiAnalysisPayload(
            category="Roads and Infrastructure",
            priority="CRITICAL",
            department="Public Works Department",
            language="Hindi",
            summary="Severe potholes and blocked drainage causing accident hazards on Telibandha Road.",
            keywords=["potholes", "drainage", "telibandha", "road"],
            recommended_action="Deploy PWD road repair crew and coordinate drainage clearing.",
            confidence=0.96,
        )

    monkeypatch.setattr(ai_service, "_call_gemini_once", _working_call)

    retry_res = client.post(
        f"/api/v1/ai/analyze/{complaint['id']}",
        headers=auth_headers_for(citizen),
    )
    assert retry_res.status_code == 200
    ai_data = retry_res.json()
    assert ai_data["analysis_status"] == "COMPLETED"
    assert ai_data["model_name"] == get_settings().GEMINI_MODEL
    assert ai_data["detected_priority"] == "CRITICAL"
    assert ai_data["confidence_score"] == 0.96

    patch_res = client.patch(
        f"/api/v1/ai/analysis/{complaint['id']}",
        headers=auth_headers_for(admin),
        json={"detected_priority": "HIGH", "apply_to_complaint": True},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["detected_priority"] == "HIGH"


def test_gemini_error_handling_matrix(client: TestClient, db_session: Session, monkeypatch):
    """Verify invalid API key fast-fail + redaction, 429 retry recovery, 503 fallback, timeout, and network error."""
    citizen = create_user_in_db(db_session, "err_cit@civicai.in", UserRole.CITIZEN)
    monkeypatch.setattr(ai_service.time, "sleep", lambda _s: None)
    monkeypatch.setenv("GEMINI_API_KEY", "AIzaFakeSecretKey1234567890")
    get_settings.cache_clear()

    try:
        # 1. Invalid API key (HTTP 400 API_KEY_INVALID) fails fast in 1 attempt and redacts secret
        attempts = {"count": 0}

        def _invalid_key_call(**_kwargs):
            attempts["count"] += 1
            raise genai_errors.ClientError(
                400,
                {"error": {"message": "API_KEY_INVALID for key AIzaFakeSecretKey1234567890"}},
            )

        monkeypatch.setattr(ai_service, "_call_gemini_once", _invalid_key_call)
        res1 = client.post(
            "/api/v1/complaints",
            headers=auth_headers_for(citizen),
            json={
                "title": "Garbage Overflow Near Residential Area",
                "description": "Garbage has not been collected for three days near our residential street in Raipur.",
                "category": "Waste Management",
                "location": "Raipur, Chhattisgarh",
                "ward_number": "Ward 28",
                "preferred_language": "English",
            },
        )
        assert res1.status_code == 201
        assert attempts["count"] == 1
        ai1 = res1.json()["ai_analysis"]
        assert ai1["analysis_status"] == "FALLBACK"
        assert "AIzaFakeSecretKey1234567890" not in (ai1["error_message"] or "")
        assert "invalid or unauthorized api key" in (ai1["error_message"] or "").lower()

        # 2. HTTP 429 rate limit recovers on retry
        rate_attempts = {"count": 0}

        def _rate_limit_then_ok(**_kwargs):
            rate_attempts["count"] += 1
            if rate_attempts["count"] == 1:
                raise genai_errors.ClientError(429, {"error": {"message": "Resource exhausted"}})
            return GeminiAnalysisPayload(
                category="Waste Management",
                priority="HIGH",
                department="Sanitation Department",
                language="English",
                summary="Uncollected residential garbage accumulating for three days in Raipur.",
                keywords=["garbage", "sanitation", "raipur"],
                recommended_action="Dispatch municipal sanitation inspection and collection team.",
                confidence=0.94,
            )

        monkeypatch.setattr(ai_service, "_call_gemini_once", _rate_limit_then_ok)
        res2 = client.post(
            f"/api/v1/ai/analyze/{res1.json()['id']}",
            headers=auth_headers_for(citizen),
        )
        assert res2.status_code == 200
        assert rate_attempts["count"] == 2
        assert res2.json()["analysis_status"] == "COMPLETED"

        # 3. HTTP 503 service unavailable exhausts retries cleanly -> FALLBACK
        s503_attempts = {"count": 0}

        def _service_unavailable(**_kwargs):
            s503_attempts["count"] += 1
            raise genai_errors.ServerError(503, {"error": {"message": "Service unavailable"}})

        monkeypatch.setattr(ai_service, "_call_gemini_once", _service_unavailable)
        res3 = client.post(
            f"/api/v1/ai/analyze/{res1.json()['id']}",
            headers=auth_headers_for(citizen),
        )
        assert res3.status_code == 200
        assert s503_attempts["count"] == 3
        assert res3.json()["analysis_status"] == "FALLBACK"
        assert "503" in (res3.json()["error_message"] or "")

        # 4. Timeout & network error -> FALLBACK without losing complaint
        def _timeout_err(**_kwargs):
            raise httpx.ReadTimeout("Timed out")

        monkeypatch.setattr(ai_service, "_call_gemini_once", _timeout_err)
        res4 = client.post(
            f"/api/v1/ai/analyze/{res1.json()['id']}",
            headers=auth_headers_for(citizen),
        )
        assert res4.status_code == 200
        assert res4.json()["analysis_status"] == "FALLBACK"
        assert "timed out" in (res4.json()["error_message"] or "").lower()

        def _network_err(**_kwargs):
            raise httpx.ConnectError("DNS lookup failed")

        monkeypatch.setattr(ai_service, "_call_gemini_once", _network_err)
        res5 = client.post(
            f"/api/v1/ai/analyze/{res1.json()['id']}",
            headers=auth_headers_for(citizen),
        )
        assert res5.status_code == 200
        assert res5.json()["analysis_status"] == "FALLBACK"
        assert "network error" in (res5.json()["error_message"] or "").lower()
    finally:
        monkeypatch.delenv("GEMINI_API_KEY", raising=False)
        get_settings.cache_clear()


@pytest.mark.skipif(
    not ai_service._is_real_api_key(LIVE_GEMINI_API_KEY),
    reason="Live GEMINI_API_KEY / GOOGLE_API_KEY is not configured in environment",
)
def test_live_gemini_inference_end_to_end(client: TestClient, db_session: Session, monkeypatch):
    """Live Gemini API integration test (runs only when a real API key is configured)."""
    monkeypatch.setenv("GEMINI_API_KEY", LIVE_GEMINI_API_KEY)
    get_settings.cache_clear()
    try:
        citizen = create_user_in_db(db_session, "live_gemini@civicai.in", UserRole.CITIZEN)
        res = client.post(
            "/api/v1/complaints",
            headers=auth_headers_for(citizen),
            json={
                "title": "Garbage Overflow Near Residential Area",
                "description": "Garbage has not been collected for three days near our residential street in Raipur. It is creating an unhealthy environment for residents.",
                "category": "Waste Management",
                "location": "Raipur, Chhattisgarh",
                "ward_number": "Ward 28",
                "preferred_language": "English",
            },
        )
        assert res.status_code == 201
        ai_data = res.json()["ai_analysis"]
        assert ai_data["analysis_status"] == "COMPLETED"
        assert ai_data["model_name"] == get_settings().GEMINI_MODEL
        assert ai_data["detected_category"] == "Waste Management"
        assert ai_data["detected_language"] == "English"
        assert "Sanitation" in ai_data["recommended_department"]
    finally:
        monkeypatch.delenv("GEMINI_API_KEY", raising=False)
        get_settings.cache_clear()


def test_analytics_endpoints_reflect_real_database_data(client: TestClient, db_session: Session):
    citizen = create_user_in_db(db_session, "ana_cit@civicai.in", UserRole.CITIZEN)
    admin = create_user_in_db(db_session, "ana_admin@civicai.in", UserRole.ADMIN)

    client.post(
        "/api/v1/complaints",
        headers=auth_headers_for(citizen),
        json={
            "title": "Broken streetlight in Civil Lines",
            "description": "Three street light poles are not turning on at night.",
            "category": "Electricity and Streetlights",
            "location": "Civil Lines, Raipur",
            "ward_number": "Ward 42",
            "preferred_language": "English",
        },
    )

    headers = auth_headers_for(admin)
    overview = client.get("/api/v1/analytics/overview", headers=headers)
    assert overview.status_code == 200
    assert overview.json()["total_complaints"] == 1

    categories = client.get("/api/v1/analytics/categories", headers=headers)
    assert categories.status_code == 200
    elec = next(c for c in categories.json() if c["category"] == "Electricity and Streetlights")
    assert elec["count"] == 1

    priorities = client.get("/api/v1/analytics/priorities", headers=headers)
    assert priorities.status_code == 200

    trends = client.get("/api/v1/analytics/trends?days=7", headers=headers)
    assert trends.status_code == 200
    assert len(trends.json()) == 7

    depts = client.get("/api/v1/analytics/departments", headers=headers)
    assert depts.status_code == 200
    assert len(depts.json()) >= 7
