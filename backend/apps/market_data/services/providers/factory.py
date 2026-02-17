"""
Provider factory for market data.

Reads DATA_PROVIDER from Django settings (or environment) and
returns the appropriate provider instance.
"""

from __future__ import annotations

import logging

from django.conf import settings

from apps.market_data.services.providers.base import MarketDataProvider

logger = logging.getLogger(__name__)

_provider_instance: MarketDataProvider | None = None


def get_provider() -> MarketDataProvider:
    """
    Return a cached market data provider instance.

    The provider is determined by the DATA_PROVIDER setting:
    - "yfinance" (default): Yahoo Finance via yfinance library
    - "polygon": Polygon.io REST API
    """
    global _provider_instance

    if _provider_instance is not None:
        return _provider_instance

    provider_name = getattr(settings, "DATA_PROVIDER", "yfinance").lower()

    if provider_name in ("polygon", "massive"):
        from apps.market_data.services.providers.polygon_provider import PolygonProvider
        _provider_instance = PolygonProvider()
    else:
        from apps.market_data.services.providers.yfinance_provider import YFinanceProvider
        _provider_instance = YFinanceProvider()

    logger.info("Initialized market data provider: %s", provider_name)
    return _provider_instance


def reset_provider() -> None:
    """Reset the cached provider (useful for testing)."""
    global _provider_instance
    _provider_instance = None
