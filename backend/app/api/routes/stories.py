from typing import List

from fastapi import APIRouter, Depends, File, UploadFile, status
from sqlalchemy.orm import Session

from app.core.permissions import get_current_user
from app.database.connection import get_db
from app.database.models.user import User
from app.schemas.story import (
    CaseVideoResponse,
    SummaryApproveRequest,
    SummaryGenerateRequest,
    SummaryResponse,
    TextStoryCreateRequest,
    TranscribeRequest,
    TranscriptResponse,
)
from app.services.case_service import case_service
from app.services.story_service import story_service
from app.services.summary_service import summary_service
from app.services.transcription_service import transcription_service

router = APIRouter(prefix="/cases/{case_id}", tags=["Video Story & Summary"])


@router.post("/story", response_model=CaseVideoResponse, status_code=status.HTTP_201_CREATED)
async def upload_story(
    case_id: str,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    case = case_service.get_case_or_404(db, case_id)
    return await story_service.upload_video(db, case, current_user, file)


@router.post("/story/text", response_model=TranscriptResponse, status_code=status.HTTP_201_CREATED)
def submit_text_story(
    case_id: str,
    payload: TextStoryCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    case = case_service.get_case_or_404(db, case_id)
    return story_service.submit_text_story(db, case, current_user, payload)


@router.get("/story", response_model=List[CaseVideoResponse])
def list_stories(
    case_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    case = case_service.get_case_or_404(db, case_id)
    return story_service.list_videos(db, case, current_user)


@router.post("/transcribe", response_model=TranscriptResponse, status_code=status.HTTP_201_CREATED)
def transcribe_story(
    case_id: str,
    payload: TranscribeRequest = TranscribeRequest(),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    case = case_service.get_case_or_404(db, case_id)
    return transcription_service.transcribe_case_video(db, case, current_user, payload)


@router.get("/transcript", response_model=TranscriptResponse)
def get_transcript(
    case_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    case = case_service.get_case_or_404(db, case_id)
    return transcription_service.get_latest_transcript(db, case, current_user)


@router.post("/summary/generate", response_model=SummaryResponse, status_code=status.HTTP_201_CREATED)
def generate_summary(
    case_id: str,
    payload: SummaryGenerateRequest = SummaryGenerateRequest(),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    case = case_service.get_case_or_404(db, case_id)
    return summary_service.generate_summary(db, case, current_user, payload)


@router.get("/summary", response_model=SummaryResponse)
def get_summary(
    case_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    case = case_service.get_case_or_404(db, case_id)
    return summary_service.get_latest_summary(db, case, current_user)


@router.post("/summary/approve", response_model=SummaryResponse)
def approve_summary(
    case_id: str,
    payload: SummaryApproveRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    case = case_service.get_case_or_404(db, case_id)
    return summary_service.approve_summary(db, case, current_user, payload)
