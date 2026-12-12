from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field


class CaseCreateRequest(BaseModel):
    title: str = Field(min_length=3, max_length=255)
    description: Optional[str] = None
    category: str = Field(default="general", max_length=64)
    priority: str = Field(default="medium")
    student_id: Optional[str] = None
    primary_owner_id: Optional[str] = None
    initial_note: Optional[str] = None
    student_consent_confirmed: bool = False


class CaseUpdateRequest(BaseModel):
    title: Optional[str] = Field(default=None, min_length=3, max_length=255)
    description: Optional[str] = None
    category: Optional[str] = None
    priority: Optional[str] = None
    status: Optional[str] = None
    follow_up_date: Optional[datetime] = None


class CaseAssignRequest(BaseModel):
    new_owner_id: Optional[str] = None
    support_user_id: Optional[str] = None
    department_id: Optional[str] = None
    reason: Optional[str] = None


class CaseCloseRequest(BaseModel):
    closure_reason: str = Field(min_length=3)
    follow_up_date: Optional[datetime] = None


class CheckInRequest(BaseModel):
    feeling_better: bool = True
    needs_more_support: bool = False
    notes: Optional[str] = None


class CaseResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    case_number: str
    student_id: str
    primary_owner_id: str
    created_by_id: str
    title: str
    description: Optional[str]
    category: str
    priority: str
    status: str
    current_stage: str
    is_crisis_flagged: bool
    closure_reason: Optional[str]
    follow_up_date: Optional[datetime]
    closed_at: Optional[datetime]
    created_at: datetime
    updated_at: datetime


class TimelineEventResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    case_id: str
    actor_id: Optional[str]
    event_type: str
    summary: str
    details: Optional[str]
    is_internal: bool
    created_at: datetime


class TimelineNoteCreateRequest(BaseModel):
    summary: str = Field(min_length=2, max_length=500)
    details: Optional[str] = None
    is_internal: bool = True


class CaseListResponse(BaseModel):
    items: List[CaseResponse]
    total: int
