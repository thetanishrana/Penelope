"""
Celery tasks for market-data ingestion and indicator computation.

Tasks are designed to be idempotent so that retries and duplicate
deliveries are safe.
"""

from __future__ import annotations

import logging
from datetime import date, datetime
from typing import Optional

from celery import shared_task

from apps.market_data.models import Stock

logger = logging.getLogger(__name__)

INDICATOR_BATCH_SIZE = 50


@shared_task(
    name="apps.market_data.tasks.ingest_daily_bars",
    bind=True,
    max_retries=2,
    default_retry_delay=60,
    acks_late=True,
)
def ingest_daily_bars(self, target_date_str: Optional[str] = None) -> dict:
    """
    Ingest daily OHLCV bars for all active stocks, then fan out indicator
    computation tasks.

    Parameters
    ----------
    target_date_str : str, optional
        ISO-formatted date string (``YYYY-MM-DD``).  When omitted the
        service defaults to today.
    """
    from apps.market_data.services.ingestion import DataIngestionService

    target_date: Optional[date] = None
    if target_date_str:
        try:
            target_date = datetime.strptime(target_date_str, "%Y-%m-%d").date()
        except ValueError:
            logger.error(
                "Invalid date string '%s' -- falling back to today.", target_date_str
            )

    service = DataIngestionService()
    result = service.ingest_daily_bars(target_date=target_date)

    # Fan out indicator computation for all active stocks.
    _fan_out_indicator_tasks()

    return result


@shared_task(
    name="apps.market_data.tasks.compute_indicators_for_stock",
    bind=True,
    max_retries=1,
    default_retry_delay=30,
    acks_late=True,
)
def compute_indicators_for_stock(self, stock_id: int) -> dict:
    """
    Compute all technical indicators for a single stock.

    Parameters
    ----------
    stock_id : int
        Primary key of the :class:`Stock` to process.
    """
    from apps.market_data.services.indicators import IndicatorService

    try:
        stock = Stock.objects.get(pk=stock_id)
    except Stock.DoesNotExist:
        logger.error("Stock with id=%d does not exist.", stock_id)
        return {"stock_id": stock_id, "status": "not_found"}

    service = IndicatorService()
    count = service.compute_all_indicators(stock)

    return {
        "stock_id": stock_id,
        "ticker": stock.ticker,
        "bars_updated": count,
    }


@shared_task(
    name="apps.market_data.tasks.compute_indicators_batch",
    bind=True,
    max_retries=1,
    default_retry_delay=30,
    acks_late=True,
)
def compute_indicators_batch(self, stock_ids: list[int]) -> dict:
    """
    Compute indicators for a batch of stock IDs.

    Parameters
    ----------
    stock_ids : list[int]
        Primary keys of the stocks to process.
    """
    from apps.market_data.services.indicators import IndicatorService

    service = IndicatorService()
    result = service.compute_indicators_batch(stock_ids)

    logger.info(
        "Batch indicator task complete: processed=%d, errors=%d.",
        result["processed"],
        result["errors"],
    )

    return result


# ------------------------------------------------------------------
# Internal helpers
# ------------------------------------------------------------------


def _fan_out_indicator_tasks() -> None:
    """
    Gather all active stock IDs, chunk them, and dispatch
    ``compute_indicators_batch`` tasks.
    """
    stock_ids = list(
        Stock.objects.filter(is_active=True)
        .values_list("id", flat=True)
        .order_by("id")
    )

    if not stock_ids:
        logger.info("No active stocks -- skipping indicator fan-out.")
        return

    chunks = [
        stock_ids[i : i + INDICATOR_BATCH_SIZE]
        for i in range(0, len(stock_ids), INDICATOR_BATCH_SIZE)
    ]

    for chunk in chunks:
        compute_indicators_batch.delay(chunk)

    logger.info(
        "Dispatched %d indicator batch tasks for %d stocks.",
        len(chunks),
        len(stock_ids),
    )
