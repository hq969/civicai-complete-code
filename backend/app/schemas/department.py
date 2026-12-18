"""Department management schemas."""

from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, Field


class DepartmentCreate(BaseModel):
    department_name: str = Field(..., min_length=2, max_length=120)
    description: Optional[str] = Field(None, max_length=1000)


class DepartmentUpdate(BaseModel):
    department_name: Optional[str] = Field(None, min_length=2, max_length=120)
    description: Optional[str] = Field(None, max_length=1000)


class DepartmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    department_name: str
    description: Optional[str] = None
    created_at: datetime
    officer_count: int = 0
    active_complaints_count: int = 0
