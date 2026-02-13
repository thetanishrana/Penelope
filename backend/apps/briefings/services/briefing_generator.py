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
from datetime import date
from decimal import Decimal
from typing import Any

import yfinance as yf
from django.core.cache import cache
from django.utils import timezone

from apps.briefings.services.alerts import AlertsEngine, WATCHLIST_SETUP
from apps.briefings.services.catalyst_tracker import CatalystTrackerService
from apps.briefings.services.portfolio_status import PortfolioStatusService
from apps.briefings.services.weekly_performance import WeeklyPerformanceService
from apps.setups.models import Setup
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

        Returns a dict with keys:
            ``generated_at``, ``market_overview``, ``portfolio_status``,
            ``action_items``, ``top_setups``, ``watchlist_alerts``,
            ``upcoming_catalysts``
        """
        today = timezone.localdate()

        # 1. Market overview
        market_overview = _build_market_overview()

        # 2. Portfolio status
        portfolio_status = PortfolioStatusService.get_portfolio_status(user)

        # 3. Action-item alerts (all types)
        action_items = AlertsEngine.generate_alerts(user)

        # 4. Top setups from today's scan
        top_setups = _get_top_setups(today)

        # 5. Watchlist alerts (subset of action_items)
        watchlist_alerts = [
            a for a in action_items if a["alert_type"] == WATCHLIST_SETUP
        ]

        # 6. Upcoming catalysts -- scoped to user's active trades and watchlists
        relevant_stock_ids = _get_user_relevant_stock_ids(user)
        upcoming_catalysts = CatalystTrackerService.get_upcoming_catalysts(
            days=5,
            stock_ids=relevant_stock_ids if relevant_stock_ids else None,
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
            "catalysts": upcoming_catalysts,
            "weekly_performance": weekly_performance,
        }

        logger.info(
            "Generated briefing for %s: %d positions, %d alerts, "
            "%d setups, %d catalysts.",
            user.email,
            len(portfolio_status),
            len(action_items),
            len(top_setups),
            len(upcoming_catalysts),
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

        cached = cache.get(cache_key)
        if cached is not None:
            logger.debug("Cache hit for briefing key %s.", cache_key)
            return cached

        logger.debug("Cache miss for briefing key %s -- generating.", cache_key)
        briefing = BriefingGeneratorService.generate_briefing(user)

        try:
            cache.set(cache_key, briefing, timeout=BRIEFING_CACHE_TTL)
        except Exception:
            logger.exception("Failed to cache briefing for key %s.", cache_key)

        return briefing


# ------------------------------------------------------------------
# Market overview
# ------------------------------------------------------------------


def _build_market_overview() -> dict[str, Any]:
    """
    Fetch current price and daily change for the major indices from
    yfinance.  Determine overall market sentiment.
    """
    indices: dict[str, dict[str, Any]] = {}

    for label, symbol in MARKET_INDICES.items():
        indices[label] = _fetch_index_data(symbol)

    # Determine sentiment from S&P 500 and NASDAQ changes.
    sp500_change = indices.get("sp500", {}).get("daily_change_percent", 0)
    nasdaq_change = indices.get("nasdaq", {}).get("daily_change_percent", 0)

    if sp500_change > 0 and nasdaq_change > 0:
        sentiment = "bullish"
    elif sp500_change < 0 and nasdaq_change < 0:
        sentiment = "bearish"
    else:
        sentiment = "mixed"

    return {
        "indices": indices,
        "sentiment": sentiment,
    }


def _fetch_index_data(symbol: str) -> dict[str, Any]:
    """
    Fetch the latest price data for a single market index ticker.

    Returns a dict with ``current_price``, ``daily_change``,
    ``daily_change_percent``.  If the fetch fails all values are
    ``None``.
    """
    try:
        ticker = yf.Ticker(symbol)
        hist = ticker.history(period="2d")

        if hist is None or hist.empty or len(hist) < 1:
            logger.warning("No history data for %s.", symbol)
            return _empty_index_data()

        current_price = float(hist["Close"].iloc[-1])

        if len(hist) >= 2:
            prev_close = float(hist["Close"].iloc[-2])
            daily_change = current_price - prev_close
            daily_change_pct = (
                (daily_change / prev_close) * 100 if prev_close != 0 else 0
            )
        else:
            # Only one bar available -- cannot compute change.
            daily_change = 0.0
            daily_change_pct = 0.0

        return {
            "current_price": round(current_price, 2),
            "daily_change": round(daily_change, 2),
            "daily_change_percent": round(daily_change_pct, 2),
        }

    except Exception:
        logger.exception("Failed to fetch index data for %s.", symbol)
        return _empty_index_data()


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
    descending composite score.
    """
    setups = (
        Setup.objects.filter(scan_date=today)
        .select_related("stock")
        .order_by("-composite_score")[:limit]
    )

    results: list[dict[str, Any]] = []
    for setup in setups:
        results.append({
            "id": setup.pk,
            "ticker": setup.stock.ticker,
            "name": setup.stock.name,
            "setup_type": setup.setup_type,
            "setup_type_display": setup.get_setup_type_display(),
            "composite_score": float(setup.composite_score),
            "confidence_score": float(setup.confidence_score),
            "risk_reward_ratio": float(setup.risk_reward_ratio),
            "suggested_entry": float(setup.suggested_entry),
            "suggested_stop": float(setup.suggested_stop),
            "suggested_target": float(setup.suggested_target),
            "explanation": setup.explanation,
        })

    return results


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
