from typing import List

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.exceptions import ForbiddenError
from app.core.permissions import get_current_user
from app.database.connection import get_db
from app.database.models.consent import ConsentScope
from app.database.models.user import Department, User, UserRole
from app.schemas.consent import (
    AccessAuditLogResponse,
    ConsentCreateRequest,
    ConsentRecordResponse,
    ConsentUpdateRequest,
)
from app.services.case_service import case_service
from app.services.consent_service import consent_service

router = APIRouter(prefix="/cases/{case_id}", tags=["Consent & Access Control"])


@router.post("/consent", response_model=ConsentRecordResponse, status_code=status.HTTP_201_CREATED)
def create_consent(
    case_id: str,
    payload: ConsentCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    case = case_service.get_case_or_404(db, case_id)
    return consent_service.create_consent(db, case, current_user, payload)


@router.get("/consent", response_model=List[ConsentRecordResponse])
def get_consents(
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
        resource_type="consent_record",
        resource_id=case.id,
    )
    return consent_service.list_consents(db, case.id)


@router.patch("/consent/{consent_id}", response_model=ConsentRecordResponse)
def update_consent(
    case_id: str,
    consent_id: str,
    payload: ConsentUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    case = case_service.get_case_or_404(db, case_id)
    return consent_service.update_consent(db, case, consent_id, current_user, payload)


@router.get("/access-log", response_model=List[AccessAuditLogResponse])
@router.get("/who-viewed", response_model=List[AccessAuditLogResponse])
def get_access_log(
    case_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    case = case_service.get_case_or_404(db, case_id)
    if current_user.role == UserRole.STUDENT and case.student_id != current_user.id:
        raise ForbiddenError("Cannot view access log for another student's case")
    if current_user.role not in {UserRole.STUDENT, UserRole.CASE_OWNER, UserRole.SYSTEM}:
        raise ForbiddenError("Not authorized to view access audit logs")
    logs = consent_service.get_audit_logs(db, case.id)
    enriched: List[AccessAuditLogResponse] = []
    for log in logs:
        viewer = db.get(User, log.user_id)
        dept = db.get(Department, log.department_id) if log.department_id else None
        enriched.append(
            AccessAuditLogResponse(
                id=log.id,
                case_id=log.case_id,
                user_id=log.user_id,
                viewer_name=viewer.full_name if viewer else None,
                user_role=log.user_role,
                department_id=log.department_id,
                department_name=dept.name if dept else None,
                resource_type=log.resource_type,
                resource_id=log.resource_id,
                action=log.action,
                granted=log.granted,
                reason=log.reason,
                accessed_at=log.accessed_at,
            )
        )
    return enriched
