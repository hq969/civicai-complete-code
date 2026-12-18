"""Google Gemini AI complaint intelligence service with structured output and fallback."""

from concurrent.futures import ThreadPoolExecutor, TimeoutError as FuturesTimeoutError
import logging
import random
import re
import time
from typing import Dict, List, Optional, Tuple

from google import genai
from google.genai import _interactions as interactions_errors
from google.genai import errors as genai_errors
import httpx
from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.constants import (
    AnalysisStatus,
    CATEGORY_TO_DEPARTMENT,
    COMPLAINT_CATEGORIES,
    PriorityLevel,
)
from app.models.ai_analysis import AIAnalysis
from app.models.complaint import Complaint
from app.schemas.ai import GeminiAnalysisPayload

logger = logging.getLogger("civicai.ai")

SYSTEM_INSTRUCTION = """You are CivicAI's municipal complaint triage analyst for Raipur Municipal Corporation (Raipur, Chhattisgarh, India).
Analyze the citizen's civic complaint (which may be in English, Hindi, or mixed Hinglish) and classify it accurately.

Rules:
1. Choose `category` strictly from:
   - "Roads and Infrastructure"
   - "Waste Management"
   - "Water Supply"
   - "Drainage and Sewage"
   - "Electricity and Streetlights"
   - "Public Health and Sanitation"
   - "Traffic and Transportation"
   - "Other"
2. Choose `priority` strictly from: "LOW", "MEDIUM", "HIGH", "CRITICAL".
   - Use CRITICAL only for severe immediate public safety hazards (e.g. live fallen electrical wire, major road collapse, severe sewage flooding, contaminated drinking water outbreak risk).
   - Use HIGH for urgent disruptions affecting many residents or sanitation/water outages lasting multiple days.
   - Use MEDIUM for standard municipal repair or collection issues.
   - Use LOW for minor cosmetic or non-urgent requests.
3. Recommend the most appropriate department from:
   - "Public Works Department"
   - "Sanitation Department"
   - "Water Supply Department"
   - "Electrical Department"
   - "Drainage Department"
   - "Traffic Department"
   - "Public Health Department"
4. Detect the primary language ("English" or "Hindi").
5. Write a concise, objective `summary` (1-2 sentences) in English based ONLY on the facts stated in the complaint.
6. Extract 2 to 6 relevant `keywords`.
7. Provide a practical municipal `recommended_action` (e.g., inspection, crew assignment, repair).
8. Do NOT invent facts, do NOT claim the complaint has been independently verified, and do NOT claim automatic dispatch of emergency services.
"""

KEYWORD_RULES: List[Tuple[str, str, List[str]]] = [
    (
        "Waste Management",
        "Sanitation Department",
        [
            "garbage", "trash", "waste", "dump", "bin", "dustbin", "litter", "collection",
            "कचरा", "कूड़ा", "गंदगी", "सफाई", "डस्टबिन",
        ],
    ),
    (
        "Water Supply",
        "Water Supply Department",
        [
            "water", "pipe", "pipeline", "tap", "supply", "drinking", "leakage", "tanker",
            "पानी", "जल", "नल", "पाइप", "पेयजल", "टंकी",
        ],
    ),
    (
        "Drainage and Sewage",
        "Drainage Department",
        [
            "drain", "drainage", "sewage", "sewer", "manhole", "waterlogging", "clogged", "gutter",
            "नाली", "नाला", "सीवर", "सीवेज", "जलभराव", "गंदा पानी",
        ],
    ),
    (
        "Electricity and Streetlights",
        "Electrical Department",
        [
            "streetlight", "street light", "lamp", "light", "pole", "electric", "electricity",
            "wire", "transformer", "dark", "बिजली", "लाइट", "स्ट्रीट लाइट", "खंभा", "तार", "अंधेरा",
        ],
    ),
    (
        "Roads and Infrastructure",
        "Public Works Department",
        [
            "road", "pothole", "potholes", "footpath", "pavement", "bridge", "crack", "asphalt",
            "सड़क", "गड्ढा", "गड्ढे", "फुटपाथ", "पुल", "मरम्मत",
        ],
    ),
    (
        "Public Health and Sanitation",
        "Public Health Department",
        [
            "mosquito", "dengue", "malaria", "fogging", "sanitation", "stagnant", "odor", "smell",
            "hygiene", "dead animal", "मच्छर", "डेंगू", "मलेरिया", "फॉगिंग", "बदबू", "स्वास्थ्य",
        ],
    ),
    (
        "Traffic and Transportation",
        "Traffic Department",
        [
            "traffic", "signal", "junction", "crossing", "zebra", "parking", "congestion",
            "signboard", "bus", "ट्रैफिक", "सिग्नल", "यातायात", "चौराहा", "जाम",
        ],
    ),
]

CRITICAL_HINTS = [
    "live wire", "electrocution", "sparking", "collapse", "collapsed", "flooding",
    "contaminated", "hospital", "accident", "open manhole", "emergency", "danger",
    "करंट", "गिर गया", "खतरा", "दुर्घटना", "खुला मैनहोल", "चिंगारी",
]

HIGH_HINTS = [
    "days", "week", "overflow", "overflowing", "blocked", "broken", "no water",
    "unhealthy", "school", "children", "severe", "urgent", "कई दिनों", "बंद", "टूटा", "ओवरफ्लो",
]


def _detect_language(text: str, preferred_language: str) -> str:
    if re.search(r"[\u0900-\u097F]", text):
        return "Hindi"
    if preferred_language in {"Hindi", "English"}:
        return preferred_language
    return "English"


def build_fallback_analysis(
    title: str,
    description: str,
    user_category: str,
    preferred_language: str,
) -> GeminiAnalysisPayload:
    """Deterministic multilingual keyword fallback when Gemini is unavailable."""
    combined = f"{title} {description}".lower()
    detected_language = _detect_language(f"{title} {description}", preferred_language)

    best_category = user_category if user_category in COMPLAINT_CATEGORIES else "Other"
    best_dept = CATEGORY_TO_DEPARTMENT.get(best_category, "Public Works Department")
    matched_keywords: List[str] = []
    best_score = 0

    for category, department, kw_list in KEYWORD_RULES:
        hits = [kw for kw in kw_list if kw in combined]
        if len(hits) > best_score:
            best_score = len(hits)
            best_category = category
            best_dept = department
            matched_keywords = hits[:5]

    if not matched_keywords:
        words = [w for w in re.findall(r"[a-zA-Z\u0900-\u097F]{4,}", combined) if w not in {"near", "from", "with", "this", "that", "have", "been"}]
        matched_keywords = list(dict.fromkeys(words[:4])) or ["civic", "raipur"]

    if any(hint in combined for hint in CRITICAL_HINTS):
        priority = PriorityLevel.CRITICAL.value
    elif any(hint in combined for hint in HIGH_HINTS):
        priority = PriorityLevel.HIGH.value
    else:
        priority = PriorityLevel.MEDIUM.value

    summary_text = title.strip()
    if len(summary_text) < 12:
        summary_text = f"{best_category} issue reported: {title.strip()}"

    recommended_action = (
        f"Assign to {best_dept} for field inspection and scheduled remediation. "
        "(Generated via fallback classifier while AI service was unavailable.)"
    )

    return GeminiAnalysisPayload(
        category=best_category,
        priority=priority,
        department=best_dept,
        language=detected_language,
        summary=summary_text[:450],
        keywords=matched_keywords,
        recommended_action=recommended_action,
        confidence=0.62 if best_score > 0 else 0.45,
    )


def _is_real_api_key(api_key: str) -> bool:
    if not api_key:
        return False
    lowered = api_key.strip().lower()
    placeholders = {"your-google-gemini-api-key-here", "changeme", "none", "test", ""}
    return lowered not in placeholders and not lowered.startswith("your-")


def _sanitize_error_message(message: str, api_key: str = "") -> str:
    """Strip any API key material from error strings before logging or persisting."""
    sanitized = str(message)
    if api_key:
        sanitized = sanitized.replace(api_key, "[REDACTED]")
    sanitized = re.sub(r"AIza[0-9A-Za-z_-]{10,}", "[REDACTED_KEY]", sanitized)
    sanitized = re.sub(r"AQ\.[0-9A-Za-z._-]{10,}", "[REDACTED_KEY]", sanitized)
    sanitized = re.sub(r"(key=)[^&\s\"']+", r"\1[REDACTED]", sanitized, flags=re.IGNORECASE)
    return sanitized[:500]


def _is_invalid_api_key_error(exc: Exception) -> bool:
    code = getattr(exc, "status_code", None) or getattr(exc, "code", None)
    text = str(exc).lower()
    if code in {401, 403}:
        return True
    if code == 400 and ("api_key_invalid" in text or "api key not valid" in text or "invalid api key" in text):
        return True
    return False


def _backoff_with_jitter(attempt: int) -> float:
    base = min(4.0, 0.5 * (2 ** (attempt - 1)))
    return base + random.uniform(0.0, 0.35)


def _call_gemini_once(
    api_key: str,
    model_name: str,
    prompt_text: str,
    timeout_seconds: int,
) -> GeminiAnalysisPayload:
    """Invoke Google Gemini Interactions API with structured JSON schema output."""
    client = genai.Client(
        api_key=api_key,
        http_options={"timeout": timeout_seconds * 1000},
    )

    def _run():
        return client.interactions.create(
            model=model_name,
            system_instruction=SYSTEM_INSTRUCTION,
            input=prompt_text,
            response_format={
                "type": "text",
                "mime_type": "application/json",
                "schema": GeminiAnalysisPayload.model_json_schema(),
            },
            timeout=float(timeout_seconds),
            store=False,
        )

    executor = ThreadPoolExecutor(max_workers=1)
    try:
        future = executor.submit(_run)
        interaction = future.result(timeout=timeout_seconds)
    finally:
        executor.shutdown(wait=False)

    raw_text = getattr(interaction, "output_text", None)
    if not raw_text:
        raise ValueError("Gemini returned empty output_text")

    return GeminiAnalysisPayload.model_validate_json(raw_text)


def analyze_complaint_with_gemini(
    title: str,
    description: str,
    category: str,
    location: str,
    ward_number: str,
    preferred_language: str,
) -> Tuple[GeminiAnalysisPayload, str, str, Optional[str]]:
    """
    Analyze complaint using Google Gemini API with bounded retries, jitter, and graceful fallback.

    Returns:
        (payload, model_used, analysis_status, error_message)
    """
    settings = get_settings()
    api_key = settings.effective_gemini_api_key
    if not _is_real_api_key(api_key):
        fallback = build_fallback_analysis(title, description, category, preferred_language)
        return (
            fallback,
            "rule-based-fallback",
            AnalysisStatus.FALLBACK.value,
            "GEMINI_API_KEY is not configured; used rule-based fallback classification.",
        )

    prompt_text = (
        f"Title: {title}\n"
        f"Description: {description}\n"
        f"Citizen Selected Category: {category}\n"
        f"Location: {location}\n"
        f"Ward: {ward_number}\n"
        f"Preferred Language: {preferred_language}\n"
    )

    last_error: Optional[str] = None
    max_attempts = max(1, settings.GEMINI_MAX_RETRIES + 1)
    for attempt in range(1, max_attempts + 1):
        try:
            payload = _call_gemini_once(
                api_key=api_key,
                model_name=settings.GEMINI_MODEL,
                prompt_text=prompt_text,
                timeout_seconds=settings.GEMINI_TIMEOUT_SECONDS,
            )
            return payload, settings.GEMINI_MODEL, AnalysisStatus.COMPLETED.value, None
        except interactions_errors.APITimeoutError:
            last_error = f"Gemini request timed out after {settings.GEMINI_TIMEOUT_SECONDS}s."
            logger.warning("Gemini request timed out (attempt %d/%d)", attempt, max_attempts)
        except interactions_errors.APIConnectionError as exc:
            last_error = _sanitize_error_message(f"Network error contacting Gemini API: {exc}", api_key)
            logger.warning("Gemini connection error (attempt %d/%d)", attempt, max_attempts)
        except (genai_errors.APIError, interactions_errors.APIError) as exc:
            code = getattr(exc, "status_code", None) or getattr(exc, "code", None)
            if _is_invalid_api_key_error(exc):
                last_error = f"Gemini authentication failed (HTTP {code}): invalid or unauthorized API key."
                logger.error("Gemini API key rejected (HTTP %s); falling back immediately.", code)
                break
            if code == 429:
                last_error = "Gemini API rate limit exceeded (HTTP 429)."
                logger.warning("Gemini HTTP 429 rate limit (attempt %d/%d)", attempt, max_attempts)
            elif code in {500, 502, 503, 504}:
                last_error = f"Gemini service temporarily unavailable (HTTP {code})."
                logger.warning("Gemini HTTP %s service unavailable (attempt %d/%d)", code, attempt, max_attempts)
            else:
                last_error = _sanitize_error_message(
                    f"Gemini API error (HTTP {code}): {exc}", api_key
                )
                logger.warning("Gemini APIError HTTP %s (attempt %d/%d)", code, attempt, max_attempts)
        except (ValidationError, ValueError) as exc:
            last_error = _sanitize_error_message(f"Malformed AI output: {exc}", api_key)
            logger.warning("Gemini structured output validation failed (attempt %d/%d)", attempt, max_attempts)
        except (FuturesTimeoutError, TimeoutError, httpx.TimeoutException):
            last_error = f"Gemini request timed out after {settings.GEMINI_TIMEOUT_SECONDS}s."
            logger.warning("Gemini request timed out (attempt %d/%d)", attempt, max_attempts)
        except (httpx.RequestError, ConnectionError, OSError) as exc:
            last_error = _sanitize_error_message(f"Network error contacting Gemini API: {type(exc).__name__}", api_key)
            logger.warning("Gemini network error %s (attempt %d/%d)", type(exc).__name__, attempt, max_attempts)
        except Exception as exc:
            last_error = _sanitize_error_message(f"Gemini unexpected error ({type(exc).__name__}): {exc}", api_key)
            logger.warning("Gemini call failed (attempt %d/%d): %s", attempt, max_attempts, type(exc).__name__)

        if attempt < max_attempts:
            time.sleep(_backoff_with_jitter(attempt))

    fallback = build_fallback_analysis(title, description, category, preferred_language)
    return (
        fallback,
        "rule-based-fallback",
        AnalysisStatus.FALLBACK.value,
        last_error,
    )


def run_and_persist_analysis(db: Session, complaint: Complaint) -> AIAnalysis:
    """Run AI analysis for a complaint and upsert its AIAnalysis record."""
    payload, model_used, analysis_status, error_message = analyze_complaint_with_gemini(
        title=complaint.title,
        description=complaint.description,
        category=complaint.category,
        location=complaint.location,
        ward_number=complaint.ward_number,
        preferred_language=complaint.preferred_language,
    )

    existing: Optional[AIAnalysis] = (
        db.query(AIAnalysis).filter(AIAnalysis.complaint_id == complaint.id).first()
    )
    if existing:
        existing.model_name = model_used
        existing.detected_category = payload.category
        existing.detected_priority = payload.priority
        existing.detected_language = payload.language
        existing.ai_summary = payload.summary
        existing.recommended_department = payload.department
        existing.recommended_action = payload.recommended_action
        existing.keywords = payload.keywords
        existing.confidence_score = payload.confidence
        existing.analysis_status = analysis_status
        existing.error_message = error_message
        record = existing
    else:
        record = AIAnalysis(
            complaint_id=complaint.id,
            model_name=model_used,
            detected_category=payload.category,
            detected_priority=payload.priority,
            detected_language=payload.language,
            ai_summary=payload.summary,
            recommended_department=payload.department,
            recommended_action=payload.recommended_action,
            keywords=payload.keywords,
            confidence_score=payload.confidence,
            analysis_status=analysis_status,
            error_message=error_message,
        )
        db.add(record)

    # Apply AI-detected priority if complaint is still newly submitted
    if complaint.status == "SUBMITTED":
        complaint.priority = payload.priority

    db.commit()
    db.refresh(record)
    return record
