"""
Django management command: backfill_data

Downloads historical OHLCV bars and computes technical indicators for all
active stocks (or a subset when ``--limit`` is provided).

Usage examples::

    # Full year backfill
    python manage.py backfill_data

    # Quick smoke test: 30 days, first 10 tickers
    python manage.py backfill_data --days 30 --limit 10

    # Two years of history, skip indicator computation
    python manage.py backfill_data --days 730 --skip-indicators
"""

from __future__ import annotations

import logging
import time

from django.conf import settings
from django.core.management.base import BaseCommand

from apps.market_data.models import Stock
from apps.market_data.services.indicators import IndicatorService

logger = logging.getLogger(__name__)


class Command(BaseCommand):
    help = "Backfill historical OHLCV bars and compute indicators."

    def add_arguments(self, parser):
        parser.add_argument(
            "--days",
            type=int,
            default=365,
            help="Number of calendar days of history to fetch (default: 365).",
        )
        parser.add_argument(
            "--limit",
            type=int,
            default=None,
            help="Only process the first N tickers (useful for testing).",
        )
        parser.add_argument(
            "--skip-indicators",
            action="store_true",
            default=False,
            help="Skip the indicator computation step after backfilling bars.",
        )

    def handle(self, *args, **options):
        days: int = options["days"]
        ticker_limit: int | None = options["limit"]
        skip_indicators: bool = options["skip_indicators"]

        # --- Step 1: Backfill OHLCV bars. ---
        provider_name = getattr(settings, "DATA_PROVIDER", "yfinance").lower()
        self.stdout.write(
            f"Starting backfill: {days} days, provider={provider_name}"
            + (f", limit={ticker_limit} tickers" if ticker_limit else "")
            + "."
        )

        t0 = time.monotonic()

        if provider_name in ("polygon", "massive"):
            from apps.market_data.services.grouped_ingestion import PolygonGroupedDailyService

            ingestion_service = PolygonGroupedDailyService()
            result = ingestion_service.backfill(days=days, ticker_limit=ticker_limit)
        else:
            from apps.market_data.services.ingestion import DataIngestionService

            ingestion_service = DataIngestionService()
            result = ingestion_service.backfill(days=days, ticker_limit=ticker_limit)

        elapsed_backfill = time.monotonic() - t0

        bars = result.get("total_bars", 0)
        errors = result.get("errors", 0)
        batches = result.get("batches") or result.get("days_processed", 0)
        unit = "days" if provider_name in ("polygon", "massive") else "batches"
        self.stdout.write(
            self.style.SUCCESS(
                f"Backfill complete in {elapsed_backfill:.1f}s: "
                f"{bars} bars across {batches} {unit}, "
                f"{errors} errors."
            )
        )

        # --- Step 2: Compute indicators. ---
        if skip_indicators:
            self.stdout.write("Skipping indicator computation (--skip-indicators).")
            return

        self.stdout.write("Computing indicators...")
        t1 = time.monotonic()

        stocks_qs = Stock.objects.filter(is_active=True).order_by("ticker")
        if ticker_limit is not None:
            stocks_qs = stocks_qs[:ticker_limit]

        stock_ids = list(stocks_qs.values_list("id", flat=True))

        indicator_service = IndicatorService()
        indicator_result = indicator_service.compute_indicators_batch(stock_ids)

        elapsed_indicators = time.monotonic() - t1

        self.stdout.write(
            self.style.SUCCESS(
                f"Indicator computation complete in {elapsed_indicators:.1f}s: "
                f"{indicator_result['processed']} stocks processed, "
                f"{indicator_result['errors']} errors."
            )
        )

        # --- Summary ---
        total_elapsed = time.monotonic() - t0
        self.stdout.write(
            self.style.SUCCESS(
                f"Total elapsed: {total_elapsed:.1f}s."
            )
        )
