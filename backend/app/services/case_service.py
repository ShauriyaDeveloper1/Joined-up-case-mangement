import uuid
from datetime import datetime, timezone
from typing import List, Optional

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.exceptions import BadRequestError, ConflictError, ForbiddenError, NotFoundError
from app.database.models.case import (
    Case,
    CaseAssignment,
    CaseOwner,
    CasePriority,
    CaseStatus,
    CaseTimeline,
)
from app.database.models.consent import ConsentPermission, ConsentRecord, ConsentScope, ConsentStatus
from app.database.models.handoff import Handoff, HandoffStatus
from app.database.models.swarm import Swarm, SwarmTaskStatus
from app.database.models.user import User, UserRole
from app.database.models.workflow import ProgressStage
from app.schemas.case import (
    CaseAssignRequest,
    CaseCloseRequest,
    CaseCreateRequest,
    CaseUpdateRequest,
    CheckInRequest,
    TimelineNoteCreateRequest,
)
from app.services.consent_service import consent_service
from app.services.crisis_service import crisis_service
from app.services.notification_service import notification_service
from app.services.progress_service import progress_service


class CaseService:
    def _generate_case_number(self, db: Session) -> str:
        year = datetime.now(timezone.utc).year
        for _ in range(10):
            candidate = f"OS-{year}-{uuid.uuid4().hex[:6].upper()}"
            exists = db.scalar(select(Case.id).where(Case.case_number == candidate))
            if not exists:
                return candidate
        raise RuntimeError("Failed to generate unique case number")

    def _resolve_initial_owner(self, db: Session, requested_owner_id: Optional[str], creator: User) -> User:
        if requested_owner_id:
            owner = db.get(User, requested_owner_id)
            if not owner or owner.role != UserRole.CASE_OWNER:
                raise BadRequestError("primary_owner_id must reference an active case_owner user")
            return owner
        if creator.role == UserRole.CASE_OWNER:
            return creator
        owner = db.scalar(
            select(User).where(User.role == UserRole.CASE_OWNER, User.is_active.is_(True))
        )
        if not owner:
            raise BadRequestError("No case_owner user exists to own this case; specify primary_owner_id")
        return owner

    def create_case(self, db: Session, creator: User, data: CaseCreateRequest) -> Case:
        if data.priority not in CasePriority.ALL:
            raise BadRequestError(f"Invalid priority. Allowed: {sorted(CasePriority.ALL)}")

        if creator.role == UserRole.STUDENT:
            student_id = creator.id
        elif creator.role in {UserRole.REFERRER, UserRole.CASE_OWNER}:
            if not data.student_id:
                raise BadRequestError("student_id is required when staff/referrer opens a case")
            if creator.role == UserRole.REFERRER and not data.student_consent_confirmed:
                raise BadRequestError("Referrer must confirm student consent before opening a case")
            student_user = db.get(User, data.student_id)
            if not student_user or student_user.role != UserRole.STUDENT:
                raise BadRequestError("student_id must reference a valid student user")
            student_id = student_user.id
        else:
            raise ForbiddenError("Your role cannot create cases")

        # Prevent duplicate open cases for the same student with the same title & category
        duplicate = db.scalar(
            select(Case).where(
                Case.student_id == student_id,
                func.lower(Case.title) == data.title.strip().lower(),
                Case.category == data.category,
                Case.status != CaseStatus.CLOSED,
            )
        )
        if duplicate:
            raise ConflictError(
                f"An open case ({duplicate.case_number}) with this title and category already exists for the student"
            )

        owner = self._resolve_initial_owner(db, data.primary_owner_id, creator)
        case_number = self._generate_case_number(db)

        case = Case(
            case_number=case_number,
            student_id=student_id,
            primary_owner_id=owner.id,
            created_by_id=creator.id,
            title=data.title.strip(),
            description=data.description,
            category=data.category,
            priority=data.priority,
            status=CaseStatus.OPEN,
            current_stage=ProgressStage.CASE_OPENED,
        )
        db.add(case)
        db.flush()

        db.add(
            CaseOwner(
                case_id=case.id,
                owner_id=owner.id,
                assigned_by_id=creator.id,
                reason="Initial primary case owner assignment",
                is_current=True,
            )
        )
        db.add(
            CaseTimeline(
                case_id=case.id,
                actor_id=creator.id,
                event_type="case_created",
                summary=f"Case {case.case_number} opened.",
                details=f"Primary owner assigned: {owner.full_name}",
                is_internal=False,
            )
        )
        if data.initial_note:
            db.add(
                CaseTimeline(
                    case_id=case.id,
                    actor_id=creator.id,
                    event_type="initial_note",
                    summary="Initial referral note added.",
                    details=data.initial_note,
                    is_internal=(creator.role != UserRole.STUDENT),
                )
            )

        progress_service.record_stage(
            db,
            case,
            ProgressStage.CASE_OPENED,
            f"Case {case.case_number} opened and assigned to {owner.full_name}.",
            is_student_visible=True,
        )

        # Crisis safeguard scan on title + description + initial_note
        combined_text = " ".join(
            part for part in [data.title, data.description or "", data.initial_note or ""] if part
        )
        crisis_service.scan_and_flag(
            db=db,
            case=case,
            text=combined_text,
            source_type="case_creation",
            source_id=case.id,
        )

        notification_service.notify(
            db=db,
            user_id=owner.id,
            case_id=case.id,
            event_type="case_created",
            title=f"New Case Assigned: {case.case_number}",
            message=f"You are the primary case owner for '{case.title}'.",
        )
        if student_id != creator.id:
            notification_service.notify(
                db=db,
                user_id=student_id,
                case_id=case.id,
                event_type="case_created",
                title=f"Your Case {case.case_number} is Open",
                message=f"Your case '{case.title}' has been opened with {owner.full_name} as your case owner.",
            )

        db.commit()
        db.refresh(case)
        return case

    def get_case_or_404(self, db: Session, case_id: str) -> Case:
        case = db.get(Case, case_id)
        if not case:
            raise NotFoundError("Case not found")
        return case

    def list_cases(self, db: Session, viewer: User) -> List[Case]:
        if viewer.role in {UserRole.CASE_OWNER, UserRole.SYSTEM}:
            return list(db.scalars(select(Case).order_by(Case.created_at.desc())).all())
        if viewer.role == UserRole.STUDENT:
            return list(
                db.scalars(
                    select(Case).where(Case.student_id == viewer.id).order_by(Case.created_at.desc())
                ).all()
            )
        if viewer.role == UserRole.REFERRER:
            return list(
                db.scalars(
                    select(Case).where(Case.created_by_id == viewer.id).order_by(Case.created_at.desc())
                ).all()
            )
        if viewer.role == UserRole.SUPPORT_TEAM:
            dept_id = viewer.staff_profile.department_id if viewer.staff_profile else None
            if not dept_id:
                return []
            stmt = (
                select(Case)
                .join(ConsentRecord, ConsentRecord.case_id == Case.id)
                .join(ConsentPermission, ConsentPermission.consent_id == ConsentRecord.id)
                .where(
                    ConsentRecord.status == ConsentStatus.ACTIVE,
                    ConsentPermission.department_id == dept_id,
                    ConsentPermission.scope == ConsentScope.CASE_OVERVIEW,
                    ConsentPermission.is_granted.is_(True),
                )
                .distinct()
                .order_by(Case.created_at.desc())
            )
            return list(db.scalars(stmt).all())
        return []

    def get_case_with_access_check(self, db: Session, case_id: str, viewer: User) -> Case:
        case = self.get_case_or_404(db, case_id)
        consent_service.enforce_access(
            db=db,
            user=viewer,
            case=case,
            scope=ConsentScope.CASE_OVERVIEW,
            resource_type="case",
            resource_id=case.id,
        )
        return case

    def update_case(
        self, db: Session, case_id: str, actor: User, data: CaseUpdateRequest
    ) -> Case:
        case = self.get_case_or_404(db, case_id)
        if actor.role != UserRole.CASE_OWNER:
            raise ForbiddenError("Only a case owner can update case metadata")

        if data.title is not None:
            case.title = data.title
        if data.description is not None:
            case.description = data.description
            crisis_service.scan_and_flag(
                db=db,
                case=case,
                text=data.description,
                source_type="case_update",
                source_id=case.id,
            )
        if data.category is not None:
            case.category = data.category
        if data.priority is not None:
            if data.priority not in CasePriority.ALL:
                raise BadRequestError("Invalid priority")
            case.priority = data.priority
        if data.status is not None:
            if data.status not in CaseStatus.ALL:
                raise BadRequestError("Invalid status")
            case.status = data.status
        if data.follow_up_date is not None:
            case.follow_up_date = data.follow_up_date

        db.add(
            CaseTimeline(
                case_id=case.id,
                actor_id=actor.id,
                event_type="case_updated",
                summary="Case details updated.",
                is_internal=False,
            )
        )
        db.commit()
        db.refresh(case)
        return case

    def assign_case(
        self, db: Session, case_id: str, actor: User, data: CaseAssignRequest
    ) -> Case:
        case = self.get_case_or_404(db, case_id)
        if actor.role != UserRole.CASE_OWNER:
            raise ForbiddenError("Only a case owner can reassign or assign staff")

        if data.new_owner_id:
            new_owner = db.get(User, data.new_owner_id)
            if not new_owner or new_owner.role != UserRole.CASE_OWNER:
                raise BadRequestError("new_owner_id must be a case_owner user")

            current_records = db.scalars(
                select(CaseOwner).where(CaseOwner.case_id == case.id, CaseOwner.is_current.is_(True))
            ).all()
            for rec in current_records:
                rec.is_current = False
                rec.unassigned_at = datetime.now(timezone.utc)

            case.primary_owner_id = new_owner.id
            db.add(
                CaseOwner(
                    case_id=case.id,
                    owner_id=new_owner.id,
                    assigned_by_id=actor.id,
                    reason=data.reason or "Primary case owner reassigned",
                    is_current=True,
                )
            )
            db.add(
                CaseTimeline(
                    case_id=case.id,
                    actor_id=actor.id,
                    event_type="owner_changed",
                    summary=f"Primary case owner changed to {new_owner.full_name}.",
                    details=data.reason,
                    is_internal=False,
                )
            )

        if data.support_user_id:
            staff_user = db.get(User, data.support_user_id)
            if not staff_user:
                raise BadRequestError("Invalid support_user_id")
            db.add(
                CaseAssignment(
                    case_id=case.id,
                    user_id=staff_user.id,
                    department_id=data.department_id,
                    assigned_by_id=actor.id,
                    notes=data.reason,
                )
            )
            db.add(
                CaseTimeline(
                    case_id=case.id,
                    actor_id=actor.id,
                    event_type="staff_assigned",
                    summary=f"Staff member {staff_user.full_name} assigned to case.",
                    details=data.reason,
                    is_internal=True,
                )
            )

        db.commit()
        db.refresh(case)
        return case

    def close_case(
        self, db: Session, case_id: str, actor: User, data: CaseCloseRequest
    ) -> Case:
        case = self.get_case_or_404(db, case_id)
        if actor.role != UserRole.CASE_OWNER:
            raise ForbiddenError("Only a case owner can close a case")
        if case.status == CaseStatus.CLOSED:
            raise BadRequestError("Case is already closed")

        case.status = CaseStatus.CLOSED
        case.closure_reason = data.closure_reason
        case.follow_up_date = data.follow_up_date
        case.closed_at = datetime.now(timezone.utc)

        # Auto-generated closure summary, built from what actually happened on the case
        accepted_teams = {
            h.receiving_department_id
            for h in db.scalars(select(Handoff).where(Handoff.case_id == case.id)).all()
            if h.status == HandoffStatus.ACCEPTED
        }
        swarm = db.scalar(select(Swarm).where(Swarm.case_id == case.id))
        tasks_total = len(swarm.tasks) if swarm else 0
        tasks_done = (
            sum(1 for t in swarm.tasks if t.status == SwarmTaskStatus.COMPLETED) if swarm else 0
        )
        closure_summary = " ".join(
            [
                f"Closure summary: {data.closure_reason}.",
                (
                    "Your case owner coordinated your support"
                    if not accepted_teams
                    else f"{len(accepted_teams)} support team"
                    + ("" if len(accepted_teams) == 1 else "s")
                    + " worked with you"
                )
                + (f" on {tasks_total} shared tasks, {tasks_done} completed" if swarm else "")
                + ".",
                "A follow-up check-in is scheduled."
                if data.follow_up_date
                else "The student will be offered a follow-up check-in.",
            ]
        )

        progress_service.record_stage(
            db,
            case,
            ProgressStage.CASE_CLOSED,
            f"Case closed: {data.closure_reason}",
            is_student_visible=True,
        )
        db.add(
            CaseTimeline(
                case_id=case.id,
                actor_id=actor.id,
                event_type="case_closed",
                summary=f"Case {case.case_number} closed.",
                details=data.closure_reason,
                is_internal=False,
            )
        )
        db.add(
            CaseTimeline(
                case_id=case.id,
                actor_id=None,
                event_type="closure_summary",
                summary=closure_summary,
                is_internal=False,
            )
        )
        notification_service.notify(
            db=db,
            user_id=case.student_id,
            case_id=case.id,
            event_type="case_closed",
            title=f"Case {case.case_number} Closed",
            message=closure_summary,
        )
        db.commit()
        db.refresh(case)
        return case

    def get_timeline(self, db: Session, case_id: str, viewer: User) -> List[CaseTimeline]:
        case = self.get_case_or_404(db, case_id)
        consent_service.enforce_access(
            db=db,
            user=viewer,
            case=case,
            scope=ConsentScope.TIMELINE,
            resource_type="case_timeline",
            resource_id=case.id,
        )
        stmt = select(CaseTimeline).where(CaseTimeline.case_id == case.id)
        if viewer.role == UserRole.STUDENT:
            stmt = stmt.where(CaseTimeline.is_internal.is_(False))
        stmt = stmt.order_by(CaseTimeline.created_at.asc())
        return list(db.scalars(stmt).all())

    def add_timeline_note(
        self, db: Session, case_id: str, actor: User, data: TimelineNoteCreateRequest
    ) -> CaseTimeline:
        case = self.get_case_or_404(db, case_id)
        if actor.role == UserRole.STUDENT and data.is_internal:
            raise ForbiddenError("Students cannot create internal staff notes")
        if actor.role not in {UserRole.CASE_OWNER, UserRole.SUPPORT_TEAM, UserRole.REFERRER, UserRole.STUDENT}:
            raise ForbiddenError("Not authorized to add timeline notes")

        event = CaseTimeline(
            case_id=case.id,
            actor_id=actor.id,
            event_type="note",
            summary=data.summary,
            details=data.details,
            is_internal=data.is_internal,
        )
        db.add(event)
        if data.details:
            crisis_service.scan_and_flag(
                db=db,
                case=case,
                text=f"{data.summary} {data.details}",
                source_type="timeline_note",
                source_id=event.id,
            )
        db.commit()
        db.refresh(event)
        return event

    def submit_check_in(
        self, db: Session, case_id: str, actor: User, data: CheckInRequest
    ) -> Case:
        case = self.get_case_or_404(db, case_id)
        if actor.role == UserRole.STUDENT and case.student_id != actor.id:
            raise ForbiddenError("Students can only submit check-ins on their own case")
        if actor.role not in {UserRole.STUDENT, UserRole.CASE_OWNER}:
            raise ForbiddenError("Not authorized to submit a check-in")

        reopened = False
        if case.status == CaseStatus.CLOSED and (data.needs_more_support or not data.feeling_better):
            case.status = CaseStatus.OPEN
            case.closed_at = None
            reopened = True
            progress_service.record_stage(
                db,
                case,
                ProgressStage.CASE_OPENED,
                "Case reopened after student follow-up check-in requested more support.",
                is_student_visible=True,
            )

        summary = (
            "Case reopened via student check-in."
            if reopened
            else "Follow-up check-in submitted."
        )
        db.add(
            CaseTimeline(
                case_id=case.id,
                actor_id=actor.id,
                event_type="check_in_reopened" if reopened else "check_in",
                summary=summary,
                details=data.notes,
                is_internal=False,
            )
        )
        if data.notes:
            crisis_service.scan_and_flag(
                db=db,
                case=case,
                text=data.notes,
                source_type="check_in",
                source_id=case.id,
            )

        notification_service.notify(
            db=db,
            user_id=case.primary_owner_id,
            case_id=case.id,
            event_type="check_in_reopened" if reopened else "check_in",
            title=(
                f"Case Reopened via Check-In ({case.case_number})"
                if reopened
                else f"Student Check-In ({case.case_number})"
            ),
            message=data.notes
            or ("Student requested further support; case reopened." if reopened else "Student completed check-in."),
        )
        db.commit()
        db.refresh(case)
        return case


case_service = CaseService()
