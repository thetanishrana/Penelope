"""
Data ingestion service for fetching OHLCV bars from Yahoo Finance.

Handles daily bar downloads for all active stocks as well as historical
backfills for backtesting.  Uses tenacity for automatic retry on transient
network failures and processes tickers in batches to stay within yfinance
rate limits.
"""

from __future__ import annotations

import logging
import time
from datetime import date, timedelta
from decimal import Decimal, InvalidOperation
from typing import Optional

import pandas as pd
import yfinance as yf
from django.utils import timezone
from tenacity import retry, stop_after_attempt, wait_exponential

from apps.market_data.models import DailyBar, Stock
from apps.market_data.services.indicators import IndicatorService

logger = logging.getLogger(__name__)

BATCH_SIZE = 100
INTER_BATCH_DELAY = 2  # seconds


class DataIngestionService:
    """Downloads OHLCV data from Yahoo Finance and persists it as DailyBar rows."""

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def ingest_daily_bars(self, target_date: Optional[date] = None) -> dict:
        """
        Fetch and upsert daily bars for every active stock for *target_date*.

        Parameters
        ----------
        target_date : date, optional
            The trading day to ingest.  Defaults to today (in the Django
            configured timezone, typically America/New_York).

        Returns
        -------
        dict
            Summary statistics: ``total_bars``, ``errors``, ``batches``.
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
            return {"total_bars": 0, "errors": 0, "batches": 0}

        logger.info(
            "Starting daily bar ingestion for %s (%d tickers).",
            target_date,
            len(tickers),
        )

        total_bars = 0
        total_errors = 0
        batches_processed = 0

        for batch_start in range(0, len(tickers), BATCH_SIZE):
            batch_tickers = tickers[batch_start : batch_start + BATCH_SIZE]
            try:
                bars = self._download_and_parse(
                    batch_tickers,
                    start_date=target_date,
                    end_date=target_date + timedelta(days=1),
                )
                if bars:
                    self._upsert_bars(bars)
                    total_bars += len(bars)
                    logger.info(
                        "Batch %d: upserted %d bars.",
                        batches_processed + 1,
                        len(bars),
                    )
            except Exception:
                total_errors += 1
                logger.exception(
                    "Batch %d failed (tickers %s ... %s).",
                    batches_processed + 1,
                    batch_tickers[0],
                    batch_tickers[-1],
                )

            batches_processed += 1

        logger.info(
            "Ingestion complete for %s: %d bars, %d errors across %d batches.",
            target_date,
            total_bars,
            total_errors,
            batches_processed,
        )

        return {
            "total_bars": total_bars,
            "errors": total_errors,
            "batches": batches_processed,
        }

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

        Parameters
        ----------
        days : int
            Number of calendar days of history to fetch.
        ticker_limit : int, optional
            When set, only the first *ticker_limit* tickers are processed
            (useful for quick smoke tests).

        Returns
        -------
        dict
            Summary statistics.
        """
        end_date = timezone.localdate() + timedelta(days=1)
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
            return {"total_bars": 0, "errors": 0, "batches": 0}

        logger.info(
            "Starting backfill: %d days of history for %d tickers.",
            days,
            len(tickers),
        )

        total_bars = 0
        total_errors = 0
        batches_processed = 0

        for batch_start in range(0, len(tickers), BATCH_SIZE):
            batch_tickers = tickers[batch_start : batch_start + BATCH_SIZE]
            try:
                bars = self._download_and_parse(
                    batch_tickers,
                    start_date=start_date,
                    end_date=end_date,
                )
                if bars:
                    self._upsert_bars(bars)
                    total_bars += len(bars)
                    logger.info(
                        "Backfill batch %d: upserted %d bars.",
                        batches_processed + 1,
                        len(bars),
                    )
            except Exception:
                total_errors += 1
                logger.exception(
                    "Backfill batch %d failed (tickers %s ... %s).",
                    batches_processed + 1,
                    batch_tickers[0],
                    batch_tickers[-1],
                )

            batches_processed += 1

            # Respect rate limits between batches.
            if batch_start + BATCH_SIZE < len(tickers):
                time.sleep(INTER_BATCH_DELAY)

        logger.info(
            "Backfill complete: %d bars, %d errors across %d batches.",
            total_bars,
            total_errors,
            batches_processed,
        )

        return {
            "total_bars": total_bars,
            "errors": total_errors,
            "batches": batches_processed,
        }

    # ------------------------------------------------------------------
    # Internal helpers
    # ------------------------------------------------------------------

    @retry(
        stop=stop_after_attempt(3),
        wait=wait_exponential(multiplier=1, min=2, max=30),
        reraise=True,
    )
    def _download_and_parse(
        self,
        tickers: list[str],
        start_date: date,
        end_date: date,
    ) -> list[DailyBar]:
        """
        Download OHLCV data via yfinance and return a list of unsaved
        DailyBar instances.

        Decorated with tenacity retry so transient network blips are
        automatically retried up to 3 times with exponential backoff.
        """
        ticker_str = " ".join(tickers)
        single_ticker = len(tickers) == 1

        logger.debug(
            "Downloading %d tickers from %s to %s.",
            len(tickers),
            start_date,
            end_date,
        )

        df = yf.download(
            ticker_str,
            start=str(start_date),
            end=str(end_date),
            group_by="ticker",
            progress=False,
            threads=True,
        )

        if df is None or df.empty:
            logger.debug("yfinance returned empty DataFrame for batch.")
            return []

        # Build a ticker -> Stock mapping for the batch.
        stock_map: dict[str, Stock] = {
            s.ticker: s
            for s in Stock.objects.filter(ticker__in=tickers)
        }

        bars: list[DailyBar] = []

        if single_ticker:
            # For a single ticker yfinance returns a flat DataFrame
            # (no MultiIndex on columns).
            bars.extend(
                self._parse_single_ticker_df(df, tickers[0], stock_map)
            )
        else:
            # Multi-ticker download: columns are MultiIndex (ticker, field).
            for ticker in tickers:
                try:
                    # Try extracting the sub-DataFrame for this ticker.
                    if ticker not in df.columns.get_level_values(0):
                        continue
                    ticker_df = df[ticker]
                    bars.extend(
                        self._parse_single_ticker_df(ticker_df, ticker, stock_map)
                    )
                except (KeyError, TypeError):
                    logger.debug("No data for %s in batch result.", ticker)
                    continue

        return bars

    def _parse_single_ticker_df(
        self,
        df: pd.DataFrame,
        ticker: str,
        stock_map: dict[str, Stock],
    ) -> list[DailyBar]:
        """Parse a single-ticker OHLCV DataFrame into DailyBar objects."""
        stock = stock_map.get(ticker)
        if stock is None:
            logger.warning("Ticker %s not found in Stock table -- skipping.", ticker)
            return []

        bars: list[DailyBar] = []

        # Flatten MultiIndex columns if present (yfinance sometimes returns
        # a second level even for single-ticker downloads).
        if isinstance(df.columns, pd.MultiIndex):
            df = df.droplevel(level=1, axis=1) if df.columns.nlevels > 1 else df

        # Normalise column names to lowercase.
        df.columns = [str(c).lower().strip() for c in df.columns]

        for idx, row in df.iterrows():
            try:
                bar_date = self._extract_date(idx)
                if bar_date is None:
                    continue

                open_val = self._to_decimal(row.get("open"))
                high_val = self._to_decimal(row.get("high"))
                low_val = self._to_decimal(row.get("low"))
                close_val = self._to_decimal(row.get("close"))
                volume_val = self._to_int(row.get("volume"))

                # Skip rows where critical fields are missing.
                if any(v is None for v in [open_val, high_val, low_val, close_val]):
                    continue
                if volume_val is None:
                    volume_val = 0

                bars.append(
                    DailyBar(
                        stock=stock,
                        time=bar_date,
                        open=open_val,
                        high=high_val,
                        low=low_val,
                        close=close_val,
                        volume=volume_val,
                    )
                )
            except Exception:
                logger.debug(
                    "Skipping row for %s at index %s due to parse error.",
                    ticker,
                    idx,
                    exc_info=True,
                )
                continue

        return bars

    @staticmethod
    def _upsert_bars(bars: list[DailyBar]) -> None:
        """Bulk upsert DailyBar rows."""
        DailyBar.objects.bulk_create(
            bars,
            update_conflicts=True,
            unique_fields=["stock", "time"],
            update_fields=["open", "high", "low", "close", "volume"],
        )

    # ------------------------------------------------------------------
    # Tiny conversion helpers
    # ------------------------------------------------------------------

    @staticmethod
    def _extract_date(index_value) -> Optional[date]:
        """Turn a pandas Timestamp or similar index value into a Python date."""
        try:
            if isinstance(index_value, pd.Timestamp):
                return index_value.date()
            if isinstance(index_value, date):
                return index_value
            return pd.Timestamp(index_value).date()
        except Exception:
            return None

    @staticmethod
    def _to_decimal(value) -> Optional[Decimal]:
        """Safely convert a value to Decimal, returning None on failure."""
        if value is None or (isinstance(value, float) and pd.isna(value)):
            return None
        try:
            return Decimal(str(value)).quantize(Decimal("0.0001"))
        except (InvalidOperation, ValueError, TypeError):
            return None

    @staticmethod
    def _to_int(value) -> Optional[int]:
        """Safely convert a value to int, returning None on failure."""
        if value is None or (isinstance(value, float) and pd.isna(value)):
            return None
        try:
            return int(value)
        except (ValueError, TypeError):
            return None
