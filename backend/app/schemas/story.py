from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class CaseVideoResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    case_id: str
    uploaded_by_id: str
    original_filename: str
    content_type: str
    file_size_bytes: int
    status: str
    created_at: datetime


class TextStoryCreateRequest(BaseModel):
    content: str = Field(min_length=10, max_length=20000)
    language: str = "en"


class TranscribeRequest(BaseModel):
    video_id: Optional[str] = None
    language: str = "en"
    transcript_override: Optional[str] = None


class TranscriptResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    case_id: str
    video_id: Optional[str]
    source_type: str
    provider: str
    content: str
    language: str
    created_at: datetime


class SummaryGenerateRequest(BaseModel):
    transcript_id: Optional[str] = None


class SummaryApproveRequest(BaseModel):
    approved: bool = True
    feedback: Optional[str] = None
    what_happened: Optional[str] = None
    what_student_needs: Optional[str] = None
    what_student_struggles_with: Optional[str] = None


class SummaryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    case_id: str
    transcript_id: str
    provider: str
    what_happened: str
    what_student_needs: str
    what_student_struggles_with: str
    status: str
    student_feedback: Optional[str]
    approved_at: Optional[datetime]
    created_at: datetime
    updated_at: datetime
