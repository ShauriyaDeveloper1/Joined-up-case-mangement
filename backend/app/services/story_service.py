import uuid
from pathlib import Path
from typing import List

from fastapi import UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import BadRequestError, ForbiddenError
from app.database.models.case import Case, CaseTimeline
from app.database.models.consent import ConsentScope
from app.database.models.story import CaseVideo, Transcript
from app.database.models.user import User, UserRole
from app.database.models.workflow import ProgressStage
from app.schemas.story import TextStoryCreateRequest
from app.services.consent_service import consent_service
from app.services.crisis_service import crisis_service
from app.services.progress_service import progress_service


class StoryService:
    async def upload_video(
        self, db: Session, case: Case, uploader: User, file: UploadFile
    ) -> CaseVideo:
        if uploader.role == UserRole.STUDENT and case.student_id != uploader.id:
            raise ForbiddenError("Students can only upload stories to their own case")
        if uploader.role not in {UserRole.STUDENT, UserRole.CASE_OWNER}:
            raise ForbiddenError("Only the student or case owner can upload a video story")

        settings = get_settings()
        filename = file.filename or "story.mp4"
        ext = Path(filename).suffix.lower()
        if ext not in settings.ALLOWED_VIDEO_EXTENSIONS:
            raise BadRequestError(
                f"Unsupported video file extension '{ext}'. Allowed: {settings.ALLOWED_VIDEO_EXTENSIONS}"
            )
        content_type = (file.content_type or "application/octet-stream").lower()
        if content_type not in settings.ALLOWED_VIDEO_CONTENT_TYPES:
            raise BadRequestError(f"Unsupported content type '{content_type}'")

        content = await file.read()
        size = len(content)
        if size == 0:
            raise BadRequestError("Uploaded video file is empty")
        if size > settings.max_video_size_bytes:
            raise BadRequestError(
                f"Video exceeds maximum allowed size of {settings.MAX_VIDEO_SIZE_MB} MB"
            )

        case_dir = settings.upload_path / case.id
        case_dir.mkdir(parents=True, exist_ok=True)
        stored_name = f"{uuid.uuid4().hex}{ext}"
        stored_path = case_dir / stored_name
        stored_path.write_bytes(content)

        video = CaseVideo(
            case_id=case.id,
            uploaded_by_id=uploader.id,
            original_filename=filename,
            stored_path=str(stored_path),
            content_type=content_type,
            file_size_bytes=size,
            status="uploaded",
        )
        db.add(video)
        db.flush()

        progress_service.record_stage(
            db,
            case,
            ProgressStage.STORY_SUBMITTED,
            f"Video story '{filename}' uploaded.",
            is_student_visible=True,
        )
        db.add(
            CaseTimeline(
                case_id=case.id,
                actor_id=uploader.id,
                event_type="story_uploaded",
                summary=f"Video story uploaded ({filename}).",
                is_internal=False,
            )
        )

        db.commit()
        db.refresh(video)
        return video

    def list_videos(self, db: Session, case: Case, viewer: User) -> List[CaseVideo]:
        consent_service.enforce_access(
            db=db,
            user=viewer,
            case=case,
            scope=ConsentScope.STORY_VIDEO,
            resource_type="case_video",
            resource_id=case.id,
        )
        return list(
            db.scalars(
                select(CaseVideo)
                .where(CaseVideo.case_id == case.id)
                .order_by(CaseVideo.created_at.desc())
            ).all()
        )

    def submit_text_story(
        self, db: Session, case: Case, uploader: User, data: TextStoryCreateRequest
    ) -> Transcript:
        if uploader.role == UserRole.STUDENT and case.student_id != uploader.id:
            raise ForbiddenError("Students can only submit stories to their own case")
        if uploader.role not in {UserRole.STUDENT, UserRole.CASE_OWNER, UserRole.REFERRER}:
            raise ForbiddenError("Not authorized to submit a text story")

        transcript = Transcript(
            case_id=case.id,
            video_id=None,
            source_type="text",
            provider="direct-text-input",
            content=data.content.strip(),
            language=data.language,
        )
        db.add(transcript)
        db.flush()

        progress_service.record_stage(
            db,
            case,
            ProgressStage.STORY_SUBMITTED,
            "Written story submitted by student.",
            is_student_visible=True,
        )
        db.add(
            CaseTimeline(
                case_id=case.id,
                actor_id=uploader.id,
                event_type="text_story_submitted",
                summary="Written story submitted.",
                is_internal=False,
            )
        )
        crisis_service.scan_and_flag(
            db=db,
            case=case,
            text=transcript.content,
            source_type="text_story",
            source_id=transcript.id,
        )
        db.commit()
        db.refresh(transcript)
        return transcript


story_service = StoryService()
