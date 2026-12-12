from datetime import datetime, timedelta, timezone
from typing import List, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import BadRequestError, ForbiddenError, NotFoundError
from app.database.models.case import Case, CaseStatus, CaseTimeline
from app.database.models.consent import ConsentScope
from app.database.models.handoff import (
    Appointment,
    AppointmentStatus,
    Handoff,
    HandoffStatus,
)
from app.database.models.story import SummaryDocument, SummaryStatus
from app.database.models.user import Department, Staff, SupportTeam, User, UserRole
from app.database.models.workflow import ProgressStage
from app.integrations.calendar.base import CalendarProvider
from app.integrations.calendar.mock import MockCalendarProvider
from app.schemas.handoff import AppointmentCreateRequest, HandoffCreateRequest
from app.services.consent_service import consent_service
from app.services.notification_service import notification_service
from app.services.progress_service import progress_service


class HandoffService:
    def __init__(self, calendar_provider: Optional[CalendarProvider] = None):
        self.calendar_provider = calendar_provider or MockCalendarProvider()

    def create_handoff(
        self, db: Session, case: Case, actor: User, data: HandoffCreateRequest
    ) -> Handoff:
        if actor.role != UserRole.CASE_OWNER:
            raise ForbiddenError("Only the case owner can initiate a warm handoff")

        dept = db.get(Department, data.receiving_department_id)
        if not dept:
            raise NotFoundError("Receiving department not found")

        if data.receiving_team_id:
            team = db.get(SupportTeam, data.receiving_team_id)
            if not team or team.department_id != dept.id:
                raise BadRequestError("receiving_team_id does not belong to receiving_department_id")

        # Validate student consent for the receiving department
        if not consent_service.has_department_consent(
            db, case.id, dept.id, ConsentScope.CASE_OVERVIEW
        ):
            raise ForbiddenError(
                f"Student has not granted consent to share case information with {dept.name}"
            )

        # Check summary approval status
        latest_summary = db.scalar(
            select(SummaryDocument)
            .where(SummaryDocument.case_id == case.id)
            .order_by(SummaryDocument.created_at.desc())
        )
        summary_snapshot: Optional[str] = None
        if latest_summary:
            if latest_summary.status != SummaryStatus.APPROVED:
                raise BadRequestError(
                    "Story summary must be approved by the student before sharing in a handoff"
                )
            if not consent_service.has_department_consent(
                db, case.id, dept.id, ConsentScope.SUMMARY
            ):
                raise ForbiddenError(
                    f"Student has not granted summary consent for {dept.name}"
                )
            summary_snapshot = (
                f"What happened: {latest_summary.what_happened}\n"
                f"Needs: {latest_summary.what_student_needs}\n"
                f"Struggles: {latest_summary.what_student_struggles_with}"
            )

        # Check available slots and create proposed appointment
        if data.slot_start and data.slot_end:
            slot_start = data.slot_start
            slot_end = data.slot_end
            location = data.location_or_link or "Student Hub / Video Link"
        else:
            slots = self.calendar_provider.get_available_slots(dept.id)
            if not slots:
                raise BadRequestError("No available appointment slots for receiving department")
            chosen = slots[0]
            slot_start = chosen.slot_start
            slot_end = chosen.slot_end
            location = data.location_or_link or chosen.location_or_link

        appointment = Appointment(
            case_id=case.id,
            department_id=dept.id,
            support_team_id=data.receiving_team_id,
            slot_start=slot_start,
            slot_end=slot_end,
            location_or_link=location,
            status=AppointmentStatus.PROPOSED,
        )
        db.add(appointment)
        db.flush()

        settings = get_settings()
        hours = data.deadline_hours or settings.HANDOFF_ESCALATION_HOURS
        deadline_at = datetime.now(timezone.utc) + timedelta(hours=hours)

        handoff = Handoff(
            case_id=case.id,
            initiated_by_id=actor.id,
            receiving_department_id=dept.id,
            receiving_team_id=data.receiving_team_id,
            appointment_id=appointment.id,
            reason=data.reason,
            shared_summary_snapshot=summary_snapshot,
            status=HandoffStatus.PENDING_STUDENT_CONFIRMATION,
            student_confirmed=False,
            deadline_at=deadline_at,
        )
        db.add(handoff)
        db.flush()

        case.status = CaseStatus.IN_PROGRESS
        progress_service.record_stage(
            db,
            case,
            ProgressStage.HANDOFF_INITIATED,
            f"Warm handoff initiated to {dept.name}; awaiting student slot confirmation.",
            is_student_visible=True,
        )
        db.add(
            CaseTimeline(
                case_id=case.id,
                actor_id=actor.id,
                event_type="handoff_initiated",
                summary=f"Warm handoff initiated to {dept.name}.",
                details=data.reason,
                is_internal=False,
            )
        )

        # Notify student to confirm slot & receiving department staff
        notification_service.notify(
            db=db,
            user_id=case.student_id,
            case_id=case.id,
            event_type="handoff_initiated",
            title=f"Confirm Support Appointment ({dept.name})",
            message=(
                f"A warm handoff to {dept.name} has been proposed for "
                f"{slot_start.isoformat()}. Please confirm your appointment slot."
            ),
        )
        dept_staff = db.scalars(
            select(Staff).where(Staff.department_id == dept.id)
        ).all()
        for st in dept_staff:
            notification_service.notify(
                db=db,
                user_id=st.user_id,
                case_id=case.id,
                event_type="handoff_initiated",
                title=f"Incoming Warm Handoff ({case.case_number})",
                message=f"New warm handoff from {actor.full_name}: {data.reason}",
            )

        # Check if 3+ departments are now involved -> auto-trigger Swarm if not yet created
        from app.services.swarm_service import swarm_service

        swarm_service.maybe_auto_trigger_swarm(db=db, case=case, actor=actor)

        db.commit()
        db.refresh(handoff)
        return handoff

    def list_handoffs(self, db: Session, case: Case, viewer: User) -> List[Handoff]:
        consent_service.enforce_access(
            db=db,
            user=viewer,
            case=case,
            scope=ConsentScope.APPOINTMENTS,
            resource_type="handoffs",
            resource_id=case.id,
        )
        stmt = (
            select(Handoff)
            .where(Handoff.case_id == case.id)
            .order_by(Handoff.created_at.desc())
        )
        if viewer.role == UserRole.SUPPORT_TEAM and viewer.staff_profile:
            stmt = stmt.where(
                Handoff.receiving_department_id == viewer.staff_profile.department_id
            )
        return list(db.scalars(stmt).all())

    def confirm_slot(
        self, db: Session, handoff_id: str, actor: User, confirmed: bool = True
    ) -> Handoff:
        handoff = db.get(Handoff, handoff_id)
        if not handoff:
            raise NotFoundError("Handoff not found")
        case = db.get(Case, handoff.case_id)
        if actor.role != UserRole.STUDENT or case.student_id != actor.id:
            raise ForbiddenError("Only the case's student can confirm the appointment slot")

        if handoff.status not in {
            HandoffStatus.PENDING_STUDENT_CONFIRMATION,
            HandoffStatus.ESCALATED,
        }:
            raise BadRequestError(f"Cannot confirm slot in status '{handoff.status}'")

        appt = db.get(Appointment, handoff.appointment_id) if handoff.appointment_id else None
        if confirmed:
            handoff.student_confirmed = True
            handoff.status = HandoffStatus.PENDING_ACCEPTANCE
            if appt:
                appt.status = AppointmentStatus.CONFIRMED
                appt.student_confirmed_at = datetime.now(timezone.utc)
            db.add(
                CaseTimeline(
                    case_id=case.id,
                    actor_id=actor.id,
                    event_type="appointment_confirmed",
                    summary="Student confirmed proposed handoff appointment slot.",
                    is_internal=False,
                )
            )
            notification_service.notify(
                db=db,
                user_id=case.primary_owner_id,
                case_id=case.id,
                event_type="appointment_confirmed",
                title=f"Appointment Confirmed ({case.case_number})",
                message="The student confirmed the proposed handoff slot. Waiting on receiving team acceptance.",
            )
        else:
            handoff.student_confirmed = False
            handoff.status = HandoffStatus.CANCELLED
            if appt:
                appt.status = AppointmentStatus.CANCELLED

        db.commit()
        db.refresh(handoff)
        return handoff

    def accept_handoff(self, db: Session, handoff_id: str, actor: User) -> Handoff:
        handoff = db.get(Handoff, handoff_id)
        if not handoff:
            raise NotFoundError("Handoff not found")

        if actor.role != UserRole.SUPPORT_TEAM:
            raise ForbiddenError("Only receiving support team staff can accept a handoff")
        if not actor.staff_profile or actor.staff_profile.department_id != handoff.receiving_department_id:
            raise ForbiddenError("You do not belong to the receiving department for this handoff")

        if not handoff.student_confirmed:
            raise BadRequestError(
                "Handoff cannot be accepted before the student confirms the appointment slot"
            )
        if handoff.status not in {HandoffStatus.PENDING_ACCEPTANCE, HandoffStatus.ESCALATED}:
            raise BadRequestError(f"Handoff cannot be accepted from status '{handoff.status}'")

        handoff.status = HandoffStatus.ACCEPTED
        handoff.accepted_by_id = actor.id
        handoff.accepted_at = datetime.now(timezone.utc)

        case = db.get(Case, handoff.case_id)
        dept = db.get(Department, handoff.receiving_department_id)
        dept_name = dept.name if dept else "Support Team"

        progress_service.record_stage(
            db,
            case,
            ProgressStage.HANDOFF_ACCEPTED,
            f"Handoff accepted by {dept_name} ({actor.full_name}).",
            is_student_visible=True,
        )
        progress_service.record_stage(
            db,
            case,
            ProgressStage.SUPPORT_UNDERWAY,
            f"Support is now underway with {dept_name}.",
            is_student_visible=True,
        )
        db.add(
            CaseTimeline(
                case_id=case.id,
                actor_id=actor.id,
                event_type="handoff_accepted",
                summary=f"Warm handoff accepted by {dept_name}.",
                is_internal=False,
            )
        )
        notification_service.notify(
            db=db,
            user_id=case.primary_owner_id,
            case_id=case.id,
            event_type="handoff_accepted",
            title=f"Handoff Accepted ({case.case_number})",
            message=f"{dept_name} accepted the warm handoff.",
        )
        notification_service.notify(
            db=db,
            user_id=case.student_id,
            case_id=case.id,
            event_type="handoff_accepted",
            title=f"Support Team Accepted ({dept_name})",
            message=f"{dept_name} has accepted your referral and your support is underway.",
        )

        db.commit()
        db.refresh(handoff)
        return handoff

    def reject_handoff(
        self, db: Session, handoff_id: str, actor: User, reason: str
    ) -> Handoff:
        handoff = db.get(Handoff, handoff_id)
        if not handoff:
            raise NotFoundError("Handoff not found")
        if actor.role != UserRole.SUPPORT_TEAM:
            raise ForbiddenError("Only receiving support team staff can reject a handoff")
        if not actor.staff_profile or actor.staff_profile.department_id != handoff.receiving_department_id:
            raise ForbiddenError("You do not belong to the receiving department for this handoff")

        handoff.status = HandoffStatus.REJECTED
        handoff.rejected_reason = reason
        case = db.get(Case, handoff.case_id)

        db.add(
            CaseTimeline(
                case_id=case.id,
                actor_id=actor.id,
                event_type="handoff_rejected",
                summary="Warm handoff was declined by receiving team.",
                details=reason,
                is_internal=True,
            )
        )
        notification_service.notify(
            db=db,
            user_id=case.primary_owner_id,
            case_id=case.id,
            event_type="handoff_rejected",
            title=f"Handoff Declined ({case.case_number})",
            message=f"Receiving team declined handoff: {reason}",
        )
        db.commit()
        db.refresh(handoff)
        return handoff

    def escalate_overdue_handoffs(self, db: Session, now: Optional[datetime] = None) -> int:
        """
        Escalates any handoff not accepted within the configured deadline (default 48h)
        to the primary case owner. Returns count of escalated handoffs.
        """
        check_time = now or datetime.now(timezone.utc)
        pending = db.scalars(
            select(Handoff).where(
                Handoff.status.in_(
                    [
                        HandoffStatus.PENDING_STUDENT_CONFIRMATION,
                        HandoffStatus.PENDING_ACCEPTANCE,
                    ]
                ),
                Handoff.escalated_at.is_(None),
            )
        ).all()

        escalated_count = 0
        for h in pending:
            deadline = h.deadline_at
            if deadline.tzinfo is None:
                deadline = deadline.replace(tzinfo=timezone.utc)
            if deadline <= check_time:
                h.status = HandoffStatus.ESCALATED
                h.escalated_at = check_time
                case = db.get(Case, h.case_id)
                dept = db.get(Department, h.receiving_department_id)
                dept_name = dept.name if dept else h.receiving_department_id

                db.add(
                    CaseTimeline(
                        case_id=case.id,
                        actor_id=None,
                        event_type="handoff_escalated",
                        summary=f"Handoff to {dept_name} escalated to primary case owner (48h SLA exceeded).",
                        is_internal=True,
                    )
                )
                notification_service.notify(
                    db=db,
                    user_id=case.primary_owner_id,
                    case_id=case.id,
                    event_type="handoff_escalation",
                    title=f"48h Escalation: {case.case_number}",
                    message=(
                        f"Handoff to {dept_name} was not accepted before the deadline "
                        "and has been escalated to you."
                    ),
                )
                escalated_count += 1

        if escalated_count > 0:
            db.commit()
        return escalated_count

    def create_appointment(
        self, db: Session, actor: User, data: AppointmentCreateRequest
    ) -> Appointment:
        case = db.get(Case, data.case_id)
        if not case:
            raise NotFoundError("Case not found")
        if actor.role not in {UserRole.CASE_OWNER, UserRole.SUPPORT_TEAM}:
            raise ForbiddenError("Only staff can book appointments")
        appt = Appointment(
            case_id=case.id,
            department_id=data.department_id,
            support_team_id=data.support_team_id,
            slot_start=data.slot_start,
            slot_end=data.slot_end,
            location_or_link=data.location_or_link,
            status=AppointmentStatus.PROPOSED,
        )
        db.add(appt)
        db.commit()
        db.refresh(appt)
        return appt


handoff_service = HandoffService()
