from datetime import datetime, timezone
from typing import List, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import BadRequestError, ForbiddenError, NotFoundError
from app.database.models.case import Case, CaseTimeline
from app.database.models.consent import (
    AccessAuditLog,
    ConsentHistory,
    ConsentPermission,
    ConsentRecord,
    ConsentScope,
    ConsentStatus,
)
from app.database.models.user import Department, User, UserRole
from app.database.models.workflow import ProgressStage
from app.schemas.consent import ConsentCreateRequest, ConsentUpdateRequest
from app.services.notification_service import notification_service
from app.services.progress_service import progress_service


class ConsentService:
    def create_consent(
        self, db: Session, case: Case, student: User, data: ConsentCreateRequest
    ) -> ConsentRecord:
        if case.student_id != student.id and student.role != UserRole.CASE_OWNER:
            raise ForbiddenError("Only the case's student can grant consent")

        # Withdraw any previous active consent record for this case so there is one active record
        prev_records = db.scalars(
            select(ConsentRecord).where(
                ConsentRecord.case_id == case.id,
                ConsentRecord.status == ConsentStatus.ACTIVE,
            )
        ).all()
        for prev in prev_records:
            prev.status = ConsentStatus.WITHDRAWN
            prev.withdrawn_at = datetime.now(timezone.utc)
            for perm in prev.permissions:
                perm.is_granted = False

        record = ConsentRecord(
            case_id=case.id,
            student_id=case.student_id,
            status=ConsentStatus.ACTIVE,
            notes=data.notes,
        )
        db.add(record)
        db.flush()

        for dept_perm in data.permissions:
            dept = db.get(Department, dept_perm.department_id)
            if not dept:
                raise BadRequestError(f"Unknown department_id: {dept_perm.department_id}")
            for scope in dept_perm.scopes:
                if scope not in ConsentScope.ALL:
                    raise BadRequestError(
                        f"Invalid consent scope '{scope}'. Allowed: {sorted(ConsentScope.ALL)}"
                    )
                db.add(
                    ConsentPermission(
                        consent_id=record.id,
                        department_id=dept.id,
                        scope=scope,
                        is_granted=True,
                    )
                )
                db.add(
                    ConsentHistory(
                        consent_id=record.id,
                        case_id=case.id,
                        actor_id=student.id,
                        department_id=dept.id,
                        scope=scope,
                        action="granted",
                        reason=data.notes,
                    )
                )

        progress_service.record_stage(
            db,
            case,
            ProgressStage.CONSENT_CONFIRMED,
            "Student confirmed department sharing consent.",
            is_student_visible=True,
        )
        db.add(
            CaseTimeline(
                case_id=case.id,
                actor_id=student.id,
                event_type="consent_granted",
                summary="Student granted consent for selected departments.",
                is_internal=False,
            )
        )
        notification_service.notify(
            db=db,
            user_id=case.primary_owner_id,
            case_id=case.id,
            event_type="consent_updated",
            title=f"Consent confirmed for {case.case_number}",
            message="The student has confirmed sharing permissions.",
        )

        db.commit()
        db.refresh(record)
        return record

    def get_active_consent(self, db: Session, case_id: str) -> Optional[ConsentRecord]:
        return db.scalar(
            select(ConsentRecord)
            .where(
                ConsentRecord.case_id == case_id,
                ConsentRecord.status == ConsentStatus.ACTIVE,
            )
            .order_by(ConsentRecord.granted_at.desc())
        )

    def list_consents(self, db: Session, case_id: str) -> List[ConsentRecord]:
        return list(
            db.scalars(
                select(ConsentRecord)
                .where(ConsentRecord.case_id == case_id)
                .order_by(ConsentRecord.granted_at.desc())
            ).all()
        )

    def update_consent(
        self,
        db: Session,
        case: Case,
        consent_id: str,
        actor: User,
        data: ConsentUpdateRequest,
    ) -> ConsentRecord:
        if case.student_id != actor.id:
            raise ForbiddenError("Only the student can modify or withdraw consent")

        record = db.get(ConsentRecord, consent_id)
        if not record or record.case_id != case.id:
            raise NotFoundError("Consent record not found")

        if data.status == ConsentStatus.WITHDRAWN:
            record.status = ConsentStatus.WITHDRAWN
            record.withdrawn_at = datetime.now(timezone.utc)
            for perm in record.permissions:
                perm.is_granted = False
            db.add(
                ConsentHistory(
                    consent_id=record.id,
                    case_id=case.id,
                    actor_id=actor.id,
                    action="withdrawn",
                    reason=data.reason or "Withdrawn by student",
                )
            )
            db.add(
                CaseTimeline(
                    case_id=case.id,
                    actor_id=actor.id,
                    event_type="consent_withdrawn",
                    summary="Student withdrew sharing consent.",
                    is_internal=False,
                )
            )
            notification_service.notify(
                db=db,
                user_id=case.primary_owner_id,
                case_id=case.id,
                event_type="consent_updated",
                title=f"Consent withdrawn for {case.case_number}",
                message="The student withdrew consent. Department access has been revoked.",
            )

        if data.permissions is not None and record.status == ConsentStatus.ACTIVE:
            for existing_perm in record.permissions:
                existing_perm.is_granted = False
            for dept_perm in data.permissions:
                dept = db.get(Department, dept_perm.department_id)
                if not dept:
                    raise BadRequestError(f"Unknown department_id: {dept_perm.department_id}")
                for scope in dept_perm.scopes:
                    if scope not in ConsentScope.ALL:
                        raise BadRequestError(f"Invalid scope: {scope}")
                    match = next(
                        (
                            p
                            for p in record.permissions
                            if p.department_id == dept.id and p.scope == scope
                        ),
                        None,
                    )
                    if match:
                        match.is_granted = True
                    else:
                        db.add(
                            ConsentPermission(
                                consent_id=record.id,
                                department_id=dept.id,
                                scope=scope,
                                is_granted=True,
                            )
                        )
                    db.add(
                        ConsentHistory(
                            consent_id=record.id,
                            case_id=case.id,
                            actor_id=actor.id,
                            department_id=dept.id,
                            scope=scope,
                            action="updated",
                            reason=data.reason,
                        )
                    )

        db.commit()
        db.refresh(record)
        return record

    def has_department_consent(
        self, db: Session, case_id: str, department_id: str, scope: str
    ) -> bool:
        record = self.get_active_consent(db, case_id)
        if not record:
            return False
        perm = db.scalar(
            select(ConsentPermission).where(
                ConsentPermission.consent_id == record.id,
                ConsentPermission.department_id == department_id,
                ConsentPermission.scope == scope,
                ConsentPermission.is_granted.is_(True),
            )
        )
        return perm is not None

    def enforce_access(
        self,
        db: Session,
        user: User,
        case: Case,
        scope: str,
        resource_type: str,
        resource_id: Optional[str] = None,
        action: str = "read",
    ) -> None:
        """
        Enforces RBAC + student consent + audit logging on every restricted read/write.
        """
        dept_id = user.staff_profile.department_id if user.staff_profile else None
        granted = False
        reason = ""

        if user.role in {UserRole.CASE_OWNER, UserRole.SYSTEM}:
            granted = True
            reason = f"Authorized via {user.role} role"
        elif user.role == UserRole.STUDENT:
            if case.student_id == user.id:
                granted = True
                reason = "Authorized as case student"
            else:
                granted = False
                reason = "Student does not own this case"
        elif user.role == UserRole.REFERRER:
            if case.created_by_id == user.id and scope in {
                ConsentScope.CASE_OVERVIEW,
                ConsentScope.TIMELINE,
            }:
                granted = True
                reason = "Authorized as case referrer"
            else:
                granted = False
                reason = "Referrer not authorized for this case or scope"
        elif user.role == UserRole.SUPPORT_TEAM:
            if not dept_id:
                granted = False
                reason = "Support team user has no department assigned"
            elif self.has_department_consent(db, case.id, dept_id, scope):
                granted = True
                reason = f"Consent granted for department {dept_id} and scope {scope}"
            else:
                granted = False
                reason = f"Missing student consent for department {dept_id} and scope {scope}"

        audit = AccessAuditLog(
            case_id=case.id,
            user_id=user.id,
            user_role=user.role,
            department_id=dept_id,
            resource_type=resource_type,
            resource_id=resource_id,
            action=action,
            granted=granted,
            reason=reason,
        )
        db.add(audit)
        db.commit()

        if not granted:
            raise ForbiddenError(reason)

    def get_audit_logs(self, db: Session, case_id: str) -> List[AccessAuditLog]:
        return list(
            db.scalars(
                select(AccessAuditLog)
                .where(AccessAuditLog.case_id == case_id)
                .order_by(AccessAuditLog.accessed_at.desc())
            ).all()
        )


consent_service = ConsentService()
