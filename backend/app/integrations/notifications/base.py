from abc import ABC, abstractmethod
from typing import Optional

from sqlalchemy.orm import Session


class NotificationAdapter(ABC):
    @abstractmethod
    def send(
        self,
        db: Session,
        user_id: str,
        event_type: str,
        title: str,
        message: str,
        case_id: Optional[str] = None,
    ) -> None:
        """Deliver a notification through this channel."""
