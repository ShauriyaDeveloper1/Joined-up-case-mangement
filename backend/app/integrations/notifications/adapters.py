import logging
from typing import Optional

from sqlalchemy.orm import Session

from app.database.models.workflow import Notification
from app.integrations.notifications.base import NotificationAdapter

logger = logging.getLogger(__name__)


class DatabaseNotificationAdapter(NotificationAdapter):
    def send(
        self,
        db: Session,
        user_id: str,
        event_type: str,
        title: str,
        message: str,
        case_id: Optional[str] = None,
    ) -> None:
        notif = Notification(
            user_id=user_id,
            case_id=case_id,
            event_type=event_type,
            title=title,
            message=message,
        )
        db.add(notif)


class ConsoleEmailAdapter(NotificationAdapter):
    """Optional email adapter stub for development visibility."""

    def send(
        self,
        db: Session,
        user_id: str,
        event_type: str,
        title: str,
        message: str,
        case_id: Optional[str] = None,
    ) -> None:
        logger.info("[EMAIL-STUB] user=%s event=%s title=%s", user_id, event_type, title)
