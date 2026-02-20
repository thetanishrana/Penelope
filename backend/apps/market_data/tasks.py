"""
Celery tasks for market-data ingestion and indicator computation.

Tasks are designed to be idempotent so that retries and duplicate
deliveries are safe.
"""

from __future__ import annotations

import logging
from datetime import date, datetime
from typing import Optional

from celery import chord, group, shared_task

from apps.market_data.models import Stock

logger = logging.getLogger(__name__)

INDICATOR_BATCH_SIZE = 50


@shared_task(
    name="apps.market_data.tasks.ingest_daily_bars",
    bind=True,
    max_retries=2,
    default_retry_delay=60,
    acks_late=True,
    ignore_result=True,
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
    from django.conf import settings

    target_date: Optional[date] = None
    if target_date_str:
        try:
            target_date = datetime.strptime(target_date_str, "%Y-%m-%d").date()
        except ValueError:
            logger.error(
                "Invalid date string '%s' -- falling back to today.", target_date_str
            )

    provider = getattr(settings, "DATA_PROVIDER", "yfinance").lower()

    if provider in ("polygon", "massive"):
        from apps.market_data.services.grouped_ingestion import PolygonGroupedDailyService

        service = PolygonGroupedDailyService()
        result = service.ingest(target_date=target_date, refresh_type="MANUAL")
    else:
        from apps.market_data.services.ingestion import DataIngestionService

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
    ignore_result=True,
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


def _build_indicator_chord_chunks() -> list[list[int]]:
    """Return chunked stock ID lists for indicator batch tasks."""
    stock_ids = list(
        Stock.objects.filter(is_active=True).values_list("id", flat=True).order_by("id")
    )
    return [stock_ids[i : i + INDICATOR_BATCH_SIZE] for i in range(0, len(stock_ids), INDICATOR_BATCH_SIZE)]


# ------------------------------------------------------------------
# Open refresh (morning, bars + indicators only)
# ------------------------------------------------------------------


@shared_task(
    name="apps.market_data.tasks.trigger_open_refresh",
    bind=True,
    max_retries=0,
    acks_late=True,
    ignore_result=True,
)
def trigger_open_refresh(self, target_date_str: Optional[str] = None) -> None:
    """
    Morning refresh: ingest bars + compute indicators (no setup discovery).

    Dispatches either yfinance or Massive ingestion based on DATA_PROVIDER.
    """
    from django.conf import settings

    target_date: Optional[date] = None
    if target_date_str:
        try:
            target_date = datetime.strptime(target_date_str, "%Y-%m-%d").date()
        except ValueError:
            logger.error("Invalid date string '%s' -- falling back to today.", target_date_str)

    provider = getattr(settings, "DATA_PROVIDER", "yfinance").lower()

    if provider in ("polygon", "massive"):
        from apps.market_data.services.grouped_ingestion import PolygonGroupedDailyService

        service = PolygonGroupedDailyService()
        result = service.ingest(target_date=target_date, refresh_type="OPEN")
    else:
        from apps.market_data.services.ingestion import DataIngestionService

        service = DataIngestionService()
        result = service.ingest_daily_bars(target_date=target_date)

    logger.info("Open refresh ingestion complete: %s", result)

    _fan_out_indicator_tasks()


# ------------------------------------------------------------------
# Pipeline orchestration
# ------------------------------------------------------------------


@shared_task(
    name="apps.market_data.tasks.trigger_daily_pipeline",
    bind=True,
    max_retries=0,
    acks_late=True,
    ignore_result=True,
)
def trigger_daily_pipeline(self, target_date_str: Optional[str] = None) -> None:
    """
    Daily post-market pipeline: ingest bars, compute indicators, then
    run setup discovery and price alert checks in parallel.

    Replaces three independent beat entries with a single chained
    pipeline so downstream tasks never run on stale data.
    """
    from django.conf import settings

    target_date: Optional[date] = None
    if target_date_str:
        try:
            target_date = datetime.strptime(target_date_str, "%Y-%m-%d").date()
        except ValueError:
            logger.error("Invalid date string '%s' -- falling back to today.", target_date_str)

    provider = getattr(settings, "DATA_PROVIDER", "yfinance").lower()

    if provider in ("polygon", "massive"):
        from apps.market_data.services.grouped_ingestion import PolygonGroupedDailyService

        service = PolygonGroupedDailyService()
        result = service.ingest(target_date=target_date, refresh_type="CLOSE")
    else:
        from apps.market_data.services.ingestion import DataIngestionService

        service = DataIngestionService()
        result = service.ingest_daily_bars(target_date=target_date)

    logger.info("Ingestion complete: %s", result)

    # Build indicator batch tasks and chain downstream work.
    chunks = _build_indicator_chord_chunks()
    if not chunks:
        logger.info("No active stocks -- skipping indicator computation and downstream tasks.")
        return

    downstream = group(
        run_setup_discovery_sig(),
        check_price_alerts_sig(),
    )

    # chord: all indicator batches must finish before discovery + alerts run.
    indicator_tasks = [compute_indicators_batch.s(chunk) for chunk in chunks]
    chord(indicator_tasks)(downstream)

    logger.info(
        "Pipeline dispatched: %d indicator batches -> [setup_discovery, price_alerts].",
        len(chunks),
    )


def _on_pipeline_failure(self, exc, task_id, args, kwargs, einfo):
    """Failure callback for pipeline tasks -- logs a critical error."""
    logger.critical(
        "Daily pipeline task %s FAILED: %s",
        task_id,
        exc,
        exc_info=einfo,
    )


# Attach the failure handler to the pipeline task.
trigger_daily_pipeline.on_failure = _on_pipeline_failure


def run_setup_discovery_sig():
    """Return an immutable Celery signature for setup discovery."""
    from celery import signature

    return signature("apps.setups.tasks.run_setup_discovery", immutable=True)


def check_price_alerts_sig():
    """Return an immutable Celery signature for price alerts."""
    from celery import signature

    return signature("apps.watchlists.tasks.check_price_alerts", immutable=True)


# ------------------------------------------------------------------
# Market indices cache warm-up
# ------------------------------------------------------------------


@shared_task(
    name="apps.market_data.tasks.warm_market_indices_cache",
    bind=True,
    max_retries=2,
    default_retry_delay=30,
    acks_late=True,
    ignore_result=True,
)
def warm_market_indices_cache(self) -> None:
    """
    Pre-warm the Redis cache for the ``/api/v1/market-data/indices/`` endpoint.

    Fetches index quotes from the configured provider and writes the serialized
    result using the same cache key and TTL as ``MarketIndicesView`` so the view
    always serves from cache during market hours.
    """
    from django.core.cache import cache

    from apps.market_data.serializers import MarketIndexSerializer
    from apps.market_data.services.providers.factory import get_provider

    INDEX_TICKERS = {"^GSPC": "S&P 500", "^IXIC": "NASDAQ Composite", "^VIX": "VIX"}

    try:
        provider = get_provider()
        quotes = provider.get_index_quotes(list(INDEX_TICKERS.keys()))

        indices_data = [
            {
                "symbol": q.symbol,
                "name": INDEX_TICKERS.get(q.symbol, q.name),
                "price": q.price,
                "change": q.change,
                "change_percent": q.change_percent,
            }
            for q in quotes
        ]

        serializer = MarketIndexSerializer(indices_data, many=True)
        cache.set("market_indices_data", serializer.data, 300)
        cache.set("market_indices_stale", serializer.data, 86400)

        logger.info("Market indices cache warmed: %d indices.", len(indices_data))
    except Exception as exc:
        logger.exception("Failed to warm market indices cache.")
        raise self.retry(exc=exc)
