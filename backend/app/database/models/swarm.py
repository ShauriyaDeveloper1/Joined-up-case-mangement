from datetime import datetime
from typing import Optional

from sqlalchemy import DateTime, ForeignKey, Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.connection import Base, new_uuid, utc_now


class SwarmStatus:
    ACTIVE = "active"
    CLOSED = "closed"


class SwarmTaskStatus:
    PENDING = "pending"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    BLOCKED = "blocked"
    ALL = {PENDING, IN_PROGRESS, COMPLETED, BLOCKED}


class Swarm(Base):
    __tablename__ = "swarms"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    case_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("cases.id", ondelete="CASCADE"), unique=True, nullable=False, index=True
    )
    created_by_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default=SwarmStatus.ACTIVE)
    closure_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    closed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    members: Mapped[list["SwarmMember"]] = relationship(
        back_populates="swarm", cascade="all, delete-orphan"
    )
    tasks: Mapped[list["SwarmTask"]] = relationship(
        back_populates="swarm", cascade="all, delete-orphan"
    )
    activities: Mapped[list["SwarmActivity"]] = relationship(
        back_populates="swarm", cascade="all, delete-orphan"
    )


class SwarmMember(Base):
    __tablename__ = "swarm_members"
    __table_args__ = (Index("ix_swarm_member_unique", "swarm_id", "user_id", unique=True),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    swarm_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("swarms.id", ondelete="CASCADE"), nullable=False, index=True
    )
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False
    )
    department_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("departments.id", ondelete="RESTRICT"), nullable=False
    )
    role: Mapped[str] = mapped_column(String(64), nullable=False, default="member")
    joined_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    swarm: Mapped["Swarm"] = relationship(back_populates="members")


class SwarmTask(Base):
    __tablename__ = "swarm_tasks"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    swarm_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("swarms.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    assigned_to_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    department_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("departments.id", ondelete="SET NULL"), nullable=True
    )
    status: Mapped[str] = mapped_column(String(32), nullable=False, default=SwarmTaskStatus.PENDING)
    deadline_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )

    swarm: Mapped["Swarm"] = relationship(back_populates="tasks")


class SwarmActivity(Base):
    __tablename__ = "swarm_activities"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    swarm_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("swarms.id", ondelete="CASCADE"), nullable=False, index=True
    )
    actor_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    action: Mapped[str] = mapped_column(String(64), nullable=False)
    details: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    swarm: Mapped["Swarm"] = relationship(back_populates="activities")
