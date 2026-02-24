"""
Catalyst tracker service for Penelope.

Fetches upcoming earnings dates from Yahoo Finance and persists them
as ``Catalyst`` records.  Also provides a query method for retrieving
catalysts within an N-day lookahead window.
"""

from __future__ import annotations

import logging
import time
from datetime import date, timedelta
from typing import Any, Optional

from django.utils import timezone

from apps.briefings.models import Catalyst, CatalystType
from apps.market_data.models import Stock
from apps.trades.models import TradePlan, TradeStatus

logger = logging.getLogger(__name__)

# Rate-limit settings for yfinance calls.
BATCH_SIZE = 20
INTER_BATCH_DELAY = 1.5  # seconds


class CatalystTrackerService:
    """Fetches and stores earnings calendar data; queries upcoming catalysts."""

    # ------------------------------------------------------------------
    # Public API -- fetching
    # ------------------------------------------------------------------

    @staticmethod
    def fetch_earnings_dates(stock_ids: Optional[list[int]] = None) -> dict[str, Any]:
        """
        Fetch earnings dates from Yahoo Finance and upsert ``Catalyst``
        records with ``catalyst_type=EARNINGS``.

        Parameters
        ----------
        stock_ids : list[int], optional
            Primary keys of stocks to process.  When ``None``, all
            stocks that appear in at least one ACTIVE trade plan are
            processed.

        Returns
        -------
        dict
            Summary with keys ``fetched``, ``updated``, ``errors``.
        """
        if stock_ids is not None:
            stocks = list(Stock.objects.filter(pk__in=stock_ids, is_active=True))
        else:
            # Default: all stocks with at least one active trade.
            active_stock_ids = (
                TradePlan.objects.filter(status=TradeStatus.ACTIVE)
                .values_list("stock_id", flat=True)
                .distinct()
            )
            stocks = list(Stock.objects.filter(pk__in=active_stock_ids, is_active=True))

        if not stocks:
            logger.info("No stocks to fetch earnings for.")
            return {"fetched": 0, "updated": 0, "errors": 0}

        logger.info("Fetching earnings dates for %d stocks.", len(stocks))

        total_fetched = 0
        total_updated = 0
        total_errors = 0

        for batch_start in range(0, len(stocks), BATCH_SIZE):
            batch = stocks[batch_start : batch_start + BATCH_SIZE]

            for stock in batch:
                try:
                    updated = _fetch_and_save_earnings(stock)
                    total_fetched += 1
                    if updated:
                        total_updated += 1
                except Exception:
                    total_errors += 1
                    logger.exception(
                        "Failed to fetch earnings for %s.", stock.ticker,
                    )

            # Delay between batches to avoid yfinance rate limits.
            if batch_start + BATCH_SIZE < len(stocks):
                time.sleep(INTER_BATCH_DELAY)

        logger.info(
            "Earnings fetch complete: fetched=%d, updated=%d, errors=%d.",
            total_fetched,
            total_updated,
            total_errors,
        )

        return {
            "fetched": total_fetched,
            "updated": total_updated,
            "errors": total_errors,
        }

    # ------------------------------------------------------------------
    # Public API -- querying
    # ------------------------------------------------------------------

    @staticmethod
    def get_upcoming_catalysts(
        days: int = 5,
        stock_ids: Optional[list[int]] = None,
    ) -> list[dict[str, Any]]:
        """
        Return catalysts occurring within the next *days* trading days.

        Parameters
        ----------
        days : int
            Number of trading days to look ahead.
        stock_ids : list[int], optional
            When provided, only catalysts for these stocks are returned.

        Returns
        -------
        list[dict]
            Each dict contains: ``id``, ``ticker``, ``name``,
            ``catalyst_type``, ``event_date``, ``description``,
            ``days_until``.  Sorted by ``event_date`` ascending.
        """
        today = timezone.localdate()
        # Convert trading days to calendar days with a buffer for weekends.
        lookahead_end = today + timedelta(days=_calendar_days_for_trading_days(days))

        queryset = Catalyst.objects.filter(
            event_date__gte=today,
            event_date__lte=lookahead_end,
        ).select_related("stock")

        if stock_ids is not None:
            queryset = queryset.filter(stock_id__in=stock_ids)

        queryset = queryset.order_by("event_date")

        results: list[dict[str, Any]] = []
        for catalyst in queryset:
            days_until = (catalyst.event_date - today).days

            ticker = catalyst.stock.ticker if catalyst.stock else "MARKET"
            name = catalyst.stock.name if catalyst.stock else "Market Event"

            results.append({
                "id": catalyst.pk,
                "ticker": ticker,
                "name": name,
                "catalyst_type": catalyst.catalyst_type,
                "event_date": catalyst.event_date.isoformat(),
                "description": catalyst.description,
                "days_until": days_until,
            })

        return results


# ------------------------------------------------------------------
# Internal helpers
# ------------------------------------------------------------------


def _fetch_and_save_earnings(stock: Stock) -> bool:
    """
    Fetch earnings calendar for a single stock via yfinance and
    create or update the corresponding ``Catalyst`` record.

    Returns ``True`` if a catalyst was created or updated, ``False``
    if no earnings data was available.
    """
    import yfinance as yf  # Only remaining yfinance usage — earnings calendar.
    ticker_obj = yf.Ticker(stock.ticker)

    try:
        calendar = ticker_obj.get_calendar()
    except Exception:
        logger.debug(
            "yfinance .get_calendar() failed for %s.", stock.ticker,
        )
        return False

    if calendar is None:
        return False

    # yfinance returns the calendar in different formats depending on
    # version and ticker availability.  We try multiple access patterns.
    earnings_date = _extract_earnings_date(calendar, stock.ticker)

    if earnings_date is None:
        logger.debug("No earnings date found for %s.", stock.ticker)
        return False

    # Only store future or very recent earnings dates (within last 7 days).
    today = timezone.localdate()
    if earnings_date < today - timedelta(days=7):
        logger.debug(
            "Earnings date for %s (%s) is too far in the past -- skipping.",
            stock.ticker,
            earnings_date,
        )
        return False

    description = f"{stock.name} ({stock.ticker}) earnings report"

    _, created = Catalyst.objects.update_or_create(
        stock=stock,
        catalyst_type=CatalystType.EARNINGS,
        event_date=earnings_date,
        defaults={"description": description},
    )

    if created:
        logger.info(
            "Created EARNINGS catalyst for %s on %s.",
            stock.ticker,
            earnings_date,
        )
    else:
        logger.debug(
            "Updated EARNINGS catalyst for %s on %s.",
            stock.ticker,
            earnings_date,
        )

    return True


def _extract_earnings_date(calendar: Any, ticker: str) -> date | None:
    """
    Try to pull the next earnings date from the object returned by
    ``yf.Ticker(...).get_calendar()``.

    The yfinance API has returned different structures across versions:
    - A dict with key ``"Earnings Date"`` containing a list of Timestamps
    - A DataFrame with ``"Earnings Date"`` as a column or row
    - A dict with key ``"earningsDate"`` (camelCase variant)

    We handle all known variants gracefully.
    """
    import pandas as pd

    # --- Dict-like access ---
    if isinstance(calendar, dict):
        for key in ("Earnings Date", "earningsDate", "earnings_date"):
            value = calendar.get(key)
            if value is None:
                continue
            return _parse_date_value(value)

    # --- DataFrame access ---
    if isinstance(calendar, pd.DataFrame):
        for key in ("Earnings Date", "earningsDate"):
            if key in calendar.columns:
                series = calendar[key].dropna()
                if not series.empty:
                    return _parse_date_value(series.iloc[0])
            if key in calendar.index:
                value = calendar.loc[key]
                if isinstance(value, pd.Series):
                    value = value.dropna()
                    if not value.empty:
                        return _parse_date_value(value.iloc[0])
                else:
                    return _parse_date_value(value)

    logger.debug(
        "Unrecognised calendar structure for %s: type=%s.",
        ticker,
        type(calendar).__name__,
    )
    return None


def _parse_date_value(value: Any) -> date | None:
    """Convert a scalar or list of datetime-like values to a ``date``."""
    import pandas as pd

    # If it is a list / array, take the first element.
    if isinstance(value, (list, tuple)):
        if not value:
            return None
        value = value[0]

    if isinstance(value, pd.Series):
        if value.empty:
            return None
        value = value.iloc[0]

    # Timestamp / datetime / date conversion.
    if isinstance(value, pd.Timestamp):
        return value.date()
    if isinstance(value, date):
        return value
    if hasattr(value, "date"):
        return value.date()

    # String fallback.
    try:
        return pd.Timestamp(str(value)).date()
    except Exception:
        return None


def _calendar_days_for_trading_days(trading_days: int) -> int:
    """
    Conservative calendar-day estimate for N trading days, accounting
    for weekends.
    """
    return int(trading_days * 1.5) + 1
