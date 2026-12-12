from datetime import datetime
from typing import Optional

from sqlalchemy import Boolean, DateTime, ForeignKey, Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database.connection import Base, new_uuid, utc_now


class ProgressStage:
    STORY_SUBMITTED = "Story Submitted"
    CONSENT_CONFIRMED = "Consent Confirmed"
    CASE_OPENED = "Case Opened"
    SUMMARY_APPROVED = "Summary Approved"
    HANDOFF_INITIATED = "Handoff Initiated"
    HANDOFF_ACCEPTED = "Handoff Accepted"
    SUPPORT_UNDERWAY = "Support Underway"
    SWARM_ACTIVE = "Swarm Active"
    CASE_CLOSED = "Case Closed"


class CrisisFlagStatus:
    PENDING_HUMAN_REVIEW = "pending_human_review"
    REVIEWED_BY_HUMAN = "reviewed_by_human"
    RESOLVED = "resolved"


class ProgressEvent(Base):
    __tablename__ = "progress_events"
    __table_args__ = (Index("ix_progress_case_created", "case_id", "created_at"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    case_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("cases.id", ondelete="CASCADE"), nullable=False, index=True
    )
    stage: Mapped[str] = mapped_column(String(64), nullable=False)
    description: Mapped[str] = mapped_column(String(500), nullable=False)
    is_student_visible: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)


class Notification(Base):
    __tablename__ = "notifications"
    __table_args__ = (Index("ix_notifications_user_read", "user_id", "is_read"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    case_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("cases.id", ondelete="CASCADE"), nullable=True
    )
    event_type: Mapped[str] = mapped_column(String(64), nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    read_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)


class CrisisFlag(Base):
    __tablename__ = "crisis_flags"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    case_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("cases.id", ondelete="CASCADE"), nullable=False, index=True
    )
    source_type: Mapped[str] = mapped_column(String(64), nullable=False)
    source_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    matched_keywords: Mapped[str] = mapped_column(String(500), nullable=False)
    disclaimer: Mapped[str] = mapped_column(
        String(500),
        nullable=False,
        default=(
            "Automated keyword flag only; NOT a clinical assessment or diagnosis. "
            "Requires immediate human review."
        ),
    )
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, default=CrisisFlagStatus.PENDING_HUMAN_REVIEW
    )
    reviewed_by_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    review_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    reviewed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
