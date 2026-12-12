from abc import ABC, abstractmethod
from dataclasses import dataclass
from datetime import datetime
from typing import List


@dataclass
class AvailableSlot:
    slot_start: datetime
    slot_end: datetime
    location_or_link: str


class CalendarProvider(ABC):
    @abstractmethod
    def get_available_slots(self, department_id: str, days_ahead: int = 5) -> List[AvailableSlot]:
        """Return available appointment slots for a department."""
