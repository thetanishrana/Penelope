"""
Celery tasks for the backtests app.

Provides an asynchronous entry-point for executing backtest runs.
"""

from __future__ import annotations

import logging
import traceback

from celery import shared_task

logger = logging.getLogger(__name__)


@shared_task(
    name="apps.backtests.tasks.run_backtest",
    bind=True,
    time_limit=1800,
    acks_late=True,
    ignore_result=True,
)
def run_backtest(self, backtest_run_id: int) -> dict:
    """
    Execute a backtest run asynchronously.

    Parameters
    ----------
    backtest_run_id : int
        Primary key of the BacktestRun to execute.

    Returns
    -------
    dict
        Summary with status and trade count.
    """
    from apps.backtests.models import BacktestRun
    from apps.backtests.services.engine import BacktestEngine

    try:
        run = BacktestRun.objects.get(id=backtest_run_id)
    except BacktestRun.DoesNotExist:
        logger.error("BacktestRun #%d not found.", backtest_run_id)
        return {"status": "error", "message": "Run not found"}

    run.status = "RUNNING"
    run.celery_task_id = self.request.id or ""
    run.save(update_fields=["status", "celery_task_id"])

    try:
        BacktestEngine(run).execute()
        run.status = "COMPLETED"
        run.save(update_fields=["status"])
        logger.info("Backtest #%d completed successfully.", backtest_run_id)
        return {"status": "completed", "total_trades": run.total_trades}
    except Exception:
        run.status = "FAILED"
        run.error_message = traceback.format_exc()[:1000]
        run.save(update_fields=["status", "error_message"])
        logger.exception("Backtest #%d failed.", backtest_run_id)
        return {"status": "failed", "error": run.error_message}
