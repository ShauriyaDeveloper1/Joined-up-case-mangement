import uuid
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import BadRequestError, ConflictError, UnauthorizedError
from app.core.security import create_access_token, hash_password, verify_password
from app.database.models.user import Department, Staff, Student, User, UserRole
from app.schemas.auth import RegisterRequest, TokenResponse, UserResponse


class AuthService:
    def register(self, db: Session, data: RegisterRequest) -> UserResponse:
        if data.role not in UserRole.ALL:
            raise BadRequestError(f"Invalid role. Allowed: {', '.join(sorted(UserRole.ALL))}")

        existing = db.scalar(select(User).where(User.email == data.email.lower()))
        if existing:
            raise ConflictError("An account with this email already exists")

        if data.department_id:
            dept = db.get(Department, data.department_id)
            if not dept:
                raise BadRequestError("Invalid department_id")

        user = User(
            email=data.email.lower(),
            password_hash=hash_password(data.password),
            full_name=data.full_name,
            role=data.role,
        )
        db.add(user)
        db.flush()

        dept_id: Optional[str] = data.department_id
        if data.role == UserRole.STUDENT:
            student_num = data.student_number or f"STU-{uuid.uuid4().hex[:8].upper()}"
            db.add(
                Student(
                    user_id=user.id,
                    student_number=student_num,
                    program=data.program,
                    year_of_study=data.year_of_study,
                )
            )
        elif data.role in {UserRole.CASE_OWNER, UserRole.SUPPORT_TEAM, UserRole.REFERRER}:
            staff_num = data.staff_number or f"STF-{uuid.uuid4().hex[:8].upper()}"
            db.add(
                Staff(
                    user_id=user.id,
                    department_id=dept_id,
                    staff_number=staff_num,
                    title=data.title,
                )
            )

        db.commit()
        db.refresh(user)
        return UserResponse(
            id=user.id,
            email=user.email,
            full_name=user.full_name,
            role=user.role,
            is_active=user.is_active,
            department_id=dept_id,
            created_at=user.created_at,
        )

    def login(self, db: Session, email: str, password: str) -> TokenResponse:
        user = db.scalar(select(User).where(User.email == email.lower()))
        if not user or not verify_password(password, user.password_hash):
            raise UnauthorizedError("Invalid email or password")
        if not user.is_active:
            raise UnauthorizedError("Account is inactive")

        token = create_access_token(subject=user.id, role=user.role)
        return TokenResponse(
            access_token=token,
            role=user.role,
            user_id=user.id,
        )

    def get_profile(self, db: Session, user: User) -> UserResponse:
        dept_id = user.staff_profile.department_id if user.staff_profile else None
        return UserResponse(
            id=user.id,
            email=user.email,
            full_name=user.full_name,
            role=user.role,
            is_active=user.is_active,
            department_id=dept_id,
            created_at=user.created_at,
        )


auth_service = AuthService()
