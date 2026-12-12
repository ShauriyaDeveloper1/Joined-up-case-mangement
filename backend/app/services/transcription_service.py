from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import BadRequestError, NotFoundError
from app.database.models.case import Case, CaseTimeline
from app.database.models.consent import ConsentScope
from app.database.models.story import CaseVideo, Transcript
from app.database.models.user import User
from app.integrations.transcription.base import TranscriptionProvider
from app.integrations.transcription.mock import MockTranscriptionProvider
from app.schemas.story import TranscribeRequest
from app.services.consent_service import consent_service
from app.services.crisis_service import crisis_service


class TranscriptionService:
    def __init__(self, provider: Optional[TranscriptionProvider] = None):
        self.provider = provider or MockTranscriptionProvider()

    def transcribe_case_video(
        self,
        db: Session,
        case: Case,
        actor: User,
        data: TranscribeRequest,
    ) -> Transcript:
        if data.video_id:
            video = db.get(CaseVideo, data.video_id)
            if not video or video.case_id != case.id:
                raise NotFoundError("Video not found for this case")
        else:
            video = db.scalar(
                select(CaseVideo)
                .where(CaseVideo.case_id == case.id)
                .order_by(CaseVideo.created_at.desc())
            )
            if not video:
                raise BadRequestError("No uploaded video found for this case")

        result = self.provider.transcribe(
            file_path=video.stored_path,
            original_filename=video.original_filename,
            language=data.language,
            transcript_override=data.transcript_override,
        )

        source_type = "voice" if video.content_type.startswith("audio/") else "video"
        transcript = Transcript(
            case_id=case.id,
            video_id=video.id,
            source_type=source_type,
            provider=result.provider,
            content=result.content,
            language=result.language,
        )
        video.status = "transcribed"
        db.add(transcript)
        db.flush()

        db.add(
            CaseTimeline(
                case_id=case.id,
                actor_id=actor.id,
                event_type="transcript_created",
                summary=f"Transcript generated via {result.provider}.",
                is_internal=False,
            )
        )

        crisis_service.scan_and_flag(
            db=db,
            case=case,
            text=transcript.content,
            source_type="transcript",
            source_id=transcript.id,
        )

        db.commit()
        db.refresh(transcript)
        return transcript

    def get_latest_transcript(self, db: Session, case: Case, viewer: User) -> Transcript:
        consent_service.enforce_access(
            db=db,
            user=viewer,
            case=case,
            scope=ConsentScope.TRANSCRIPT,
            resource_type="transcript",
            resource_id=case.id,
        )
        transcript = db.scalar(
            select(Transcript)
            .where(Transcript.case_id == case.id)
            .order_by(Transcript.created_at.desc())
        )
        if not transcript:
            raise NotFoundError("No transcript found for this case")
        return transcript


transcription_service = TranscriptionService()
