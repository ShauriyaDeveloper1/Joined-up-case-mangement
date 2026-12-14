from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict


class ProgressEventResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    case_id: str
    stage: str
    description: str
    is_student_visible: bool
    created_at: datetime


class ProgressStageStatus(BaseModel):
    stage: str
    completed: bool


class ProgressTrackerResponse(BaseModel):
    case_id: str
    case_number: str
    current_stage: str
    status: str
    progress_percentage: float
    completed_stages: int
    total_stages: int
    stages: List[ProgressStageStatus] = []
    events: List[ProgressEventResponse]


class NotificationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    case_id: Optional[str]
    event_type: str
    title: str
    message: str
    is_read: bool
    read_at: Optional[datetime]
    created_at: datetime


class CrisisFlagResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    case_id: str
    source_type: str
    source_id: Optional[str]
    matched_keywords: str
    disclaimer: str
    status: str
    reviewed_by_id: Optional[str]
    review_notes: Optional[str]
    reviewed_at: Optional[datetime]
    created_at: datetime


class CrisisReviewRequest(BaseModel):
    status: str = "reviewed_by_human"
    review_notes: str
