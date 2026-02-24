"""
Provider factory for market data.

Creates Polygon provider instances bound to a specific API key.
No singleton caching — each call creates a fresh provider so that
per-user keys work correctly.
"""

from __future__ import annotations

import logging

from django.conf import settings

from apps.market_data.services.providers.base import MarketDataProvider

logger = logging.getLogger(__name__)


class NoAPIKeyError(Exception):
    """Raised when no Polygon API key is available."""


def get_provider(api_key: str | None = None) -> MarketDataProvider:
    """
    Return a Polygon provider with the given API key.

    Falls back to the system-level POLYGON_API_KEY setting if no key
    is provided.
    """
    key = api_key or getattr(settings, "POLYGON_API_KEY", "") or getattr(settings, "MASSIVE_API_KEY", "")
    if not key:
        raise NoAPIKeyError("No Polygon API key provided.")
    from apps.market_data.services.providers.polygon_provider import PolygonProvider
    return PolygonProvider(api_key=key)


def get_system_provider() -> MarketDataProvider:
    """
    Get a provider for scheduled / system tasks.

    Looks for the first staff user with a Polygon API key, then falls
    back to the POLYGON_API_KEY env var.
    """
    from apps.users.models import User

    key_holder = (
        User.objects.filter(polygon_api_key__isnull=False)
        .exclude(polygon_api_key="")
        .first()
    )
    if key_holder:
        logger.debug("Using Polygon key from user %s.", key_holder.email)
        from apps.market_data.services.providers.polygon_provider import PolygonProvider
        return PolygonProvider(api_key=key_holder.polygon_api_key)

    # Fallback to env var.
    key = getattr(settings, "POLYGON_API_KEY", "") or getattr(settings, "MASSIVE_API_KEY", "")
    if key:
        logger.debug("Using Polygon key from settings.")
        from apps.market_data.services.providers.polygon_provider import PolygonProvider
        return PolygonProvider(api_key=key)

    raise NoAPIKeyError(
        "No user with a Polygon API key found, and no POLYGON_API_KEY setting configured."
    )


def get_provider_for_user(user) -> MarketDataProvider:
    """
    Get a provider using a specific user's API key.

    Raises NoAPIKeyError if the user hasn't configured a key.
    """
    key = getattr(user, "polygon_api_key", None)
    if not key:
        raise NoAPIKeyError("No Polygon API key configured in your profile.")
    from apps.market_data.services.providers.polygon_provider import PolygonProvider
    return PolygonProvider(api_key=key)
