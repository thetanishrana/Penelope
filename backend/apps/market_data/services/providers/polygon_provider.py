"""
Polygon.io market data provider.

Uses the ``polygon-api-client`` Python package (``from polygon import RESTClient``).
Each instance is bound to a specific API key, enabling per-user rate limiting.
"""

from __future__ import annotations

import logging
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from typing import Optional

from apps.market_data.services.providers.base import (
    BarData,
    IndexQuote,
    MarketDataProvider,
)

logger = logging.getLogger(__name__)


class PolygonProvider(MarketDataProvider):
    """Market data via Polygon.io REST API."""

    # Index ticker mapping (Yahoo -> Polygon format).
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

    def __init__(self, api_key: str):
        if not api_key:
            raise ValueError("PolygonProvider requires a non-empty api_key.")
        self.api_key = api_key
        self._client = None
        self._rate_limiter = None

    @property
    def client(self):
        if self._client is None:
            try:
                from polygon import RESTClient
            except ImportError:
                from massive import RESTClient
            self._client = RESTClient(api_key=self.api_key)
        return self._client

    @property
    def rate_limiter(self):
        if self._rate_limiter is None:
            from common.rate_limiter import RateLimiter
            self._rate_limiter = RateLimiter()
        return self._rate_limiter

    def _rate_limit(self):
        """Block until a rate-limit slot is available for this API key."""
        self.rate_limiter.wait_and_acquire(self.api_key)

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
            polygon_ticker = self.INDEX_MAP.get(symbol)
            if polygon_ticker is None:
                logger.debug("No Polygon mapping for index symbol %s.", symbol)
                continue

            self._rate_limit()
            try:
                resp = self.client.get_previous_close_agg(ticker=polygon_ticker)
                if resp and resp.results:
                    result = resp.results[0]
                    close_val = getattr(result, "close", None) or getattr(result, "c", 0)
                    open_val = getattr(result, "open", None) or getattr(result, "o", 0)
                    close_price = Decimal(str(close_val))
                    open_price = Decimal(str(open_val))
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
        """Polygon free tier does not include earnings calendar."""
        logger.debug("Earnings date not available via Polygon free tier for %s.", ticker)
        return None

    # ------------------------------------------------------------------
    # Grouped daily (non-abstract, Polygon-specific)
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
            results = self.client.get_grouped_daily_aggs(
                date=target_date.isoformat(),
                locale="us",
                market_type="stocks",
            )

            if not isinstance(results, list):
                results = getattr(results, "results", None) or []

            for agg in results:
                ticker = getattr(agg, "ticker", None) or getattr(agg, "T", "")
                if not ticker:
                    continue

                bar = self._agg_to_bar(agg, ticker=ticker)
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
        """Convert a Polygon agg object to a BarData."""
        try:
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
