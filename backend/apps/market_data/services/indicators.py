"""
Technical indicator computation service.

Loads recent DailyBar history into a pandas DataFrame, computes a suite of
standard indicators using the ``ta`` library, and writes the results back
to the database via ``bulk_update``.
"""

from __future__ import annotations

import logging
import math
from decimal import Decimal, InvalidOperation
from typing import Optional

import numpy as np
import pandas as pd
import ta
from django.db.models import QuerySet

from apps.market_data.models import DailyBar, Stock

logger = logging.getLogger(__name__)

# We need at least this many bars to compute the slowest indicator (EMA-200).
MIN_BARS_REQUIRED = 50
LOOKBACK_WINDOW = 250

# DailyBar fields that carry indicator values.
INDICATOR_FIELDS = [
    "ema_9",
    "ema_20",
    "ema_50",
    "ema_200",
    "rsi_14",
    "macd_line",
    "macd_signal",
    "macd_histogram",
    "bb_upper",
    "bb_middle",
    "bb_lower",
    "atr_14",
    "volume_sma_20",
    "relative_volume",
]


class IndicatorService:
    """Compute and persist technical indicators for DailyBar records."""

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def compute_all_indicators(self, stock: Stock) -> int:
        """
        Compute every indicator for *stock* and update the corresponding
        DailyBar rows.

        Parameters
        ----------
        stock : Stock
            The stock instance whose bars should be enriched.

        Returns
        -------
        int
            Number of DailyBar rows updated.
        """
        bars_qs: QuerySet[DailyBar] = (
            DailyBar.objects.filter(stock=stock)
            .order_by("time")  # ascending
            .only("id", "time", "open", "high", "low", "close", "volume")
        )

        # Materialise the last LOOKBACK_WINDOW bars.
        total = bars_qs.count()
        if total <= LOOKBACK_WINDOW:
            bars = list(bars_qs[:LOOKBACK_WINDOW])
        else:
            bars = list(bars_qs[total - LOOKBACK_WINDOW:])

        if len(bars) < MIN_BARS_REQUIRED:
            logger.debug(
                "Skipping %s -- only %d bars available (need %d).",
                stock.ticker,
                len(bars),
                MIN_BARS_REQUIRED,
            )
            return 0

        # Build DataFrame from DailyBar instances.
        df = self._bars_to_dataframe(bars)

        # Compute all indicators, adding new columns to *df*.
        self._compute_emas(df)
        self._compute_rsi(df)
        self._compute_macd(df)
        self._compute_bollinger(df)
        self._compute_atr(df)
        self._compute_volume_indicators(df)

        # Map computed values back onto DailyBar objects.
        updated_bars = self._apply_indicators_to_bars(bars, df)

        if updated_bars:
            DailyBar.objects.bulk_update(updated_bars, INDICATOR_FIELDS, batch_size=500)
            logger.debug(
                "Updated %d indicator rows for %s.", len(updated_bars), stock.ticker
            )

        return len(updated_bars)

    def compute_indicators_batch(self, stock_ids: list[int]) -> dict:
        """
        Compute indicators for a list of stock IDs.

        Parameters
        ----------
        stock_ids : list[int]
            Primary keys of Stock rows to process.

        Returns
        -------
        dict
            ``{"processed": N, "errors": M}``
        """
        processed = 0
        errors = 0

        stocks = Stock.objects.filter(id__in=stock_ids, is_active=True)

        for stock in stocks:
            try:
                count = self.compute_all_indicators(stock)
                if count > 0:
                    processed += 1
            except Exception:
                errors += 1
                logger.exception(
                    "Failed to compute indicators for %s (id=%d).",
                    stock.ticker,
                    stock.id,
                )

        logger.info(
            "Indicator batch complete: %d processed, %d errors out of %d stocks.",
            processed,
            errors,
            len(stock_ids),
        )

        return {"processed": processed, "errors": errors}

    # ------------------------------------------------------------------
    # DataFrame construction
    # ------------------------------------------------------------------

    @staticmethod
    def _bars_to_dataframe(bars: list[DailyBar]) -> pd.DataFrame:
        """Convert a list of DailyBar instances into a pandas DataFrame."""
        records = [
            {
                "time": bar.time,
                "open": float(bar.open),
                "high": float(bar.high),
                "low": float(bar.low),
                "close": float(bar.close),
                "volume": int(bar.volume),
            }
            for bar in bars
        ]
        df = pd.DataFrame.from_records(records)
        df.set_index("time", inplace=True)
        df.sort_index(inplace=True)
        return df

    # ------------------------------------------------------------------
    # Indicator computations
    # ------------------------------------------------------------------

    @staticmethod
    def _compute_emas(df: pd.DataFrame) -> None:
        """Add EMA-9, 20, 50, 200 columns."""
        close = df["close"]
        df["ema_9"] = ta.trend.ema_indicator(close, window=9)
        df["ema_20"] = ta.trend.ema_indicator(close, window=20)
        df["ema_50"] = ta.trend.ema_indicator(close, window=50)
        df["ema_200"] = ta.trend.ema_indicator(close, window=200)

    @staticmethod
    def _compute_rsi(df: pd.DataFrame) -> None:
        """Add RSI-14 column."""
        df["rsi_14"] = ta.momentum.rsi(df["close"], window=14)

    @staticmethod
    def _compute_macd(df: pd.DataFrame) -> None:
        """Add MACD line, signal, and histogram columns."""
        close = df["close"]
        df["macd_line"] = ta.trend.macd(close, window_slow=26, window_fast=12)
        df["macd_signal"] = ta.trend.macd_signal(
            close, window_slow=26, window_fast=12, window_sign=9
        )
        df["macd_histogram"] = ta.trend.macd_diff(
            close, window_slow=26, window_fast=12, window_sign=9
        )

    @staticmethod
    def _compute_bollinger(df: pd.DataFrame) -> None:
        """Add Bollinger Band columns (20, 2)."""
        close = df["close"]
        df["bb_upper"] = ta.volatility.bollinger_hband(close, window=20, window_dev=2)
        df["bb_middle"] = ta.volatility.bollinger_mavg(close, window=20)
        df["bb_lower"] = ta.volatility.bollinger_lband(close, window=20, window_dev=2)

    @staticmethod
    def _compute_atr(df: pd.DataFrame) -> None:
        """Add ATR-14 column."""
        df["atr_14"] = ta.volatility.average_true_range(
            df["high"], df["low"], df["close"], window=14
        )

    @staticmethod
    def _compute_volume_indicators(df: pd.DataFrame) -> None:
        """Add volume SMA-20 and relative volume columns."""
        df["volume_sma_20"] = df["volume"].rolling(window=20).mean()
        df["relative_volume"] = np.where(
            df["volume_sma_20"] > 0,
            df["volume"] / df["volume_sma_20"],
            np.nan,
        )

    # ------------------------------------------------------------------
    # Write-back
    # ------------------------------------------------------------------

    def _apply_indicators_to_bars(
        self, bars: list[DailyBar], df: pd.DataFrame
    ) -> list[DailyBar]:
        """
        Map computed indicator values from *df* back onto the DailyBar
        objects in *bars*, returning only those that were actually changed.
        """
        updated: list[DailyBar] = []

        for bar in bars:
            if bar.time not in df.index:
                continue

            row = df.loc[bar.time]
            changed = False

            for field in INDICATOR_FIELDS:
                raw = row.get(field)
                new_val = self._safe_value(field, raw)
                if getattr(bar, field) != new_val:
                    setattr(bar, field, new_val)
                    changed = True

            if changed:
                updated.append(bar)

        return updated

    # ------------------------------------------------------------------
    # Value helpers
    # ------------------------------------------------------------------

    @staticmethod
    def _safe_value(field: str, value) -> Optional[Decimal | int]:
        """
        Convert a numpy/pandas value to the Python type expected by the
        DailyBar model field, returning ``None`` for NaN / infinite values.
        """
        if value is None:
            return None

        # Handle NaN / Inf produced by the ta library.
        try:
            if isinstance(value, float) and (math.isnan(value) or math.isinf(value)):
                return None
            if isinstance(value, (np.floating, np.integer)):
                if np.isnan(value) or np.isinf(value):
                    return None
        except (TypeError, ValueError):
            return None

        # volume_sma_20 is a BigIntegerField.
        if field == "volume_sma_20":
            try:
                return int(round(float(value)))
            except (ValueError, TypeError, OverflowError):
                return None

        # Everything else is a DecimalField.
        try:
            return Decimal(str(float(value))).quantize(Decimal("0.0001"))
        except (InvalidOperation, ValueError, TypeError, OverflowError):
            return None
