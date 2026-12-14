from typing import List, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.permissions import get_current_user
from app.database.connection import get_db
from app.database.models.user import Staff, User, UserRole
from app.schemas.auth import UserSummaryResponse

router = APIRouter(prefix="/users", tags=["Users"])


@router.get("", response_model=List[UserSummaryResponse])
def list_users(
    role: Optional[str] = Query(default=None, description="Filter by role, e.g. case_owner"),
    department_id: Optional[str] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Directory of active users, used by the client to pick case owners, support
    staff, swarm members and task assignees.

    `department_id` lives on the staff profile, not on the user row, so this joins
    through `staff`. Students only ever see the staff directory plus their own
    record — other students' details are never exposed here.
    """
    stmt = (
        select(User)
        .outerjoin(Staff, Staff.user_id == User.id)
        .where(User.is_active.is_(True))
        .order_by(User.full_name)
    )

    if current_user.role == UserRole.STUDENT:
        stmt = stmt.where((User.role != UserRole.STUDENT) | (User.id == current_user.id))

    if role:
        stmt = stmt.where(User.role == role)
    if department_id:
        stmt = stmt.where(Staff.department_id == department_id)

    users = db.scalars(stmt).all()
    return [
        UserSummaryResponse(
            id=u.id,
            email=u.email,
            full_name=u.full_name,
            role=u.role,
            department_id=u.staff_profile.department_id if u.staff_profile else None,
        )
        for u in users
    ]
