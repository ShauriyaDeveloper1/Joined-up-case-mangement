from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import BadRequestError, ForbiddenError, NotFoundError
from app.database.models.case import Case, CaseTimeline
from app.database.models.consent import ConsentScope
from app.database.models.story import SummaryDocument, SummaryStatus, Transcript
from app.database.models.user import User, UserRole
from app.database.models.workflow import ProgressStage
from app.integrations.llm.base import SummarizationProvider
from app.integrations.llm.mock import MockSummarizationProvider
from app.schemas.story import SummaryApproveRequest, SummaryGenerateRequest
from app.services.consent_service import consent_service
from app.services.notification_service import notification_service
from app.services.progress_service import progress_service


class SummaryService:
    def __init__(self, provider: Optional[SummarizationProvider] = None):
        self.provider = provider or MockSummarizationProvider()

    def generate_summary(
        self,
        db: Session,
        case: Case,
        actor: User,
        data: SummaryGenerateRequest,
    ) -> SummaryDocument:
        if data.transcript_id:
            transcript = db.get(Transcript, data.transcript_id)
            if not transcript or transcript.case_id != case.id:
                raise NotFoundError("Transcript not found for this case")
        else:
            transcript = db.scalar(
                select(Transcript)
                .where(Transcript.case_id == case.id)
                .order_by(Transcript.created_at.desc())
            )
            if not transcript:
                raise BadRequestError("Cannot generate summary without a transcript")

        result = self.provider.summarize(transcript.content)

        summary = SummaryDocument(
            case_id=case.id,
            transcript_id=transcript.id,
            provider=result.provider,
            what_happened=result.what_happened,
            what_student_needs=result.what_student_needs,
            what_student_struggles_with=result.what_student_struggles_with,
            status=SummaryStatus.PENDING_REVIEW,
        )
        db.add(summary)
        db.flush()

        db.add(
            CaseTimeline(
                case_id=case.id,
                actor_id=actor.id,
                event_type="summary_generated",
                summary="Structured summary generated and awaiting student review.",
                is_internal=False,
            )
        )
        notification_service.notify(
            db=db,
            user_id=case.student_id,
            case_id=case.id,
            event_type="summary_ready",
            title=f"Summary Ready for Review ({case.case_number})",
            message="Please review and approve your story summary before it is shared with support teams.",
        )

        db.commit()
        db.refresh(summary)
        return summary

    def get_latest_summary(self, db: Session, case: Case, viewer: User) -> SummaryDocument:
        consent_service.enforce_access(
            db=db,
            user=viewer,
            case=case,
            scope=ConsentScope.SUMMARY,
            resource_type="summary_document",
            resource_id=case.id,
        )
        summary = db.scalar(
            select(SummaryDocument)
            .where(SummaryDocument.case_id == case.id)
            .order_by(SummaryDocument.created_at.desc())
        )
        if not summary:
            raise NotFoundError("No summary found for this case")

        # Support teams cannot view an unapproved AI summary
        if viewer.role == UserRole.SUPPORT_TEAM and summary.status != SummaryStatus.APPROVED:
            raise ForbiddenError("Summary has not yet been approved by the student for sharing")
        return summary

    def approve_summary(
        self,
        db: Session,
        case: Case,
        actor: User,
        data: SummaryApproveRequest,
    ) -> SummaryDocument:
        if actor.role != UserRole.STUDENT or case.student_id != actor.id:
            raise ForbiddenError("Only the case's student can review and approve the summary")

        summary = db.scalar(
            select(SummaryDocument)
            .where(SummaryDocument.case_id == case.id)
            .order_by(SummaryDocument.created_at.desc())
        )
        if not summary:
            raise NotFoundError("No summary found for this case")

        if data.what_happened is not None:
            summary.what_happened = data.what_happened
        if data.what_student_needs is not None:
            summary.what_student_needs = data.what_student_needs
        if data.what_student_struggles_with is not None:
            summary.what_student_struggles_with = data.what_student_struggles_with
        summary.student_feedback = data.feedback

        if data.approved:
            summary.status = SummaryStatus.APPROVED
            summary.approved_at = datetime.now(timezone.utc)
            progress_service.record_stage(
                db,
                case,
                ProgressStage.SUMMARY_APPROVED,
                "Student reviewed and approved the story summary.",
                is_student_visible=True,
            )
            db.add(
                CaseTimeline(
                    case_id=case.id,
                    actor_id=actor.id,
                    event_type="summary_approved",
                    summary="Student approved the structured summary for sharing.",
                    is_internal=False,
                )
            )
            notification_service.notify(
                db=db,
                user_id=case.primary_owner_id,
                case_id=case.id,
                event_type="summary_approved",
                title=f"Summary Approved ({case.case_number})",
                message="The student has approved their story summary.",
            )
        else:
            summary.status = SummaryStatus.REJECTED
            db.add(
                CaseTimeline(
                    case_id=case.id,
                    actor_id=actor.id,
                    event_type="summary_rejected",
                    summary="Student requested changes to the summary.",
                    details=data.feedback,
                    is_internal=False,
                )
            )

        db.commit()
        db.refresh(summary)
        return summary


summary_service = SummaryService()
