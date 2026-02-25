"""
Briefing generator service for Penelope.

Orchestrates every component of the morning briefing -- market
overview, portfolio status, action-item alerts, top setups, watchlist
signals, and upcoming catalysts -- into a single JSON-serialisable
dict.  Results are cached in Redis with a 4-hour TTL so that repeated
requests during the morning session are fast.
"""

from __future__ import annotations

import logging
from datetime import date, timedelta
from decimal import Decimal
from typing import Any

from django.core.cache import cache, caches
from django.db.models import Sum
from django.utils import timezone

from apps.briefings.models import Catalyst
from apps.briefings.services.alerts import (
    AlertsEngine,
    STOP_BREACHED,
    TARGET_HIT,
    STOP_WARNING,
    EARNINGS_ALERT,
    WATCHLIST_SETUP,
)
from apps.briefings.services.portfolio_status import PortfolioStatusService
from apps.briefings.services.weekly_performance import WeeklyPerformanceService
from apps.market_data.models import Stock
from apps.setups.models import Setup
from apps.setups.serializers import SetupDetailSerializer
from apps.trades.models import TradePlan, TradeStatus
from apps.watchlists.models import WatchlistItem

logger = logging.getLogger(__name__)

# Redis cache TTL for a generated briefing (4 hours in seconds).
BRIEFING_CACHE_TTL = 4 * 60 * 60

# Market indices to include in the overview section.
MARKET_INDICES = {
    "sp500": "^GSPC",
    "nasdaq": "^IXIC",
    "vix": "^VIX",
}


class BriefingGeneratorService:
    """Builds and caches the full morning briefing for a user."""

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    @staticmethod
    def generate_briefing(user) -> dict[str, Any]:
        """
        Produce the complete morning briefing for *user*.

        Returns a dict whose shape matches the frontend ``Briefing``
        TypeScript interface.
        """
        today = timezone.localdate()

        # 1. Market overview (add flat vix for frontend)
        market_overview = _build_market_overview()

        # 2. Portfolio status -- aggregate positions into summary dict
        positions = PortfolioStatusService.get_portfolio_status(user)
        portfolio_status = _build_portfolio_summary(user, positions)

        # 3. Action-item alerts -- transform field names and priority format
        raw_alerts = AlertsEngine.generate_alerts(user)
        action_items = _transform_alerts(raw_alerts)

        # 4. Top setups from today's scan (nested stock via serializer)
        top_setups = _get_top_setups(today)

        # 5. Watchlist alerts -- build with nested stock objects
        watchlist_alerts = _build_watchlist_alerts(raw_alerts)

        # 6. Upcoming catalysts -- nested stock objects
        relevant_stock_ids = _get_user_relevant_stock_ids(user)
        catalysts = _get_upcoming_catalysts(
            relevant_stock_ids if relevant_stock_ids else None,
            days=5,
        )

        # 7. Weekly performance summary
        weekly_performance = WeeklyPerformanceService.get_weekly_summary(user)

        briefing = {
            "generated_at": timezone.now().isoformat(),
            "market_overview": market_overview,
            "portfolio_status": portfolio_status,
            "action_items": action_items,
            "top_setups": top_setups,
            "watchlist_alerts": watchlist_alerts,
            "catalysts": catalysts,
            "weekly_performance": weekly_performance,
        }

        logger.info(
            "Generated briefing for %s: %d positions, %d alerts, "
            "%d setups, %d catalysts.",
            user.email,
            len(positions),
            len(action_items),
            len(top_setups),
            len(catalysts),
        )

        return briefing

    @staticmethod
    def get_cached_briefing(user) -> dict[str, Any]:
        """
        Return a cached briefing for *user* if one exists; otherwise
        generate, cache (4-hour TTL), and return it.
        """
        today = timezone.localdate()
        cache_key = f"briefing:{user.id}:{today.isoformat()}"

        briefing_cache = caches["briefings"]
        try:
            cached = briefing_cache.get(cache_key)
        except Exception:
            logger.exception("Cache GET failed for key %s, generating fresh.", cache_key)
            cached = None
        if cached is not None:
            logger.debug("Cache hit for briefing key %s.", cache_key)
            return cached

        logger.debug("Cache miss for briefing key %s -- generating.", cache_key)
        briefing = BriefingGeneratorService.generate_briefing(user)

        try:
            briefing_cache.set(cache_key, briefing, timeout=BRIEFING_CACHE_TTL)
        except Exception:
            logger.exception("Failed to cache briefing for key %s.", cache_key)

        return briefing


# ------------------------------------------------------------------
# Market overview
# ------------------------------------------------------------------


def _build_market_overview() -> dict[str, Any]:
    """
    Build market overview from the cached market indices data
    (warmed by the ``warm_market_indices_cache`` Celery task).

    Falls back to a live provider call if the cache is empty.
    """
    indices: dict[str, dict[str, Any]] = {}

    # Try cached data first (warmed every 4 minutes by Celery).
    cached = cache.get("market_indices_data") or cache.get("market_indices_stale")

    if cached:
        # cached is a list of dicts with symbol, name, price, change, change_percent.
        by_symbol = {item["symbol"]: item for item in cached}
        for label, symbol in MARKET_INDICES.items():
            item = by_symbol.get(symbol)
            if item:
                indices[label] = {
                    "current_price": float(item.get("price") or 0),
                    "daily_change": float(item.get("change") or 0),
                    "daily_change_percent": float(item.get("change_percent") or 0),
                }
            else:
                indices[label] = _empty_index_data()
    else:
        # Cache miss — try live fetch via provider.
        indices = _fetch_indices_live()

    # Determine sentiment from S&P 500 and NASDAQ changes.
    sp500_change = indices.get("sp500", {}).get("daily_change_percent") or 0
    nasdaq_change = indices.get("nasdaq", {}).get("daily_change_percent") or 0

    if sp500_change > 0 and nasdaq_change > 0:
        sentiment = "bullish"
    elif sp500_change < 0 and nasdaq_change < 0:
        sentiment = "bearish"
    else:
        sentiment = "mixed"

    return {
        "indices": indices,
        "sentiment": sentiment,
        "vix": (indices.get("vix") or {}).get("current_price") or 0,
    }


def _fetch_indices_live() -> dict[str, dict[str, Any]]:
    """
    Live-fetch index data via the system provider.  Used as a fallback
    when the Redis cache is cold.
    """
    indices: dict[str, dict[str, Any]] = {}
    try:
        from apps.market_data.services.providers.factory import get_system_provider
        provider = get_system_provider()
        quotes = provider.get_index_quotes(list(MARKET_INDICES.values()))

        by_symbol = {q.symbol: q for q in quotes}
        for label, symbol in MARKET_INDICES.items():
            q = by_symbol.get(symbol)
            if q:
                indices[label] = {
                    "current_price": float(q.price),
                    "daily_change": float(q.change),
                    "daily_change_percent": float(q.change_percent),
                }
            else:
                indices[label] = _empty_index_data()
    except Exception:
        logger.exception("Failed to fetch live index data for briefing.")
        for label in MARKET_INDICES:
            indices[label] = _empty_index_data()
    return indices


def _empty_index_data() -> dict[str, Any]:
    """Placeholder when index data is unavailable."""
    return {
        "current_price": None,
        "daily_change": None,
        "daily_change_percent": None,
    }


# ------------------------------------------------------------------
# Top setups
# ------------------------------------------------------------------


def _get_top_setups(today: date, limit: int = 5) -> list[dict[str, Any]]:
    """
    Return the top *limit* setups from today's scan, ordered by
    descending composite score.  Uses ``SetupDetailSerializer`` to
    produce the nested ``stock`` object the frontend expects.
    """
    setups_qs = (
        Setup.objects.filter(scan_date=today)
        .select_related("stock")
        .order_by("-composite_score")[:limit]
    )
    return SetupDetailSerializer(setups_qs, many=True).data


# ------------------------------------------------------------------
# User-relevant stocks
# ------------------------------------------------------------------


def _get_user_relevant_stock_ids(user) -> list[int]:
    """
    Collect the stock IDs that the user cares about -- those in active
    trade plans plus those on any of the user's watchlists.
    """
    active_trade_stock_ids = set(
        TradePlan.objects.filter(user=user, status=TradeStatus.ACTIVE)
        .values_list("stock_id", flat=True)
    )

    watchlist_stock_ids = set(
        WatchlistItem.objects.filter(watchlist__user=user)
        .values_list("stock_id", flat=True)
    )

    combined = active_trade_stock_ids | watchlist_stock_ids
    return list(combined)


# ------------------------------------------------------------------
# Portfolio status adapter
# ------------------------------------------------------------------


def _build_portfolio_summary(user, positions: list[dict[str, Any]]) -> dict[str, Any]:
    """
    Aggregate a list of position dicts from ``PortfolioStatusService``
    into the summary shape the frontend ``PortfolioStatus`` type expects.
    """
    total_value = sum(
        p["current_price"] * p["shares"] for p in positions
    )
    daily_pnl = sum(p["current_pnl"] for p in positions)
    total_invested = sum(
        p["entry_price"] * p["shares"] for p in positions
    )
    daily_pnl_percent = (
        (daily_pnl / total_invested * 100) if total_invested else 0.0
    )

    # Available risk = account risk budget minus risk already committed.
    active_risk = (
        TradePlan.objects.filter(user=user, status=TradeStatus.ACTIVE)
        .aggregate(total=Sum("risk_amount"))["total"]
    ) or Decimal("0")
    risk_budget = user.account_size * user.default_risk_percent / Decimal("100")
    available_risk = float(risk_budget - active_risk)

    return {
        "total_value": float(round(total_value, 2)),
        "daily_pnl": float(round(daily_pnl, 2)),
        "daily_pnl_percent": float(round(daily_pnl_percent, 2)),
        "open_positions": len(positions),
        "available_risk": float(round(available_risk, 2)),
    }


# ------------------------------------------------------------------
# Action items adapter
# ------------------------------------------------------------------

# Map backend numeric priority to frontend string priority.
_PRIORITY_MAP: dict[int, str] = {
    1: "high",
    2: "high",
    3: "medium",
    4: "medium",
    5: "low",
}

# Map backend alert_type constants to frontend type strings.
_ALERT_TYPE_MAP: dict[str, str] = {
    STOP_BREACHED: "stop_breach",
    TARGET_HIT: "target_hit",
    STOP_WARNING: "warning",
    EARNINGS_ALERT: "catalyst",
    WATCHLIST_SETUP: "watchlist",
}


def _transform_alerts(raw_alerts: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """
    Transform backend alert dicts into the ``ActionItem`` shape the
    frontend expects: ``{type, priority, message, ticker}``.
    """
    return [
        {
            "type": _ALERT_TYPE_MAP.get(a["alert_type"], a["alert_type"]),
            "priority": _PRIORITY_MAP.get(a["priority"], "low"),
            "message": a["message"],
            "ticker": a.get("ticker"),
        }
        for a in raw_alerts
    ]


# ------------------------------------------------------------------
# Watchlist alerts adapter
# ------------------------------------------------------------------


def _build_watchlist_alerts(raw_alerts: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """
    Extract watchlist alerts from the raw alert list and build the
    ``WatchlistAlert`` shape with a nested ``stock`` object.
    """
    watchlist_raw = [a for a in raw_alerts if a["alert_type"] == WATCHLIST_SETUP]
    if not watchlist_raw:
        return []

    tickers = [a["ticker"] for a in watchlist_raw if a.get("ticker")]
    stocks_by_ticker = {
        s.ticker: s for s in Stock.objects.filter(ticker__in=tickers)
    }

    results: list[dict[str, Any]] = []
    for alert in watchlist_raw:
        ticker = alert.get("ticker")
        if ticker and ticker in stocks_by_ticker:
            results.append({
                "stock": _stock_to_dict(stocks_by_ticker[ticker]),
                "alert_type": alert["alert_type"],
                "message": alert["message"],
            })
    return results


# ------------------------------------------------------------------
# Catalysts adapter
# ------------------------------------------------------------------


def _get_upcoming_catalysts(
    stock_ids: list[int] | None,
    days: int = 5,
) -> list[dict[str, Any]]:
    """
    Return upcoming catalysts with a nested ``stock`` object matching
    the frontend ``Catalyst`` type.
    """
    today = timezone.localdate()
    lookahead_end = today + timedelta(days=int(days * 1.5) + 1)

    queryset = Catalyst.objects.filter(
        event_date__gte=today,
        event_date__lte=lookahead_end,
    ).select_related("stock")

    if stock_ids:
        queryset = queryset.filter(stock_id__in=stock_ids)

    return [
        {
            "id": c.pk,
            "stock": _stock_to_dict(c.stock) if c.stock else None,
            "catalyst_type": c.catalyst_type,
            "event_date": c.event_date.isoformat(),
            "description": c.description,
        }
        for c in queryset.order_by("event_date")
    ]


# ------------------------------------------------------------------
# Shared helpers
# ------------------------------------------------------------------


def _stock_to_dict(stock: Stock) -> dict[str, Any]:
    """
    Serialise a ``Stock`` instance into the dict shape matching the
    frontend ``Stock`` TypeScript interface.
    """
    return {
        "id": stock.pk,
        "ticker": stock.ticker,
        "name": stock.name,
        "exchange": stock.exchange,
        "sector": stock.sector or "",
        "industry": stock.industry or "",
        "market_cap": float(stock.market_cap) if stock.market_cap else 0,
        "is_active": stock.is_active,
    }
