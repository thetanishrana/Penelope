"""
Celery tasks for the setups app.

Provides an asynchronous entry-point for triggering the setup discovery
pipeline from the Celery beat scheduler or ad-hoc via ``apply_async``.
"""

from __future__ import annotations

import logging
from datetime import date, datetime
from typing import Optional

from celery import shared_task

logger = logging.getLogger(__name__)


@shared_task(
    name="apps.setups.tasks.run_setup_discovery",
    bind=True,
    max_retries=2,
    default_retry_delay=120,
    acks_late=True,
    ignore_result=True,
)
def run_setup_discovery(self, scan_date_str: Optional[str] = None) -> dict:
    """
    Run the full setup discovery pipeline.

    Parameters
    ----------
    scan_date_str : str, optional
        ISO-formatted date string (``YYYY-MM-DD``).  When omitted the
        pipeline defaults to today's date.

    Returns
    -------
    dict
        Summary with ``scan_date``, ``setups_saved``, and ``top_setup``
        (ticker and score of the highest-ranked setup).
    """
    from apps.setups.services.ranking import DiscoveryPipeline

    scan_date: Optional[date] = None
    if scan_date_str is not None:
        try:
            scan_date = datetime.strptime(scan_date_str, "%Y-%m-%d").date()
        except (ValueError, TypeError):
            logger.error(
                "Invalid scan_date_str '%s'; falling back to today.", scan_date_str
            )
            scan_date = None

    logger.info("Celery task run_setup_discovery started (scan_date=%s).", scan_date)

    try:
        pipeline = DiscoveryPipeline()
        saved = pipeline.run(scan_date=scan_date)
    except Exception as exc:
        logger.exception("Setup discovery pipeline failed.")
        raise self.retry(exc=exc)

    top_setup = None
    if saved:
        best = saved[0]
        top_setup = {
            "ticker": best.stock.ticker if hasattr(best, "stock") else "N/A",
            "composite_score": float(best.composite_score),
            "setup_type": best.setup_type,
        }

    result = {
        "scan_date": str(scan_date or "today"),
        "setups_saved": len(saved),
        "top_setup": top_setup,
    }

    logger.info("Setup discovery complete: %s", result)
    return result


@shared_task(
    name="apps.setups.tasks.retrain_ml_model",
    bind=True,
    max_retries=1,
    acks_late=True,
    ignore_result=True,
)
def retrain_ml_model(self) -> dict:
    """Retrain the ML win-rate classifier on latest BacktestTrade outcomes."""
    from apps.setups.services.ml_scorer import MLScoringService

    logger.info("Celery task retrain_ml_model started.")
    try:
        result = MLScoringService().train_and_save()
    except Exception as exc:
        logger.exception("ML model retraining failed.")
        raise self.retry(exc=exc)

    logger.info("ML model retrain complete: %s", result)
    return result
