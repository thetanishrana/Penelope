"""
Polygon.io market data provider.

Requires a POLYGON_API_KEY environment variable.
See https://polygon.io/docs for API documentation.
"""

from __future__ import annotations

import logging
from datetime import date
from decimal import Decimal
from typing import Optional

from django.conf import settings

from apps.market_data.services.providers.base import (
    BarData,
    IndexQuote,
    MarketDataProvider,
)

logger = logging.getLogger(__name__)


class PolygonProvider(MarketDataProvider):
    """Market data provider using the Polygon.io REST API."""

    BASE_URL = "https://api.polygon.io"

    def __init__(self):
        self.api_key = getattr(settings, "POLYGON_API_KEY", "")
        if not self.api_key:
            logger.warning(
                "POLYGON_API_KEY not configured. Polygon provider will not work."
            )

    def get_daily_bars(
        self,
        ticker: str,
        start_date: date,
        end_date: date,
    ) -> list[BarData]:
        raise NotImplementedError(
            "Polygon provider not yet implemented. "
            "Set DATA_PROVIDER=yfinance to use the default provider."
        )

    def get_index_quotes(self, symbols: list[str]) -> list[IndexQuote]:
        raise NotImplementedError(
            "Polygon provider not yet implemented."
        )

    def get_earnings_date(self, ticker: str) -> Optional[date]:
        raise NotImplementedError(
            "Polygon provider not yet implemented."
        )
