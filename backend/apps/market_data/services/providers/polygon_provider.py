"""
Massive.com (formerly Polygon.io) market data provider.

Uses the ``massive`` Python client (pip install massive) which provides
identical endpoints and response formats to the old polygon-api-client.
Requires a MASSIVE_API_KEY (or POLYGON_API_KEY) environment variable.
"""

from __future__ import annotations

import logging
import time
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from typing import Optional

from django.conf import settings

from apps.market_data.services.providers.base import (
    BarData,
    IndexQuote,
    MarketDataProvider,
)

logger = logging.getLogger(__name__)


class PolygonProvider(MarketDataProvider):
    """Market data via Massive.com (formerly Polygon.io) REST API."""

    # Free-tier rate limit: 5 calls/minute.
    CALLS_PER_MINUTE = 5
    MIN_INTERVAL = 60.0 / CALLS_PER_MINUTE  # 12 seconds

    # Massive index ticker mapping.
    INDEX_MAP = {
        "^GSPC": "I:SPX",
        "^IXIC": "I:COMP",
        "^VIX": "I:VIX",
    }
    INDEX_NAMES = {
        "^GSPC": "S&P 500",
        "^IXIC": "NASDAQ Composite",
        "^VIX": "VIX",
    }

    def __init__(self):
        self.api_key = getattr(settings, "MASSIVE_API_KEY", "") or getattr(settings, "POLYGON_API_KEY", "")
        self._client = None
        self._last_call_time = 0.0

        if not self.api_key:
            logger.warning("MASSIVE_API_KEY not configured. Massive provider will not work.")

    @property
    def client(self):
        if self._client is None:
            from massive import RESTClient

            self._client = RESTClient(api_key=self.api_key)
        return self._client

    def _rate_limit(self):
        """Enforce minimum interval between API calls."""
        elapsed = time.time() - self._last_call_time
        if elapsed < self.MIN_INTERVAL:
            time.sleep(self.MIN_INTERVAL - elapsed)
        self._last_call_time = time.time()

    # ------------------------------------------------------------------
    # Abstract interface
    # ------------------------------------------------------------------

    def get_daily_bars(
        self,
        ticker: str,
        start_date: date,
        end_date: date,
    ) -> list[BarData]:
        """Fetch daily OHLCV bars for a single ticker."""
        self._rate_limit()

        bars: list[BarData] = []
        try:
            aggs = self.client.list_aggs(
                ticker=ticker,
                multiplier=1,
                timespan="day",
                from_=start_date.isoformat(),
                to=end_date.isoformat(),
                limit=50000,
            )

            for agg in aggs:
                bar = self._agg_to_bar(agg, ticker=ticker)
                if bar is not None:
                    bars.append(bar)

        except Exception:
            logger.exception("Failed to fetch daily bars for %s.", ticker)
            raise

        logger.debug("Fetched %d bars for %s (%s to %s).", len(bars), ticker, start_date, end_date)
        return bars

    def get_index_quotes(self, symbols: list[str]) -> list[IndexQuote]:
        """Fetch previous-close data for market indices."""
        quotes: list[IndexQuote] = []

        for symbol in symbols:
            massive_ticker = self.INDEX_MAP.get(symbol)
            if massive_ticker is None:
                logger.debug("No Massive mapping for index symbol %s.", symbol)
                continue

            self._rate_limit()
            try:
                resp = self.client.get_previous_close_agg(ticker=massive_ticker)
                if resp and resp.results:
                    result = resp.results[0]
                    close_price = Decimal(str(result.get("c", 0)))
                    open_price = Decimal(str(result.get("o", 0)))
                    change = close_price - open_price
                    change_pct = (change / open_price * 100) if open_price else Decimal("0")

                    quotes.append(
                        IndexQuote(
                            symbol=symbol,
                            name=self.INDEX_NAMES.get(symbol, symbol),
                            price=close_price.quantize(Decimal("0.01")),
                            change=change.quantize(Decimal("0.01")),
                            change_percent=change_pct.quantize(Decimal("0.01")),
                        )
                    )
            except Exception:
                logger.exception("Failed to fetch index quote for %s.", symbol)

        return quotes

    def get_earnings_date(self, ticker: str) -> Optional[date]:
        """Massive free tier does not include earnings calendar."""
        logger.debug("Earnings date not available via Massive free tier for %s.", ticker)
        return None

    # ------------------------------------------------------------------
    # Grouped daily (non-abstract, Polygon/Massive-specific)
    # ------------------------------------------------------------------

    def get_grouped_daily_bars(self, target_date: date) -> list[BarData]:
        """
        Fetch ALL US stock bars for a single date in one API call.

        Uses the grouped daily endpoint which returns every traded ticker
        for the requested date.
        """
        self._rate_limit()

        bars: list[BarData] = []
        try:
            resp = self.client.get_grouped_daily_aggs(
                date=target_date.isoformat(),
                locale="us",
                market_type="stocks",
            )

            results = getattr(resp, "results", None) or []
            for result in results:
                ticker = result.get("T", "")
                if not ticker:
                    continue

                bar = self._grouped_result_to_bar(result, target_date)
                if bar is not None:
                    bars.append(bar)

        except Exception:
            logger.exception("Failed to fetch grouped daily bars for %s.", target_date)
            raise

        logger.info("Grouped daily fetch for %s: %d bars.", target_date, len(bars))
        return bars

    # ------------------------------------------------------------------
    # Conversion helpers
    # ------------------------------------------------------------------

    @staticmethod
    def _agg_to_bar(agg, ticker: str = "") -> Optional[BarData]:
        """Convert a Massive agg object to a BarData."""
        try:
            # Timestamp is in milliseconds.
            ts_ms = getattr(agg, "timestamp", None) or getattr(agg, "t", None)
            if ts_ms is None:
                return None
            bar_date = datetime.utcfromtimestamp(ts_ms / 1000).date()

            return BarData(
                date=bar_date,
                open=Decimal(str(agg.open)).quantize(Decimal("0.0001")),
                high=Decimal(str(agg.high)).quantize(Decimal("0.0001")),
                low=Decimal(str(agg.low)).quantize(Decimal("0.0001")),
                close=Decimal(str(agg.close)).quantize(Decimal("0.0001")),
                volume=int(agg.volume),
                ticker=ticker,
            )
        except (InvalidOperation, ValueError, TypeError, AttributeError):
            return None

    @staticmethod
    def _grouped_result_to_bar(result: dict, target_date: date) -> Optional[BarData]:
        """Convert a grouped daily result dict to a BarData."""
        try:
            return BarData(
                date=target_date,
                open=Decimal(str(result["o"])).quantize(Decimal("0.0001")),
                high=Decimal(str(result["h"])).quantize(Decimal("0.0001")),
                low=Decimal(str(result["l"])).quantize(Decimal("0.0001")),
                close=Decimal(str(result["c"])).quantize(Decimal("0.0001")),
                volume=int(result["v"]),
                ticker=result["T"],
            )
        except (InvalidOperation, ValueError, TypeError, KeyError):
            return None
