"""
Grouped daily ingestion service for Massive.com (formerly Polygon.io).

Fetches OHLCV data for ALL US stocks in a single API call via the grouped
daily endpoint, then filters to S&P 500 constituents and upserts DailyBar
rows.  Each run is audit-logged to the PipelineRun model.
"""

from __future__ import annotations

import logging
import time
from datetime import date, timedelta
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

    def backfill(
        self,
        days: int = 365,
        ticker_limit: Optional[int] = None,
    ) -> dict:
        """
        Backfill historical data by calling grouped daily for each date.

        Parameters
        ----------
        days : int
            Number of calendar days of history to fetch.
        ticker_limit : int, optional
            Ignored for grouped daily (the API returns all tickers per call).
            Accepted for interface compatibility with DataIngestionService.

        Returns
        -------
        dict
            Summary with ``days_processed``, ``total_bars``, ``errors``,
            ``api_calls_used``.
        """
        from apps.market_data.services.providers.polygon_provider import PolygonProvider

        end_date = timezone.localdate()
        start_date = end_date - timedelta(days=days)

        sp500_stocks = {
            s.ticker: s
            for s in Stock.objects.filter(is_sp500=True, is_active=True)
        }
        if not sp500_stocks:
            logger.warning("No active S&P 500 stocks — skipping backfill.")
            return {"days_processed": 0, "total_bars": 0, "errors": 0, "api_calls_used": 0}

        # On the free tier (5 calls/min, ~12s between calls), each day
        # takes one API call. 365 days ~ 73 minutes.
        estimated_minutes = round(days * 12 / 60, 1)
        logger.info(
            "Starting Polygon grouped backfill: %d days (%s to %s). "
            "Estimated time on free tier: ~%.0f minutes.",
            days,
            start_date,
            end_date,
            estimated_minutes,
        )

        provider = PolygonProvider()
        total_bars = 0
        total_errors = 0
        days_processed = 0
        api_calls = 0
        current = start_date

        while current <= end_date:
            # Skip weekends — markets are closed.
            if current.weekday() >= 5:
                current += timedelta(days=1)
                continue

            try:
                all_bars = provider.get_grouped_daily_bars(current)
                api_calls += 1

                daily_bars = []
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

                if daily_bars:
                    DailyBar.objects.bulk_create(
                        daily_bars,
                        update_conflicts=True,
                        unique_fields=["stock", "time"],
                        update_fields=["open", "high", "low", "close", "volume"],
                    )
                    total_bars += len(daily_bars)

                days_processed += 1
                if days_processed % 10 == 0:
                    logger.info(
                        "Backfill progress: %d/%d weekdays processed, %d bars so far.",
                        days_processed,
                        days_processed,  # total unknown until done
                        total_bars,
                    )

            except Exception:
                total_errors += 1
                logger.exception("Backfill failed for date %s.", current)

            current += timedelta(days=1)

        logger.info(
            "Polygon backfill complete: %d days, %d bars, %d errors, %d API calls.",
            days_processed,
            total_bars,
            total_errors,
            api_calls,
        )

        return {
            "days_processed": days_processed,
            "total_bars": total_bars,
            "errors": total_errors,
            "api_calls_used": api_calls,
        }
