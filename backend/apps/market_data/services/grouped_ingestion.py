"""
Grouped daily ingestion service for Massive.com (formerly Polygon.io).

Fetches OHLCV data for ALL US stocks in a single API call via the grouped
daily endpoint, then filters to S&P 500 constituents and upserts DailyBar
rows.  Each run is audit-logged to the PipelineRun model.
"""

from __future__ import annotations

import logging
import time
from datetime import date
from decimal import Decimal
from typing import Optional

from django.utils import timezone

from apps.market_data.models import DailyBar, PipelineRun, Stock

logger = logging.getLogger(__name__)


class PolygonGroupedDailyService:
    """Ingest S&P 500 bars from the Massive grouped daily endpoint."""

    def ingest(
        self,
        target_date: Optional[date] = None,
        refresh_type: str = "CLOSE",
    ) -> dict:
        """
        Fetch grouped daily bars and upsert S&P 500 tickers.

        Parameters
        ----------
        target_date : date, optional
            The trading day to ingest. Defaults to today.
        refresh_type : str
            "OPEN" or "CLOSE" — recorded on the PipelineRun for audit.

        Returns
        -------
        dict
            Summary with ``tickers_processed``, ``api_calls_used``,
            ``duration_seconds``, and ``status``.
        """
        if target_date is None:
            target_date = timezone.localdate()

        # Build lookup for active S&P 500 stocks.
        sp500_stocks = {
            s.ticker: s
            for s in Stock.objects.filter(is_sp500=True, is_active=True)
        }
        if not sp500_stocks:
            logger.warning("No active S&P 500 stocks found — skipping grouped ingestion.")
            return {"tickers_processed": 0, "api_calls_used": 0, "status": "skipped"}

        # Create audit record.
        run = PipelineRun.objects.create(
            run_type="GROUPED_DAILY",
            refresh_type=refresh_type,
            tickers_expected=len(sp500_stocks),
        )

        t0 = time.monotonic()
        try:
            from apps.market_data.services.providers.polygon_provider import PolygonProvider

            provider = PolygonProvider()
            all_bars = provider.get_grouped_daily_bars(target_date)

            # Filter to S&P 500 tickers only and build DailyBar objects.
            daily_bars: list[DailyBar] = []
            for bar_data in all_bars:
                stock = sp500_stocks.get(bar_data.ticker)
                if stock is None:
                    continue
                daily_bars.append(
                    DailyBar(
                        stock=stock,
                        time=bar_data.date,
                        open=bar_data.open,
                        high=bar_data.high,
                        low=bar_data.low,
                        close=bar_data.close,
                        volume=bar_data.volume,
                    )
                )

            # Upsert — same pattern as DataIngestionService._upsert_bars().
            if daily_bars:
                DailyBar.objects.bulk_create(
                    daily_bars,
                    update_conflicts=True,
                    unique_fields=["stock", "time"],
                    update_fields=["open", "high", "low", "close", "volume"],
                )

            duration = round(time.monotonic() - t0, 2)
            run.status = "SUCCESS"
            run.tickers_processed = len(daily_bars)
            run.api_calls_used = 1
            run.duration_seconds = duration
            run.completed_at = timezone.now()
            run.save()

            logger.info(
                "Grouped daily ingestion for %s (%s): %d/%d tickers, %.2fs.",
                target_date,
                refresh_type,
                len(daily_bars),
                len(sp500_stocks),
                duration,
            )

            return {
                "tickers_processed": len(daily_bars),
                "tickers_expected": len(sp500_stocks),
                "api_calls_used": 1,
                "duration_seconds": duration,
                "status": "SUCCESS",
            }

        except Exception as exc:
            duration = round(time.monotonic() - t0, 2)
            run.status = "FAILED"
            run.error_message = str(exc)[:2000]
            run.duration_seconds = duration
            run.completed_at = timezone.now()
            run.save()

            logger.exception("Grouped daily ingestion FAILED for %s.", target_date)
            raise
