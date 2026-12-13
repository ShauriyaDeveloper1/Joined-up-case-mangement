from typing import List

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database.models.case import Case
from app.database.models.user import User, UserRole
from app.database.models.workflow import ProgressEvent


class ProgressService:
    def record_stage(
        self,
        db: Session,
        case: Case,
        stage: str,
        description: str,
        is_student_visible: bool = True,
    ) -> ProgressEvent:
        case.current_stage = stage
        event = ProgressEvent(
            case_id=case.id,
            stage=stage,
            description=description,
            is_student_visible=is_student_visible,
        )
        db.add(event)
        return event

    def get_progress_history(
        self, db: Session, case: Case, viewer: User
    ) -> List[ProgressEvent]:
        stmt = (
            select(ProgressEvent)
            .where(ProgressEvent.case_id == case.id)
            .order_by(ProgressEvent.created_at.asc())
        )
        if viewer.role == UserRole.STUDENT:
            stmt = stmt.where(ProgressEvent.is_student_visible.is_(True))
        return list(db.scalars(stmt).all())


progress_service = ProgressService()
