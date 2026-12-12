from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class HandoffCreateRequest(BaseModel):
    receiving_department_id: str
    receiving_team_id: Optional[str] = None
    reason: str = Field(min_length=3)
    slot_start: Optional[datetime] = None
    slot_end: Optional[datetime] = None
    location_or_link: Optional[str] = None
    deadline_hours: Optional[int] = Field(default=None, ge=1, le=336)


class HandoffRejectRequest(BaseModel):
    reason: str = Field(min_length=3)


class HandoffConfirmSlotRequest(BaseModel):
    confirmed: bool = True


class HandoffResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    case_id: str
    initiated_by_id: str
    receiving_department_id: str
    receiving_team_id: Optional[str]
    appointment_id: Optional[str]
    reason: str
    shared_summary_snapshot: Optional[str]
    status: str
    student_confirmed: bool
    accepted_by_id: Optional[str]
    accepted_at: Optional[datetime]
    rejected_reason: Optional[str]
    escalated_at: Optional[datetime]
    deadline_at: datetime
    created_at: datetime
    updated_at: datetime


class AppointmentCreateRequest(BaseModel):
    case_id: str
    department_id: str
    support_team_id: Optional[str] = None
    slot_start: datetime
    slot_end: datetime
    location_or_link: str = "Student Hub / Video Link"


class AppointmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    case_id: str
    department_id: str
    support_team_id: Optional[str]
    slot_start: datetime
    slot_end: datetime
    location_or_link: str
    status: str
    student_confirmed_at: Optional[datetime]
    created_at: datetime


class AvailableSlotResponse(BaseModel):
    slot_start: datetime
    slot_end: datetime
    location_or_link: str


class DepartmentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    code: str
    description: Optional[str]
    contact_email: Optional[str]
    is_active: bool
