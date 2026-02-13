"""
Yahoo Finance market data provider.

Wraps the yfinance library behind the MarketDataProvider interface.
This is the default (free) provider.
"""

from __future__ import annotations

import logging
from datetime import date, timedelta
from decimal import Decimal
from typing import Optional

import yfinance as yf

from apps.market_data.services.providers.base import (
    BarData,
    IndexQuote,
    MarketDataProvider,
)

logger = logging.getLogger(__name__)


class YFinanceProvider(MarketDataProvider):
    """Market data provider using the yfinance library."""

    def get_daily_bars(
        self,
        ticker: str,
        start_date: date,
        end_date: date,
    ) -> list[BarData]:
        try:
            tk = yf.Ticker(ticker)
            # yfinance end_date is exclusive, so add 1 day
            hist = tk.history(
                start=start_date.isoformat(),
                end=(end_date + timedelta(days=1)).isoformat(),
            )

            if hist is None or hist.empty:
                return []

            bars = []
            for idx, row in hist.iterrows():
                bars.append(BarData(
                    date=idx.date(),
                    open=Decimal(str(round(row["Open"], 4))),
                    high=Decimal(str(round(row["High"], 4))),
                    low=Decimal(str(round(row["Low"], 4))),
                    close=Decimal(str(round(row["Close"], 4))),
                    volume=int(row["Volume"]),
                ))
            return bars

        except Exception:
            logger.exception("Failed to fetch daily bars for %s.", ticker)
            return []

    def get_index_quotes(self, symbols: list[str]) -> list[IndexQuote]:
        INDEX_NAMES = {
            "^GSPC": "S&P 500",
            "^IXIC": "NASDAQ Composite",
            "^VIX": "VIX",
        }

        quotes = []
        for symbol in symbols:
            try:
                tk = yf.Ticker(symbol)
                hist = tk.history(period="2d")

                if hist is None or hist.empty:
                    continue

                current_price = float(hist["Close"].iloc[-1])
                prev_close = float(hist["Close"].iloc[-2]) if len(hist) >= 2 else current_price
                change = current_price - prev_close
                change_pct = (change / prev_close * 100) if prev_close != 0 else 0

                quotes.append(IndexQuote(
                    symbol=symbol,
                    name=INDEX_NAMES.get(symbol, symbol),
                    price=Decimal(str(round(current_price, 2))),
                    change=Decimal(str(round(change, 2))),
                    change_percent=Decimal(str(round(change_pct, 2))),
                ))
            except Exception:
                logger.exception("Failed to fetch index quote for %s.", symbol)

        return quotes

    def get_earnings_date(self, ticker: str) -> Optional[date]:
        try:
            tk = yf.Ticker(ticker)
            calendar = tk.get_calendar()
            if calendar is None:
                return None

            # Try multiple access patterns (yfinance API varies by version)
            if isinstance(calendar, dict):
                for key in ("Earnings Date", "earningsDate", "earnings_date"):
                    value = calendar.get(key)
                    if value is not None:
                        if isinstance(value, (list, tuple)) and value:
                            value = value[0]
                        if hasattr(value, "date"):
                            return value.date()
            return None
        except Exception:
            logger.exception("Failed to fetch earnings date for %s.", ticker)
            return None
