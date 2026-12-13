from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.permissions import get_current_user
from app.database.connection import get_db
from app.database.models.swarm import Swarm
from app.database.models.user import User
from app.schemas.swarm import (
    SwarmCloseRequest,
    SwarmCreateRequest,
    SwarmMemberAddRequest,
    SwarmMemberResponse,
    SwarmResponse,
    SwarmTaskCreateRequest,
    SwarmTaskResponse,
    SwarmTaskUpdateRequest,
)
from app.services.case_service import case_service
from app.services.swarm_service import swarm_service

router = APIRouter(tags=["Case Swarm Engine"])


def _to_swarm_response(swarm: Swarm) -> SwarmResponse:
    return SwarmResponse(
        id=swarm.id,
        case_id=swarm.case_id,
        created_by_id=swarm.created_by_id,
        title=swarm.title,
        status=swarm.status,
        closure_notes=swarm.closure_notes,
        closed_at=swarm.closed_at,
        created_at=swarm.created_at,
        members=swarm.members,
        tasks=swarm.tasks,
        activities=swarm.activities,
        completion_percentage=swarm_service.compute_completion(swarm),
    )


@router.post(
    "/cases/{case_id}/swarm",
    response_model=SwarmResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_swarm(
    case_id: str,
    payload: SwarmCreateRequest = SwarmCreateRequest(),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    case = case_service.get_case_or_404(db, case_id)
    swarm = swarm_service.create_swarm(db, case, current_user, payload)
    return _to_swarm_response(swarm)


@router.get("/cases/{case_id}/swarm", response_model=SwarmResponse)
def get_swarm(
    case_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    case = case_service.get_case_or_404(db, case_id)
    swarm = swarm_service.get_swarm_for_case(db, case, current_user)
    return _to_swarm_response(swarm)


@router.post(
    "/swarms/{swarm_id}/members",
    response_model=SwarmMemberResponse,
    status_code=status.HTTP_201_CREATED,
)
def add_member(
    swarm_id: str,
    payload: SwarmMemberAddRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return swarm_service.add_member(db, swarm_id, current_user, payload)


@router.post(
    "/swarms/{swarm_id}/tasks",
    response_model=SwarmTaskResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_task(
    swarm_id: str,
    payload: SwarmTaskCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return swarm_service.create_task(db, swarm_id, current_user, payload)


@router.patch("/swarms/{swarm_id}/tasks/{task_id}", response_model=SwarmTaskResponse)
def update_task(
    swarm_id: str,
    task_id: str,
    payload: SwarmTaskUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return swarm_service.update_task(db, swarm_id, task_id, current_user, payload)


@router.post("/swarms/{swarm_id}/close", response_model=SwarmResponse)
def close_swarm(
    swarm_id: str,
    payload: SwarmCloseRequest = SwarmCloseRequest(),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    swarm = swarm_service.close_swarm(db, swarm_id, current_user, payload)
    return _to_swarm_response(swarm)
