from datetime import datetime, timezone
from typing import List, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import BadRequestError, NotFoundError
from app.database.models.case import Case, CaseTimeline
from app.database.models.user import User, UserRole
from app.database.models.workflow import CrisisFlag, CrisisFlagStatus
from app.services.notification_service import notification_service


class CrisisService:
    """
    Configurable keyword-based safeguard.
    Flags text for immediate human review without making clinical decisions or diagnoses.
    """

    def scan_and_flag(
        self,
        db: Session,
        case: Case,
        text: str,
        source_type: str,
        source_id: Optional[str] = None,
    ) -> Optional[CrisisFlag]:
        if not text:
            return None
        settings = get_settings()
        lowered = text.lower()
        matched = [kw for kw in settings.crisis_keyword_list if kw in lowered]
        if not matched:
            return None

        flag = CrisisFlag(
            case_id=case.id,
            source_type=source_type,
            source_id=source_id,
            matched_keywords=", ".join(matched),
            status=CrisisFlagStatus.PENDING_HUMAN_REVIEW,
        )
        db.add(flag)
        case.is_crisis_flagged = True

        db.add(
            CaseTimeline(
                case_id=case.id,
                actor_id=None,
                event_type="crisis_keyword_flag",
                summary="Automated crisis keyword safeguard triggered; queued for human review.",
                details=f"Source: {source_type}. Matched keywords: {', '.join(matched)}. "
                "Note: Not a clinical assessment.",
                is_internal=True,
            )
        )

        # Notify primary case owner and all active case_owner/safeguarding staff
        notified_ids = set()
        if case.primary_owner_id:
            notified_ids.add(case.primary_owner_id)
        staff_owners = db.scalars(
            select(User).where(User.role == UserRole.CASE_OWNER, User.is_active.is_(True))
        ).all()
        for owner in staff_owners:
            notified_ids.add(owner.id)

        for uid in notified_ids:
            notification_service.notify(
                db=db,
                user_id=uid,
                case_id=case.id,
                event_type="crisis_flag",
                title=f"URGENT Human Review Required: {case.case_number}",
                message=(
                    f"Keyword safeguard triggered on {source_type} for case {case.case_number}. "
                    "Please review immediately. This is a keyword flag, not a clinical assessment."
                ),
            )
        return flag

    def list_flags(self, db: Session, case_id: str) -> List[CrisisFlag]:
        stmt = (
            select(CrisisFlag)
            .where(CrisisFlag.case_id == case_id)
            .order_by(CrisisFlag.created_at.desc())
        )
        return list(db.scalars(stmt).all())

    def review_flag(
        self,
        db: Session,
        flag_id: str,
        reviewer: User,
        status: str,
        review_notes: str,
    ) -> CrisisFlag:
        flag = db.get(CrisisFlag, flag_id)
        if not flag:
            raise NotFoundError("Crisis flag not found")
        if status not in {CrisisFlagStatus.REVIEWED_BY_HUMAN, CrisisFlagStatus.RESOLVED}:
            raise BadRequestError("Invalid review status")

        flag.status = status
        flag.reviewed_by_id = reviewer.id
        flag.review_notes = review_notes
        flag.reviewed_at = datetime.now(timezone.utc)

        # Once no flags on the case are pending, the case no longer reads as
        # crisis-flagged (keeps badge counts honest).
        still_pending = db.scalars(
            select(CrisisFlag).where(
                CrisisFlag.case_id == flag.case_id,
                CrisisFlag.status == CrisisFlagStatus.PENDING_HUMAN_REVIEW,
                CrisisFlag.id != flag.id,
            )
        ).first()
        case = db.get(Case, flag.case_id)
        if case and not still_pending:
            case.is_crisis_flagged = False

        db.add(
            CaseTimeline(
                case_id=flag.case_id,
                actor_id=reviewer.id,
                event_type="crisis_flag_reviewed",
                summary=f"Human review completed for safeguard flag ({status}).",
                details=review_notes,
                is_internal=True,
            )
        )
        db.commit()
        db.refresh(flag)
        return flag


crisis_service = CrisisService()
