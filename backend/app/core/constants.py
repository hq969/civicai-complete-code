"""Domain constants and enumerations for CivicAI."""

from enum import Enum


class UserRole(str, Enum):
    CITIZEN = "CITIZEN"
    ADMIN = "ADMIN"
    OFFICER = "OFFICER"


class ComplaintStatus(str, Enum):
    SUBMITTED = "SUBMITTED"
    UNDER_REVIEW = "UNDER_REVIEW"
    ASSIGNED = "ASSIGNED"
    IN_PROGRESS = "IN_PROGRESS"
    RESOLVED = "RESOLVED"
    REJECTED = "REJECTED"
    REOPENED = "REOPENED"


class PriorityLevel(str, Enum):
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"
    CRITICAL = "CRITICAL"


class AnalysisStatus(str, Enum):
    COMPLETED = "COMPLETED"
    FALLBACK = "FALLBACK"
    FAILED = "FAILED"
    PENDING = "PENDING"


COMPLAINT_CATEGORIES = [
    "Roads and Infrastructure",
    "Waste Management",
    "Water Supply",
    "Drainage and Sewage",
    "Electricity and Streetlights",
    "Public Health and Sanitation",
    "Traffic and Transportation",
    "Other",
]

DEFAULT_DEPARTMENTS = [
    {
        "department_name": "Public Works Department",
        "description": "Manages road repairs, potholes, bridges, footpaths, and civic structural infrastructure in Raipur.",
    },
    {
        "department_name": "Sanitation Department",
        "description": "Handles solid waste collection, garbage disposal, street sweeping, and public hygiene.",
    },
    {
        "department_name": "Water Supply Department",
        "description": "Oversees municipal drinking water pipelines, supply schedules, leaks, and water quality.",
    },
    {
        "department_name": "Electrical Department",
        "description": "Maintains street lighting, public pole wiring, and municipal electrical infrastructure.",
    },
    {
        "department_name": "Drainage Department",
        "description": "Responsible for storm water drains, sewage lines, desilting, and waterlogging prevention.",
    },
    {
        "department_name": "Traffic Department",
        "description": "Manages traffic signals, road signage, pedestrian crossings, and junction safety infrastructure.",
    },
    {
        "department_name": "Public Health Department",
        "description": "Handles vector control, fogging, stagnant water sanitation, and public health hazards.",
    },
]

CATEGORY_TO_DEPARTMENT = {
    "Roads and Infrastructure": "Public Works Department",
    "Waste Management": "Sanitation Department",
    "Water Supply": "Water Supply Department",
    "Drainage and Sewage": "Drainage Department",
    "Electricity and Streetlights": "Electrical Department",
    "Public Health and Sanitation": "Public Health Department",
    "Traffic and Transportation": "Traffic Department",
    "Other": "Public Works Department",
}

ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
ALLOWED_IMAGE_MIME_TYPES = {"image/jpeg", "image/png", "image/webp"}
