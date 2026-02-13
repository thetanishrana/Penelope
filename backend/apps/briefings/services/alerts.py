"""
Alerts engine for Penelope morning briefings.

Scans all active positions and watchlists for a user and generates
prioritised alert dicts.  Priority 1 is the most critical (stop
breached); priority 5 is informational (watchlist setup triggered).
"""

from __future__ import annotations

import logging
from datetime import timedelta
from decimal import Decimal
from typing import Any

from django.utils import timezone

from apps.briefings.models import Catalyst, CatalystType
from apps.market_data.models import DailyBar
from apps.setups.models import Setup
from apps.trades.models import TradePlan, TradeStatus
from apps.watchlists.models import WatchlistItem

logger = logging.getLogger(__name__)

# Alert type constants
STOP_BREACHED = "STOP_BREACHED"
TARGET_HIT = "TARGET_HIT"
STOP_WARNING = "STOP_WARNING"
EARNINGS_ALERT = "EARNINGS_ALERT"
WATCHLIST_SETUP = "WATCHLIST_SETUP"

# Thresholds
STOP_WARNING_PCT = Decimal("3")   # within 3% of stop
EARNINGS_LOOKAHEAD_DAYS = 5       # trading days


class AlertsEngine:
    """Generates prioritised alerts for a user's active trades and watchlists."""

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    @staticmethod
    def generate_alerts(user) -> list[dict[str, Any]]:
        """
        Produce a priority-sorted list of alert dicts for *user*.

        Each dict contains:
            priority, alert_type, ticker, message, action_label,
            trade_plan_id (None for watchlist alerts)

        Returns an empty list when there is nothing to report.
        """
        alerts: list[dict[str, Any]] = []

        # ---- Trade-related alerts (priorities 1-4) --------------------
        active_trades = (
            TradePlan.objects.filter(user=user, status=TradeStatus.ACTIVE)
            .select_related("stock")
        )

        for trade in active_trades:
            try:
                _check_trade_alerts(trade, alerts)
            except Exception:
                logger.exception(
                    "Error generating alerts for trade #%d (%s).",
                    trade.pk,
                    trade.stock.ticker,
                )

        # ---- Watchlist setup alerts (priority 5) ----------------------
        try:
            _check_watchlist_setups(user, alerts)
        except Exception:
            logger.exception(
                "Error generating watchlist setup alerts for user %s.",
                user.email,
            )

        # Sort by priority ascending (most critical first).
        alerts.sort(key=lambda a: a["priority"])

        return alerts


# ------------------------------------------------------------------
# Internal helpers -- trade alerts
# ------------------------------------------------------------------


def _check_trade_alerts(
    trade: TradePlan,
    alerts: list[dict[str, Any]],
) -> None:
    """
    Inspect a single active trade for stop-breach, target-hit,
    stop-warning, and upcoming-earnings conditions.
    """
    stock = trade.stock

    latest_bar = (
        DailyBar.objects.filter(stock=stock)
        .order_by("-time")
        .first()
    )

    if latest_bar is None:
        logger.debug("No bar data for %s -- skipping alerts.", stock.ticker)
        return

    close = latest_bar.close
    stop_loss = trade.stop_loss
    target_price = trade.target_price

    # Priority 1 -- STOP BREACHED
    if close < stop_loss:
        alerts.append({
            "priority": 1,
            "alert_type": STOP_BREACHED,
            "ticker": stock.ticker,
            "message": (
                f"STOP BREACHED: {stock.ticker} closed at "
                f"${close:.2f} below your stop at ${stop_loss:.2f}"
            ),
            "action_label": "Review position",
            "trade_plan_id": trade.pk,
        })
        return  # stop breach is the most critical -- skip lower-priority alerts

    # Priority 2 -- TARGET HIT
    if close >= target_price:
        alerts.append({
            "priority": 2,
            "alert_type": TARGET_HIT,
            "ticker": stock.ticker,
            "message": (
                f"TARGET HIT: {stock.ticker} reached "
                f"${close:.2f}, your target was ${target_price:.2f}"
            ),
            "action_label": "Consider taking profits",
            "trade_plan_id": trade.pk,
        })
        return  # target hit is also conclusive -- skip lower-priority alerts

    # Priority 3 -- STOP WARNING (within 3% of stop)
    if close != 0:
        distance_pct = (close - stop_loss) / close * Decimal("100")
        if Decimal("0") < distance_pct < STOP_WARNING_PCT:
            alerts.append({
                "priority": 3,
                "alert_type": STOP_WARNING,
                "ticker": stock.ticker,
                "message": (
                    f"STOP WARNING: {stock.ticker} is "
                    f"{distance_pct:.1f}% from your stop at ${stop_loss:.2f}"
                ),
                "action_label": "Monitor closely",
                "trade_plan_id": trade.pk,
            })

    # Priority 4 -- EARNINGS ALERT (upcoming within 5 trading days)
    today = timezone.localdate()
    lookahead_end = today + timedelta(days=_calendar_days_for_trading_days(EARNINGS_LOOKAHEAD_DAYS))

    earnings_catalyst = (
        Catalyst.objects.filter(
            stock=stock,
            catalyst_type=CatalystType.EARNINGS,
            event_date__gte=today,
            event_date__lte=lookahead_end,
        )
        .order_by("event_date")
        .first()
    )

    if earnings_catalyst is not None:
        alerts.append({
            "priority": 4,
            "alert_type": EARNINGS_ALERT,
            "ticker": stock.ticker,
            "message": (
                f"EARNINGS ALERT: {stock.ticker} reports earnings "
                f"on {earnings_catalyst.event_date.strftime('%b %d, %Y')}"
            ),
            "action_label": "Review earnings strategy",
            "trade_plan_id": trade.pk,
        })


# ------------------------------------------------------------------
# Internal helpers -- watchlist alerts
# ------------------------------------------------------------------


def _check_watchlist_setups(
    user,
    alerts: list[dict[str, Any]],
) -> None:
    """
    Check whether any stocks on the user's watchlists triggered a
    setup in today's scan.
    """
    today = timezone.localdate()

    # Collect all unique stock IDs across the user's watchlists.
    watchlist_stock_ids = set(
        WatchlistItem.objects.filter(watchlist__user=user)
        .values_list("stock_id", flat=True)
    )

    if not watchlist_stock_ids:
        return

    # Find setups that fired today for any of those stocks.
    todays_setups = Setup.objects.filter(
        stock_id__in=watchlist_stock_ids,
        scan_date=today,
    ).select_related("stock")

    for setup in todays_setups:
        alerts.append({
            "priority": 5,
            "alert_type": WATCHLIST_SETUP,
            "ticker": setup.stock.ticker,
            "message": (
                f"WATCHLIST: {setup.stock.ticker} triggered a "
                f"{setup.get_setup_type_display()} setup"
            ),
            "action_label": "View setup details",
            "trade_plan_id": None,
        })


# ------------------------------------------------------------------
# Utility
# ------------------------------------------------------------------


def _calendar_days_for_trading_days(trading_days: int) -> int:
    """
    Convert a number of trading days to a conservative calendar-day
    estimate.  Weekends add ~2 calendar days per 5 trading days;
    we add a small buffer for safety.
    """
    return int(trading_days * 1.5) + 1
