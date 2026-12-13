from typing import List

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.permissions import get_current_user
from app.database.connection import get_db
from app.database.models.user import User
from app.schemas.handoff import (
    HandoffConfirmSlotRequest,
    HandoffCreateRequest,
    HandoffRejectRequest,
    HandoffResponse,
)
from app.services.case_service import case_service
from app.services.handoff_service import handoff_service

router = APIRouter(tags=["Warm Handoffs"])


@router.post(
    "/cases/{case_id}/handoffs",
    response_model=HandoffResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_handoff(
    case_id: str,
    payload: HandoffCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    case = case_service.get_case_or_404(db, case_id)
    return handoff_service.create_handoff(db, case, current_user, payload)


@router.get("/cases/{case_id}/handoffs", response_model=List[HandoffResponse])
def list_handoffs(
    case_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    case = case_service.get_case_or_404(db, case_id)
    return handoff_service.list_handoffs(db, case, current_user)


@router.post("/handoffs/{handoff_id}/confirm-slot", response_model=HandoffResponse)
def confirm_slot(
    handoff_id: str,
    payload: HandoffConfirmSlotRequest = HandoffConfirmSlotRequest(),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return handoff_service.confirm_slot(db, handoff_id, current_user, payload.confirmed)


@router.post("/handoffs/{handoff_id}/accept", response_model=HandoffResponse)
def accept_handoff(
    handoff_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return handoff_service.accept_handoff(db, handoff_id, current_user)


@router.post("/handoffs/{handoff_id}/reject", response_model=HandoffResponse)
def reject_handoff(
    handoff_id: str,
    payload: HandoffRejectRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return handoff_service.reject_handoff(db, handoff_id, current_user, payload.reason)
