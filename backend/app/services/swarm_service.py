from datetime import datetime, timedelta, timezone
from typing import List, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import BadRequestError, ConflictError, ForbiddenError, NotFoundError
from app.database.models.case import Case, CaseTimeline
from app.database.models.consent import ConsentScope
from app.database.models.handoff import Handoff, HandoffStatus
from app.database.models.swarm import (
    Swarm,
    SwarmActivity,
    SwarmMember,
    SwarmStatus,
    SwarmTask,
    SwarmTaskStatus,
)
from app.database.models.user import Department, Staff, User, UserRole
from app.database.models.workflow import ProgressStage
from app.schemas.swarm import (
    SwarmCloseRequest,
    SwarmCreateRequest,
    SwarmMemberAddRequest,
    SwarmTaskCreateRequest,
    SwarmTaskUpdateRequest,
)
from app.services.consent_service import consent_service
from app.services.notification_service import notification_service
from app.services.progress_service import progress_service


class SwarmService:
    def _involved_department_ids(self, db: Session, case_id: str) -> List[str]:
        handoffs = db.scalars(
            select(Handoff).where(
                Handoff.case_id == case_id,
                Handoff.status.notin_([HandoffStatus.CANCELLED, HandoffStatus.REJECTED]),
            )
        ).all()
        return sorted({h.receiving_department_id for h in handoffs})

    def maybe_auto_trigger_swarm(
        self, db: Session, case: Case, actor: User
    ) -> Optional[Swarm]:
        settings = get_settings()
        dept_ids = self._involved_department_ids(db, case.id)
        if len(dept_ids) < settings.SWARM_TEAM_THRESHOLD:
            return None

        existing = db.scalar(select(Swarm).where(Swarm.case_id == case.id))
        if existing:
            # Ensure all newly involved departments have representation if staff exist
            existing_depts = {m.department_id for m in existing.members}
            for dept_id in dept_ids:
                if dept_id not in existing_depts:
                    staff = db.scalar(select(Staff).where(Staff.department_id == dept_id))
                    if staff:
                        db.add(
                            SwarmMember(
                                swarm_id=existing.id,
                                user_id=staff.user_id,
                                department_id=dept_id,
                                role="department_rep",
                            )
                        )
            return existing

        swarm = Swarm(
            case_id=case.id,
            created_by_id=actor.id,
            title=f"Multi-Team Swarm for {case.case_number}",
            status=SwarmStatus.ACTIVE,
        )
        db.add(swarm)
        db.flush()

        for dept_id in dept_ids:
            staff = db.scalar(select(Staff).where(Staff.department_id == dept_id))
            if staff:
                db.add(
                    SwarmMember(
                        swarm_id=swarm.id,
                        user_id=staff.user_id,
                        department_id=dept_id,
                        role="department_rep",
                    )
                )
                notification_service.notify(
                    db=db,
                    user_id=staff.user_id,
                    case_id=case.id,
                    event_type="swarm_created",
                    title=f"Case Swarm Initiated ({case.case_number})",
                    message="Three or more teams are involved; a shared Case Swarm has been created.",
                )

        db.add(
            SwarmActivity(
                swarm_id=swarm.id,
                actor_id=actor.id,
                action="swarm_auto_created",
                details=f"Automatically triggered with {len(dept_ids)} participating departments.",
            )
        )
        progress_service.record_stage(
            db,
            case,
            ProgressStage.SWARM_ACTIVE,
            "Multi-department Case Swarm activated for coordinated support.",
            is_student_visible=True,
        )
        db.add(
            CaseTimeline(
                case_id=case.id,
                actor_id=actor.id,
                event_type="swarm_created",
                summary="Case Swarm activated (3+ support teams involved).",
                is_internal=False,
            )
        )
        notification_service.notify(
            db=db,
            user_id=case.primary_owner_id,
            case_id=case.id,
            event_type="swarm_created",
            title=f"Swarm Activated ({case.case_number})",
            message=f"A coordinated swarm has been created across {len(dept_ids)} departments.",
        )
        return swarm

    def create_swarm(
        self, db: Session, case: Case, actor: User, data: SwarmCreateRequest
    ) -> Swarm:
        if actor.role != UserRole.CASE_OWNER:
            raise ForbiddenError("Only the case owner can manually create a swarm")

        existing = db.scalar(select(Swarm).where(Swarm.case_id == case.id))
        if existing:
            raise ConflictError("A swarm already exists for this case")

        swarm = Swarm(
            case_id=case.id,
            created_by_id=actor.id,
            title=data.title or f"Case Swarm for {case.case_number}",
            status=SwarmStatus.ACTIVE,
        )
        db.add(swarm)
        db.flush()

        for uid in data.member_user_ids:
            user = db.get(User, uid)
            if user and user.staff_profile and user.staff_profile.department_id:
                db.add(
                    SwarmMember(
                        swarm_id=swarm.id,
                        user_id=user.id,
                        department_id=user.staff_profile.department_id,
                        role="member",
                    )
                )

        db.add(
            SwarmActivity(
                swarm_id=swarm.id,
                actor_id=actor.id,
                action="swarm_created",
                details="Swarm created by case owner.",
            )
        )
        progress_service.record_stage(
            db,
            case,
            ProgressStage.SWARM_ACTIVE,
            "Case Swarm activated.",
            is_student_visible=True,
        )
        db.add(
            CaseTimeline(
                case_id=case.id,
                actor_id=actor.id,
                event_type="swarm_created",
                summary="Case Swarm created.",
                is_internal=False,
            )
        )
        db.commit()
        db.refresh(swarm)
        return swarm

    def get_swarm_for_case(self, db: Session, case: Case, viewer: User) -> Swarm:
        consent_service.enforce_access(
            db=db,
            user=viewer,
            case=case,
            scope=ConsentScope.SWARM,
            resource_type="swarm",
            resource_id=case.id,
        )
        swarm = db.scalar(select(Swarm).where(Swarm.case_id == case.id))
        if not swarm:
            raise NotFoundError("No swarm found for this case")
        return swarm

    def add_member(
        self, db: Session, swarm_id: str, actor: User, data: SwarmMemberAddRequest
    ) -> SwarmMember:
        swarm = db.get(Swarm, swarm_id)
        if not swarm:
            raise NotFoundError("Swarm not found")
        if actor.role != UserRole.CASE_OWNER:
            raise ForbiddenError("Only case owner can add swarm members")

        user = db.get(User, data.user_id)
        dept = db.get(Department, data.department_id)
        if not user or not dept:
            raise BadRequestError("Invalid user_id or department_id")

        existing = db.scalar(
            select(SwarmMember).where(
                SwarmMember.swarm_id == swarm.id,
                SwarmMember.user_id == user.id,
            )
        )
        if existing:
            raise ConflictError("User is already a member of this swarm")

        member = SwarmMember(
            swarm_id=swarm.id,
            user_id=user.id,
            department_id=dept.id,
            role=data.role,
        )
        db.add(member)
        db.add(
            SwarmActivity(
                swarm_id=swarm.id,
                actor_id=actor.id,
                action="member_added",
                details=f"Added {user.full_name} ({dept.name}) to swarm.",
            )
        )
        db.commit()
        db.refresh(member)
        return member

    def create_task(
        self, db: Session, swarm_id: str, actor: User, data: SwarmTaskCreateRequest
    ) -> SwarmTask:
        swarm = db.get(Swarm, swarm_id)
        if not swarm:
            raise NotFoundError("Swarm not found")
        if swarm.status == SwarmStatus.CLOSED:
            raise BadRequestError("Cannot add tasks to a closed swarm")
        if actor.role not in {UserRole.CASE_OWNER, UserRole.SUPPORT_TEAM}:
            raise ForbiddenError("Only staff can create swarm tasks")

        assignee = db.get(User, data.assigned_to_id)
        if not assignee:
            raise BadRequestError("assigned_to_id user not found")

        task = SwarmTask(
            swarm_id=swarm.id,
            title=data.title,
            description=data.description,
            assigned_to_id=assignee.id,
            department_id=data.department_id
            or (assignee.staff_profile.department_id if assignee.staff_profile else None),
            status=SwarmTaskStatus.PENDING,
            deadline_at=data.deadline_at,
        )
        db.add(task)
        db.add(
            SwarmActivity(
                swarm_id=swarm.id,
                actor_id=actor.id,
                action="task_created",
                details=f"Task '{data.title}' assigned to {assignee.full_name}.",
            )
        )
        notification_service.notify(
            db=db,
            user_id=assignee.id,
            case_id=swarm.case_id,
            event_type="swarm_task_assigned",
            title=f"New Swarm Task: {data.title}",
            message=f"You have been assigned '{data.title}' due {data.deadline_at.isoformat()}.",
        )
        db.commit()
        db.refresh(task)
        return task

    def update_task(
        self,
        db: Session,
        swarm_id: str,
        task_id: str,
        actor: User,
        data: SwarmTaskUpdateRequest,
    ) -> SwarmTask:
        task = db.get(SwarmTask, task_id)
        if not task or task.swarm_id != swarm_id:
            raise NotFoundError("Swarm task not found")
        if actor.role not in {UserRole.CASE_OWNER, UserRole.SUPPORT_TEAM}:
            raise ForbiddenError("Only staff can update swarm tasks")

        if data.title is not None:
            task.title = data.title
        if data.description is not None:
            task.description = data.description
        if data.deadline_at is not None:
            task.deadline_at = data.deadline_at
        if data.status is not None:
            if data.status not in SwarmTaskStatus.ALL:
                raise BadRequestError(f"Invalid task status. Allowed: {sorted(SwarmTaskStatus.ALL)}")
            task.status = data.status
            if data.status == SwarmTaskStatus.COMPLETED:
                task.completed_at = datetime.now(timezone.utc)

        db.add(
            SwarmActivity(
                swarm_id=swarm_id,
                actor_id=actor.id,
                action="task_updated",
                details=f"Task '{task.title}' updated to status '{task.status}'.",
            )
        )
        db.commit()
        db.refresh(task)
        return task

    def close_swarm(
        self, db: Session, swarm_id: str, actor: User, data: SwarmCloseRequest
    ) -> Swarm:
        swarm = db.get(Swarm, swarm_id)
        if not swarm:
            raise NotFoundError("Swarm not found")
        if actor.role != UserRole.CASE_OWNER:
            raise ForbiddenError("Only the case owner can close a swarm")
        if swarm.status == SwarmStatus.CLOSED:
            raise BadRequestError("Swarm is already closed")

        swarm.status = SwarmStatus.CLOSED
        swarm.closure_notes = data.closure_notes
        swarm.closed_at = datetime.now(timezone.utc)

        db.add(
            SwarmActivity(
                swarm_id=swarm.id,
                actor_id=actor.id,
                action="swarm_closed",
                details=data.closure_notes or "Swarm closed.",
            )
        )
        db.add(
            CaseTimeline(
                case_id=swarm.case_id,
                actor_id=actor.id,
                event_type="swarm_closed",
                summary="Case Swarm closed.",
                details=data.closure_notes,
                is_internal=False,
            )
        )
        db.commit()
        db.refresh(swarm)
        return swarm

    def notify_approaching_deadlines(self, db: Session, now: Optional[datetime] = None) -> int:
        check_time = now or datetime.now(timezone.utc)
        settings = get_settings()
        window = check_time + timedelta(hours=settings.TASK_REMINDER_HOURS)
        tasks = db.scalars(
            select(SwarmTask).where(
                SwarmTask.status.in_([SwarmTaskStatus.PENDING, SwarmTaskStatus.IN_PROGRESS])
            )
        ).all()
        count = 0
        for task in tasks:
            dl = task.deadline_at
            if dl.tzinfo is None:
                dl = dl.replace(tzinfo=timezone.utc)
            if check_time <= dl <= window:
                swarm = db.get(Swarm, task.swarm_id)
                notification_service.notify(
                    db=db,
                    user_id=task.assigned_to_id,
                    case_id=swarm.case_id if swarm else None,
                    event_type="task_deadline_approaching",
                    title=f"Task Deadline Approaching: {task.title}",
                    message=f"Task '{task.title}' is due at {dl.isoformat()}.",
                )
                count += 1
        if count > 0:
            db.commit()
        return count

    @staticmethod
    def compute_completion(swarm: Swarm) -> float:
        if not swarm.tasks:
            return 0.0
        completed = sum(1 for t in swarm.tasks if t.status == SwarmTaskStatus.COMPLETED)
        return round((completed / len(swarm.tasks)) * 100.0, 2)


swarm_service = SwarmService()
