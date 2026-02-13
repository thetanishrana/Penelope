"""
Weekly performance summary service.

Aggregates closed trades for the previous week (Monday–Sunday) to produce
win/loss counts, total P&L, best/worst trade, and average R-multiple.
"""

from __future__ import annotations

import logging
from datetime import date, timedelta
from decimal import Decimal
from typing import Any

from django.db.models import Sum

from apps.trades.models import TradePlan, TradeStatus

logger = logging.getLogger(__name__)


class WeeklyPerformanceService:
    """Compute a weekly trading performance summary for a user."""

    @staticmethod
    def get_weekly_summary(user, reference_date: date | None = None) -> dict[str, Any]:
        """
        Build a weekly performance summary for *user*.

        By default, summarises the most recently completed week
        (Monday–Sunday before *reference_date*).  If *reference_date*
        falls on a Monday, the summary covers the preceding Mon–Sun.
        """
        if reference_date is None:
            reference_date = date.today()

        week_start, week_end = _get_previous_week_range(reference_date)

        closed_trades = (
            TradePlan.objects.filter(
                user=user,
                status__in=[TradeStatus.CLOSED_WIN, TradeStatus.CLOSED_LOSS],
                updated_at__date__gte=week_start,
                updated_at__date__lte=week_end,
            )
            .select_related("stock")
            .order_by("updated_at")
        )

        if not closed_trades.exists():
            return _empty_summary(week_start, week_end)

        trades_list = list(closed_trades)

        win_count = sum(1 for t in trades_list if t.status == TradeStatus.CLOSED_WIN)
        loss_count = sum(1 for t in trades_list if t.status == TradeStatus.CLOSED_LOSS)
        total_pnl = sum((t.actual_pnl or Decimal("0")) for t in trades_list)

        # Best and worst by actual_pnl
        best_trade = max(trades_list, key=lambda t: t.actual_pnl or Decimal("0"))
        worst_trade = min(trades_list, key=lambda t: t.actual_pnl or Decimal("0"))

        # R-multiples
        r_multiples = [t.r_multiple for t in trades_list if t.r_multiple is not None]
        avg_r = (
            sum(r_multiples) / len(r_multiples)
            if r_multiples
            else None
        )

        return {
            "week_start": week_start.isoformat(),
            "week_end": week_end.isoformat(),
            "closed_trades_count": len(trades_list),
            "win_count": win_count,
            "loss_count": loss_count,
            "win_rate_percent": round(win_count / len(trades_list) * 100, 1),
            "total_pnl": float(total_pnl),
            "best_trade": _trade_summary(best_trade),
            "worst_trade": _trade_summary(worst_trade),
            "avg_r_multiple": round(float(avg_r), 2) if avg_r is not None else None,
        }


def _get_previous_week_range(reference: date) -> tuple[date, date]:
    """Return (Monday, Sunday) of the week before *reference*."""
    # Monday = 0, Sunday = 6
    days_since_monday = reference.weekday()
    # Go to the Monday of the current week, then back 7 days
    current_monday = reference - timedelta(days=days_since_monday)
    prev_monday = current_monday - timedelta(days=7)
    prev_sunday = prev_monday + timedelta(days=6)
    return prev_monday, prev_sunday


def _trade_summary(trade: TradePlan) -> dict[str, Any]:
    """Compact representation of a single trade for the summary."""
    return {
        "ticker": trade.stock.ticker,
        "stock_name": trade.stock.name,
        "pnl": float(trade.actual_pnl or 0),
        "r_multiple": round(float(trade.r_multiple), 2) if trade.r_multiple is not None else None,
        "status": trade.status,
    }


def _empty_summary(week_start: date, week_end: date) -> dict[str, Any]:
    """Return an empty summary when no trades were closed."""
    return {
        "week_start": week_start.isoformat(),
        "week_end": week_end.isoformat(),
        "closed_trades_count": 0,
        "win_count": 0,
        "loss_count": 0,
        "win_rate_percent": 0,
        "total_pnl": 0,
        "best_trade": None,
        "worst_trade": None,
        "avg_r_multiple": None,
    }
