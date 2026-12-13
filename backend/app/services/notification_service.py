from datetime import datetime, timezone
from typing import List, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import ForbiddenError, NotFoundError
from app.database.models.workflow import Notification
from app.integrations.notifications.adapters import (
    ConsoleEmailAdapter,
    DatabaseNotificationAdapter,
)
from app.integrations.notifications.base import NotificationAdapter


class NotificationService:
    def __init__(self, adapters: Optional[List[NotificationAdapter]] = None):
        self.adapters = adapters or [DatabaseNotificationAdapter(), ConsoleEmailAdapter()]

    def notify(
        self,
        db: Session,
        user_id: str,
        event_type: str,
        title: str,
        message: str,
        case_id: Optional[str] = None,
    ) -> None:
        for adapter in self.adapters:
            adapter.send(
                db=db,
                user_id=user_id,
                event_type=event_type,
                title=title,
                message=message,
                case_id=case_id,
            )

    def list_for_user(self, db: Session, user_id: str) -> List[Notification]:
        stmt = (
            select(Notification)
            .where(Notification.user_id == user_id)
            .order_by(Notification.created_at.desc())
        )
        return list(db.scalars(stmt).all())

    def mark_read(self, db: Session, notification_id: str, user_id: str) -> Notification:
        notif = db.get(Notification, notification_id)
        if not notif:
            raise NotFoundError("Notification not found")
        if notif.user_id != user_id:
            raise ForbiddenError("Cannot mark another user's notification as read")
        notif.is_read = True
        notif.read_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(notif)
        return notif


notification_service = NotificationService()
