import logging
from typing import Optional

from apscheduler.schedulers.background import BackgroundScheduler

from app.core.config import get_settings
from app.database.connection import SessionLocal
from app.services.handoff_service import handoff_service
from app.services.swarm_service import swarm_service

logger = logging.getLogger(__name__)
_scheduler: Optional[BackgroundScheduler] = None


def run_scheduled_checks() -> None:
    db = SessionLocal()
    try:
        escalated = handoff_service.escalate_overdue_handoffs(db)
        reminded = swarm_service.notify_approaching_deadlines(db)
        if escalated or reminded:
            logger.info(
                "Scheduled checks completed: escalated=%s, task_reminders=%s",
                escalated,
                reminded,
            )
    except Exception:
        logger.exception("Error during scheduled background checks")
        db.rollback()
    finally:
        db.close()


def start_scheduler() -> None:
    global _scheduler
    if _scheduler is not None and _scheduler.running:
        return
    settings = get_settings()
    _scheduler = BackgroundScheduler()
    _scheduler.add_job(
        run_scheduled_checks,
        "interval",
        seconds=settings.SCHEDULER_INTERVAL_SECONDS,
        id="onestory_escalation_and_reminders",
        replace_existing=True,
    )
    _scheduler.start()
    logger.info("Background scheduler started (interval=%ss)", settings.SCHEDULER_INTERVAL_SECONDS)


def stop_scheduler() -> None:
    global _scheduler
    if _scheduler is not None and _scheduler.running:
        _scheduler.shutdown(wait=False)
        _scheduler = None
        logger.info("Background scheduler stopped")
