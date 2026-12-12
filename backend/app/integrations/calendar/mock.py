from datetime import datetime, timedelta, timezone
from typing import List

from app.integrations.calendar.base import AvailableSlot, CalendarProvider


class MockCalendarProvider(CalendarProvider):
    """Deterministic synthetic slot generator for department appointments."""

    def get_available_slots(self, department_id: str, days_ahead: int = 5) -> List[AvailableSlot]:
        now = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
        slots: List[AvailableSlot] = []
        for day_offset in range(1, min(days_ahead, 7) + 1):
            base_day = now + timedelta(days=day_offset)
            for hour in (10, 14):
                start = base_day.replace(hour=hour)
                end = start + timedelta(minutes=45)
                slots.append(
                    AvailableSlot(
                        slot_start=start,
                        slot_end=end,
                        location_or_link=f"Student Hub Room {100 + hour} / Video Link",
                    )
                )
        return slots
