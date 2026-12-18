"""Analytics response schemas."""

from typing import List
from pydantic import BaseModel


class AnalyticsOverviewResponse(BaseModel):
    total_complaints: int
    pending_complaints: int
    in_progress_complaints: int
    resolved_complaints: int
    rejected_complaints: int
    high_priority_complaints: int
    resolution_rate: float
    avg_rating: float


class CategoryStat(BaseModel):
    category: str
    count: int


class PriorityStat(BaseModel):
    priority: str
    count: int


class TrendPoint(BaseModel):
    date: str
    submitted: int
    resolved: int


class DepartmentPerformanceStat(BaseModel):
    department_id: int
    department_name: str
    total_assigned: int
    resolved_count: int
    pending_count: int
    resolution_rate: float
