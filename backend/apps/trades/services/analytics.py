"""
Portfolio analytics service.

Computes aggregate trade statistics for closed trades including
win rate, profit factor, R-multiples, equity curve, and
performance breakdowns by setup type and sector.
"""

import logging
from collections import defaultdict
from decimal import Decimal

from django.db.models import Sum

from apps.trades.models import TradePlan, TradeStatus

logger = logging.getLogger(__name__)


class PortfolioAnalyticsService:
    """Calculates portfolio-level analytics from closed trade plans."""

    @staticmethod
    def get_analytics(user) -> dict:
        """
        Return portfolio analytics for the given user.

        Parameters
        ----------
        user : User
            The authenticated user.

        Returns
        -------
        dict
            Analytics summary with keys: total_trades, total_pnl, win_count,
            loss_count, win_rate, avg_r_multiple, profit_factor,
            avg_holding_days, best_trade, worst_trade, performance_by_setup,
            performance_by_sector, equity_curve.
        """
        closed_trades = (
            TradePlan.objects.filter(
                user=user,
                status__in=[TradeStatus.CLOSED_WIN, TradeStatus.CLOSED_LOSS],
            )
            .select_related("stock", "setup")
            .order_by("updated_at")
        )

        total_trades = closed_trades.count()

        if total_trades == 0:
            return {
                "total_trades": 0,
                "total_pnl": 0,
                "win_count": 0,
                "loss_count": 0,
                "win_rate": 0,
                "avg_r_multiple": None,
                "profit_factor": None,
                "avg_holding_days": None,
                "best_trade": None,
                "worst_trade": None,
                "performance_by_setup": {},
                "performance_by_sector": {},
                "equity_curve": [],
            }

        wins = closed_trades.filter(status=TradeStatus.CLOSED_WIN)
        losses = closed_trades.filter(status=TradeStatus.CLOSED_LOSS)
        win_count = wins.count()
        loss_count = losses.count()
        win_rate = round((win_count / total_trades) * 100, 1) if total_trades else 0

        total_pnl = closed_trades.aggregate(s=Sum("actual_pnl"))["s"] or Decimal("0")

        # Profit factor = gross wins / abs(gross losses)
        gross_wins = wins.aggregate(s=Sum("actual_pnl"))["s"] or Decimal("0")
        gross_losses = abs(losses.aggregate(s=Sum("actual_pnl"))["s"] or Decimal("0"))
        profit_factor = (
            round(float(gross_wins / gross_losses), 2) if gross_losses else None
        )

        # R-multiples
        r_multiples = [
            float(t.r_multiple) for t in closed_trades if t.r_multiple is not None
        ]
        avg_r_multiple = (
            round(sum(r_multiples) / len(r_multiples), 2) if r_multiples else None
        )

        # Average holding days
        holding_days = []
        for t in closed_trades:
            delta = t.updated_at - t.created_at
            holding_days.append(delta.total_seconds() / 86400)
        avg_holding_days = (
            round(sum(holding_days) / len(holding_days), 1) if holding_days else None
        )

        # Best / worst trades
        best_trade_obj = closed_trades.order_by("-actual_pnl").first()
        worst_trade_obj = closed_trades.order_by("actual_pnl").first()

        def _trade_summary(t):
            if t is None:
                return None
            return {
                "ticker": t.stock.ticker,
                "stock_name": t.stock.name,
                "pnl": float(t.actual_pnl or 0),
                "r_multiple": float(t.r_multiple) if t.r_multiple is not None else None,
                "status": t.status,
            }

        # Performance by setup type
        setup_perf = defaultdict(lambda: {"count": 0, "wins": 0, "pnl": Decimal("0")})
        for t in closed_trades:
            key = t.setup.setup_type if t.setup else "MANUAL"
            setup_perf[key]["count"] += 1
            if t.status == TradeStatus.CLOSED_WIN:
                setup_perf[key]["wins"] += 1
            setup_perf[key]["pnl"] += t.actual_pnl or Decimal("0")

        performance_by_setup = {
            k: {"count": v["count"], "wins": v["wins"], "pnl": float(v["pnl"])}
            for k, v in setup_perf.items()
        }

        # Performance by sector
        sector_perf = defaultdict(lambda: {"count": 0, "wins": 0, "pnl": Decimal("0")})
        for t in closed_trades:
            sector = t.stock.sector or "Unknown"
            sector_perf[sector]["count"] += 1
            if t.status == TradeStatus.CLOSED_WIN:
                sector_perf[sector]["wins"] += 1
            sector_perf[sector]["pnl"] += t.actual_pnl or Decimal("0")

        performance_by_sector = {
            k: {"count": v["count"], "wins": v["wins"], "pnl": float(v["pnl"])}
            for k, v in sector_perf.items()
        }

        # Equity curve — cumulative P&L by close date
        cumulative = Decimal("0")
        equity_curve = []
        daily_pnl = defaultdict(Decimal)
        for t in closed_trades:
            date_str = t.updated_at.strftime("%Y-%m-%d")
            daily_pnl[date_str] += t.actual_pnl or Decimal("0")

        for date_str in sorted(daily_pnl.keys()):
            cumulative += daily_pnl[date_str]
            equity_curve.append(
                {"date": date_str, "cumulative_pnl": float(cumulative)}
            )

        logger.debug(
            "Analytics computed for %s: %d trades, total P&L=$%.2f.",
            user.email,
            total_trades,
            total_pnl,
        )

        return {
            "total_trades": total_trades,
            "total_pnl": float(total_pnl),
            "win_count": win_count,
            "loss_count": loss_count,
            "win_rate": win_rate,
            "avg_r_multiple": avg_r_multiple,
            "profit_factor": profit_factor,
            "avg_holding_days": avg_holding_days,
            "best_trade": _trade_summary(best_trade_obj),
            "worst_trade": _trade_summary(worst_trade_obj),
            "performance_by_setup": performance_by_setup,
            "performance_by_sector": performance_by_sector,
            "equity_curve": equity_curve,
        }
