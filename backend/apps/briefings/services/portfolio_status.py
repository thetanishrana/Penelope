"""
Portfolio status service for Penelope morning briefings.

Provides a real-time snapshot of all active positions for a user,
including current PnL, distance to stop-loss and target, and a
traffic-light status colour for quick visual triage.
"""

from __future__ import annotations

import logging
from decimal import Decimal
from typing import Any

from apps.market_data.models import DailyBar
from apps.trades.models import TradePlan, TradeStatus

logger = logging.getLogger(__name__)

# A position within this percentage of its stop is flagged "yellow".
STOP_WARNING_THRESHOLD = Decimal("2")


class PortfolioStatusService:
    """Computes an at-a-glance status for every active position."""

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    @staticmethod
    def get_portfolio_status(user) -> list[dict[str, Any]]:
        """
        Build a list of position-status dicts for every ACTIVE trade plan
        belonging to *user*.

        Each dict contains:
            trade_plan_id, ticker, name, entry_price, current_price, shares,
            current_pnl, pnl_percent, stop_loss, target_price,
            distance_to_stop, distance_to_target, status_color

        Returns an empty list when the user has no active trades.
        """
        active_trades = (
            TradePlan.objects.filter(user=user, status=TradeStatus.ACTIVE)
            .select_related("stock")
        )

        if not active_trades.exists():
            logger.debug(
                "User %s has no active trades -- returning empty portfolio status.",
                user.email,
            )
            return []

        results: list[dict[str, Any]] = []

        for trade in active_trades:
            try:
                status_dict = _build_status_for_trade(trade)
                if status_dict is not None:
                    results.append(status_dict)
            except Exception:
                logger.exception(
                    "Error computing portfolio status for trade #%d (%s).",
                    trade.pk,
                    trade.stock.ticker,
                )

        return results


# ------------------------------------------------------------------
# Internal helpers
# ------------------------------------------------------------------


def _build_status_for_trade(trade: TradePlan) -> dict[str, Any] | None:
    """
    Compute PnL, distances, and status colour for a single trade.

    Returns ``None`` when the latest price data is unavailable or the
    trade has no ``actual_entry_price`` recorded.
    """
    stock = trade.stock

    # We need an actual entry price to compute PnL.
    entry_price = trade.actual_entry_price
    if entry_price is None:
        logger.warning(
            "Trade #%d (%s) is ACTIVE but has no actual_entry_price -- skipping.",
            trade.pk,
            stock.ticker,
        )
        return None

    # Fetch the most recent daily bar for this stock.
    latest_bar = (
        DailyBar.objects.filter(stock=stock)
        .order_by("-time")
        .first()
    )

    if latest_bar is None:
        logger.warning(
            "No DailyBar data for %s -- skipping trade #%d.",
            stock.ticker,
            trade.pk,
        )
        return None

    current_price = latest_bar.close
    shares = trade.shares
    stop_loss = trade.stop_loss
    target_price = trade.target_price

    # --- PnL calculations ---
    current_pnl = (current_price - entry_price) * shares
    pnl_percent = (
        (current_price - entry_price) / entry_price * Decimal("100")
        if entry_price != 0
        else Decimal("0")
    )

    # --- Distance calculations ---
    distance_to_stop = (
        (current_price - stop_loss) / current_price * Decimal("100")
        if current_price != 0
        else Decimal("0")
    )
    distance_to_target = (
        (target_price - current_price) / current_price * Decimal("100")
        if current_price != 0
        else Decimal("0")
    )

    # --- Status colour ---
    if current_price <= stop_loss:
        status_color = "red"
    elif distance_to_stop < STOP_WARNING_THRESHOLD:
        status_color = "yellow"
    else:
        status_color = "green"

    return {
        "trade_plan_id": trade.pk,
        "ticker": stock.ticker,
        "name": stock.name,
        "entry_price": float(entry_price),
        "current_price": float(current_price),
        "shares": shares,
        "current_pnl": float(current_pnl.quantize(Decimal("0.01"))),
        "pnl_percent": float(pnl_percent.quantize(Decimal("0.01"))),
        "stop_loss": float(stop_loss),
        "target_price": float(target_price),
        "distance_to_stop": float(distance_to_stop.quantize(Decimal("0.01"))),
        "distance_to_target": float(distance_to_target.quantize(Decimal("0.01"))),
        "status_color": status_color,
    }
