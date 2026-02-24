"""
Data ingestion service for fetching OHLCV bars via the configured provider.

Handles daily bar downloads for all active stocks as well as historical
backfills for backtesting.  Uses the provider abstraction (Polygon by default)
for all data fetching.
"""

from __future__ import annotations

import logging
from datetime import date, timedelta
from typing import Optional

from django.utils import timezone

from apps.market_data.models import DailyBar, Stock
from apps.market_data.services.indicators import IndicatorService

logger = logging.getLogger(__name__)


class DataIngestionService:
    """Downloads OHLCV data via the configured provider and persists it as DailyBar rows."""

    def __init__(self, api_key: str | None = None):
        self._api_key = api_key

    def _get_provider(self):
        from apps.market_data.services.providers.factory import get_provider, get_system_provider
        if self._api_key:
            return get_provider(api_key=self._api_key)
        return get_system_provider()

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def ingest_daily_bars(self, target_date: Optional[date] = None) -> dict:
        """
        Fetch and upsert daily bars for every active stock for *target_date*.

        Uses per-ticker provider calls.  For bulk ingestion prefer
        ``PolygonGroupedDailyService`` which uses a single API call.
        """
        if target_date is None:
            target_date = timezone.localdate()

        tickers = list(
            Stock.objects.filter(is_active=True)
            .values_list("ticker", flat=True)
            .order_by("ticker")
        )

        if not tickers:
            logger.warning("No active stocks found -- skipping ingestion.")
            return {"total_bars": 0, "errors": 0}

        logger.info(
            "Starting daily bar ingestion for %s (%d tickers).",
            target_date,
            len(tickers),
        )

        provider = self._get_provider()
        stock_map = {s.ticker: s for s in Stock.objects.filter(ticker__in=tickers)}

        total_bars = 0
        total_errors = 0

        for ticker in tickers:
            stock = stock_map.get(ticker)
            if stock is None:
                continue
            try:
                bar_data_list = provider.get_daily_bars(
                    ticker, target_date, target_date,
                )
                daily_bars = [
                    DailyBar(
                        stock=stock,
                        time=bd.date,
                        open=bd.open,
                        high=bd.high,
                        low=bd.low,
                        close=bd.close,
                        volume=bd.volume,
                    )
                    for bd in bar_data_list
                ]
                if daily_bars:
                    self._upsert_bars(daily_bars)
                    total_bars += len(daily_bars)
            except Exception:
                total_errors += 1
                logger.exception("Failed to fetch bars for %s.", ticker)

        logger.info(
            "Ingestion complete for %s: %d bars, %d errors.",
            target_date,
            total_bars,
            total_errors,
        )

        return {"total_bars": total_bars, "errors": total_errors}

    def fetch_bars_for_stock(self, stock: Stock, days: int = 365) -> dict:
        """
        Fetch historical bars for a single stock on demand.

        Used when a user selects a stock in the Trade Planner but no bars
        exist yet in the database.
        """
        end_date = timezone.localdate()
        start_date = end_date - timedelta(days=days)

        logger.info("On-demand fetch for %s (%d days).", stock.ticker, days)

        provider = self._get_provider()
        bar_data_list = provider.get_daily_bars(stock.ticker, start_date, end_date)

        daily_bars = [
            DailyBar(
                stock=stock,
                time=bd.date,
                open=bd.open,
                high=bd.high,
                low=bd.low,
                close=bd.close,
                volume=bd.volume,
            )
            for bd in bar_data_list
        ]

        if daily_bars:
            self._upsert_bars(daily_bars)

        bars_fetched = len(daily_bars)
        indicators_computed = 0

        if bars_fetched >= 50:
            indicators_computed = IndicatorService().compute_all_indicators(stock)

        logger.info(
            "On-demand fetch for %s complete: %d bars, %d indicators.",
            stock.ticker,
            bars_fetched,
            indicators_computed,
        )

        return {"bars_fetched": bars_fetched, "indicators_computed": indicators_computed}

    def fetch_bars_for_stock(self, stock: Stock, days: int = 365) -> dict:
        """
        Fetch historical bars for a single stock on demand.

        Used when a user selects a stock in the Trade Planner but no bars
        exist yet in the database.  Uses the configured provider (yfinance
        or Polygon) via the provider abstraction.
        """
        from apps.market_data.services.providers.base import BarData
        from apps.market_data.services.providers.factory import get_provider

        end_date = timezone.localdate()
        start_date = end_date - timedelta(days=days)

        logger.info("On-demand fetch for %s (%d days).", stock.ticker, days)

        provider = get_provider()
        bar_data_list: list[BarData] = provider.get_daily_bars(
            stock.ticker, start_date, end_date
        )

        daily_bars = [
            DailyBar(
                stock=stock,
                time=bd.date,
                open=bd.open,
                high=bd.high,
                low=bd.low,
                close=bd.close,
                volume=bd.volume,
            )
            for bd in bar_data_list
        ]

        if daily_bars:
            self._upsert_bars(daily_bars)

        bars_fetched = len(daily_bars)
        indicators_computed = 0

        if bars_fetched >= 50:
            indicators_computed = IndicatorService().compute_all_indicators(stock)

        logger.info(
            "On-demand fetch for %s complete: %d bars, %d indicators.",
            stock.ticker,
            bars_fetched,
            indicators_computed,
        )

        return {"bars_fetched": bars_fetched, "indicators_computed": indicators_computed}

    def backfill(self, days: int = 365, ticker_limit: Optional[int] = None) -> dict:
        """
        Download *days* worth of historical data for backtesting.
        """
        end_date = timezone.localdate()
        start_date = end_date - timedelta(days=days)

        tickers = list(
            Stock.objects.filter(is_active=True)
            .values_list("ticker", flat=True)
            .order_by("ticker")
        )

        if ticker_limit is not None:
            tickers = tickers[:ticker_limit]

        if not tickers:
            logger.warning("No active stocks found -- skipping backfill.")
            return {"total_bars": 0, "errors": 0}

        logger.info(
            "Starting backfill: %d days of history for %d tickers.",
            days,
            len(tickers),
        )

        provider = self._get_provider()
        stock_map = {s.ticker: s for s in Stock.objects.filter(ticker__in=tickers)}

        total_bars = 0
        total_errors = 0

        for ticker in tickers:
            stock = stock_map.get(ticker)
            if stock is None:
                continue
            try:
                bar_data_list = provider.get_daily_bars(ticker, start_date, end_date)
                daily_bars = [
                    DailyBar(
                        stock=stock,
                        time=bd.date,
                        open=bd.open,
                        high=bd.high,
                        low=bd.low,
                        close=bd.close,
                        volume=bd.volume,
                    )
                    for bd in bar_data_list
                ]
                if daily_bars:
                    self._upsert_bars(daily_bars)
                    total_bars += len(daily_bars)
            except Exception:
                total_errors += 1
                logger.exception("Backfill failed for %s.", ticker)

        logger.info(
            "Backfill complete: %d bars, %d errors.",
            total_bars,
            total_errors,
        )

        return {"total_bars": total_bars, "errors": total_errors}

    # ------------------------------------------------------------------
    # Internal helpers
    # ------------------------------------------------------------------

    @staticmethod
    def _upsert_bars(bars: list[DailyBar]) -> None:
        """Bulk upsert DailyBar rows."""
        DailyBar.objects.bulk_create(
            bars,
            update_conflicts=True,
            unique_fields=["stock", "time"],
            update_fields=["open", "high", "low", "close", "volume"],
        )
