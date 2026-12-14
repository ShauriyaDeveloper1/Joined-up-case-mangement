from typing import List

from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import ForbiddenError, NotFoundError
from app.core.permissions import get_current_user, require_roles
from app.database.connection import get_db
from app.database.models.consent import ConsentScope
from app.database.models.user import Department, User, UserRole
from app.database.models.workflow import CrisisFlag, ProgressStage
from app.integrations.calendar.mock import MockCalendarProvider
from app.schemas.handoff import (
    AppointmentCreateRequest,
    AppointmentResponse,
    AvailableSlotResponse,
    DepartmentResponse,
)
from app.schemas.workflow import (
    CrisisFlagResponse,
    CrisisReviewRequest,
    NotificationResponse,
    ProgressStageStatus,
    ProgressTrackerResponse,
)
from app.services.case_service import case_service
from app.services.consent_service import consent_service
from app.services.crisis_service import crisis_service
from app.services.handoff_service import handoff_service
from app.services.notification_service import notification_service
from app.services.progress_service import progress_service

router = APIRouter(tags=["Progress, Notifications, Crisis & Departments"])
calendar_provider = MockCalendarProvider()

# Single source of truth for the progress tracker: the stage constants themselves.
STAGE_ORDER = [
    ProgressStage.CASE_OPENED,
    ProgressStage.STORY_SUBMITTED,
    ProgressStage.CONSENT_CONFIRMED,
    ProgressStage.SUMMARY_APPROVED,
    ProgressStage.HANDOFF_INITIATED,
    ProgressStage.HANDOFF_ACCEPTED,
    ProgressStage.SUPPORT_UNDERWAY,
    ProgressStage.SWARM_ACTIVE,
    ProgressStage.CASE_CLOSED,
]


@router.get("/cases/{case_id}/progress", response_model=ProgressTrackerResponse)
def get_progress(
    case_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    case = case_service.get_case_or_404(db, case_id)
    consent_service.enforce_access(
        db=db,
        user=current_user,
        case=case,
        scope=ConsentScope.CASE_OVERVIEW,
        resource_type="progress",
        resource_id=case.id,
    )
    events = progress_service.get_progress_history(db, case, current_user)
    seen = {e.stage for e in events}
    completed = len([s for s in STAGE_ORDER if s in seen])
    total = len(STAGE_ORDER)
    pct = round((completed / total) * 100.0, 2) if total else 0.0
    return ProgressTrackerResponse(
        case_id=case.id,
        case_number=case.case_number,
        current_stage=case.current_stage,
        status=case.status,
        progress_percentage=pct,
        completed_stages=completed,
        total_stages=total,
        stages=[ProgressStageStatus(stage=s, completed=s in seen) for s in STAGE_ORDER],
        events=events,
    )


@router.get("/notifications", response_model=List[NotificationResponse])
def list_notifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return notification_service.list_for_user(db, current_user.id)


@router.patch("/notifications/{notification_id}/read", response_model=NotificationResponse)
def mark_notification_read(
    notification_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return notification_service.mark_read(db, notification_id, current_user.id)


@router.get("/cases/{case_id}/crisis-flags", response_model=List[CrisisFlagResponse])
def list_crisis_flags(
    case_id: str,
    current_user: User = Depends(
        require_roles(UserRole.CASE_OWNER, UserRole.SUPPORT_TEAM, UserRole.SYSTEM)
    ),
    db: Session = Depends(get_db),
):
    case = case_service.get_case_or_404(db, case_id)
    consent_service.enforce_access(
        db=db,
        user=current_user,
        case=case,
        scope=ConsentScope.CASE_OVERVIEW,
        resource_type="crisis_flags",
        resource_id=case.id,
    )
    return crisis_service.list_flags(db, case_id)


@router.post("/crisis-flags/{flag_id}/review", response_model=CrisisFlagResponse)
def review_crisis_flag(
    flag_id: str,
    payload: CrisisReviewRequest,
    current_user: User = Depends(require_roles(UserRole.CASE_OWNER, UserRole.SUPPORT_TEAM)),
    db: Session = Depends(get_db),
):
    flag = db.get(CrisisFlag, flag_id)
    if not flag:
        raise NotFoundError("Crisis flag not found")
    case = case_service.get_case_or_404(db, flag.case_id)
    consent_service.enforce_access(
        db=db,
        user=current_user,
        case=case,
        scope=ConsentScope.CASE_OVERVIEW,
        resource_type="crisis_flag_review",
        resource_id=flag.id,
    )
    return crisis_service.review_flag(db, flag_id, current_user, payload.status, payload.review_notes)


@router.get("/departments", response_model=List[DepartmentResponse])
def list_departments(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return list(
        db.scalars(select(Department).where(Department.is_active.is_(True)).order_by(Department.name)).all()
    )


@router.get("/departments/{department_id}/availability", response_model=List[AvailableSlotResponse])
def get_department_availability(
    department_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    dept = db.get(Department, department_id)
    if not dept:
        raise NotFoundError("Department not found")
    return calendar_provider.get_available_slots(department_id)


@router.post("/appointments", response_model=AppointmentResponse, status_code=status.HTTP_201_CREATED)
def create_appointment(
    payload: AppointmentCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return handoff_service.create_appointment(db, current_user, payload)


@router.post("/system/run-escalations", tags=["System"])
def trigger_escalations(
    current_user: User = Depends(require_roles(UserRole.CASE_OWNER, UserRole.SYSTEM)),
    db: Session = Depends(get_db),
):
    escalated = handoff_service.escalate_overdue_handoffs(db)
    reminded = swarm_service_reminders(db)
    return {"escalated_handoffs": escalated, "task_reminders_sent": reminded}


def swarm_service_reminders(db: Session) -> int:
    from app.services.swarm_service import swarm_service

    return swarm_service.notify_approaching_deadlines(db)
