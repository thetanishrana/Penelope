"""
Abstract base class for market data providers.

All concrete providers (yfinance, Polygon, Alpaca) must implement
this interface so that the application can swap providers via
configuration.
"""

from __future__ import annotations

import abc
from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from typing import Optional


@dataclass
class BarData:
    """Normalized daily OHLCV bar from any provider."""
    date: date
    open: Decimal
    high: Decimal
    low: Decimal
    close: Decimal
    volume: int
    ticker: str = ""


@dataclass
class IndexQuote:
    """Current market index quote."""
    symbol: str
    name: str
    price: Decimal
    change: Decimal
    change_percent: Decimal


class MarketDataProvider(abc.ABC):
    """Interface that all market data providers must implement."""

    @abc.abstractmethod
    def get_daily_bars(
        self,
        ticker: str,
        start_date: date,
        end_date: date,
    ) -> list[BarData]:
        """Fetch daily OHLCV bars for a ticker within a date range."""
        ...

    @abc.abstractmethod
    def get_index_quotes(self, symbols: list[str]) -> list[IndexQuote]:
        """Fetch current quotes for market indices."""
        ...

    @abc.abstractmethod
    def get_earnings_date(self, ticker: str) -> Optional[date]:
        """Fetch the next earnings date for a ticker, if available."""
        ...
