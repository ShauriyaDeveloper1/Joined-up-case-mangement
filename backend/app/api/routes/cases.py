from typing import List

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.permissions import get_current_user
from app.database.connection import get_db
from app.database.models.user import User
from app.schemas.case import (
    CaseAssignRequest,
    CaseCloseRequest,
    CaseCreateRequest,
    CaseListResponse,
    CaseResponse,
    CaseUpdateRequest,
    CheckInRequest,
    TimelineEventResponse,
    TimelineNoteCreateRequest,
)
from app.services.case_service import case_service
from app.services.routing_service import RoutingRecommendationResponse, routing_service

router = APIRouter(prefix="/cases", tags=["Cases"])


@router.post("", response_model=CaseResponse, status_code=status.HTTP_201_CREATED)
def create_case(
    payload: CaseCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return case_service.create_case(db, current_user, payload)


@router.get("", response_model=CaseListResponse)
def list_cases(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items = case_service.list_cases(db, current_user)
    return CaseListResponse(items=items, total=len(items))


@router.get("/{case_id}", response_model=CaseResponse)
def get_case(
    case_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return case_service.get_case_with_access_check(db, case_id, current_user)


@router.patch("/{case_id}", response_model=CaseResponse)
def update_case(
    case_id: str,
    payload: CaseUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return case_service.update_case(db, case_id, current_user, payload)


@router.post("/{case_id}/assign", response_model=CaseResponse)
def assign_case(
    case_id: str,
    payload: CaseAssignRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return case_service.assign_case(db, case_id, current_user, payload)


@router.post("/{case_id}/close", response_model=CaseResponse)
def close_case(
    case_id: str,
    payload: CaseCloseRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return case_service.close_case(db, case_id, current_user, payload)


@router.get("/{case_id}/timeline", response_model=List[TimelineEventResponse])
def get_timeline(
    case_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return case_service.get_timeline(db, case_id, current_user)


@router.post("/{case_id}/timeline", response_model=TimelineEventResponse, status_code=status.HTTP_201_CREATED)
def add_timeline_note(
    case_id: str,
    payload: TimelineNoteCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return case_service.add_timeline_note(db, case_id, current_user, payload)


@router.post("/{case_id}/check-in", response_model=CaseResponse)
def submit_check_in(
    case_id: str,
    payload: CheckInRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return case_service.submit_check_in(db, case_id, current_user, payload)


@router.post("/{case_id}/route-teams", response_model=RoutingRecommendationResponse)
@router.get("/{case_id}/route-teams", response_model=RoutingRecommendationResponse)
def route_teams(
    case_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    case = case_service.get_case_with_access_check(db, case_id, current_user)
    return routing_service.recommend_teams(db, case)
