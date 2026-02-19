"""
Walk-Forward Analysis for backtest validation.

Splits the date range into rolling windows of in-sample and out-of-sample
periods, runs the backtest on each, and computes Walk-Forward Efficiency.
"""

from __future__ import annotations

import logging
import math
from datetime import date
from dateutil.relativedelta import relativedelta
from typing import Any

logger = logging.getLogger(__name__)


def run_walk_forward(
    closed_trades: list[dict],
    equity_history: list[dict],
    initial_capital: float,
    start_date: date,
    end_date: date,
    in_sample_months: int = 12,
    out_of_sample_months: int = 3,
) -> dict[str, Any]:
    """
    Perform walk-forward analysis on completed backtest trades.

    Splits trades into rolling IS/OOS windows and computes per-window
    metrics. Returns walk-forward efficiency and stitched OOS equity.

    Returns:
    {
        "windows": [
            {
                "is_start": str, "is_end": str,
                "oos_start": str, "oos_end": str,
                "is_sharpe": float, "oos_sharpe": float,
                "is_return": float, "oos_return": float,
                "wfe": float
            }
        ],
        "oos_equity": [{"date": str, "equity": float}],
        "avg_wfe": float,
    }
    """
    if not closed_trades or len(closed_trades) < 5:
        return {}

    window_step = relativedelta(months=out_of_sample_months)
    is_duration = relativedelta(months=in_sample_months)
    oos_duration = relativedelta(months=out_of_sample_months)

    windows = []
    current_start = start_date

    while True:
        is_start = current_start
        is_end = is_start + is_duration
        oos_start = is_end
        oos_end = oos_start + oos_duration

        if oos_end > end_date:
            break

        # Filter trades into IS and OOS
        is_trades = [
            t for t in closed_trades
            if t.get("entry_date") and is_start <= t["entry_date"] < is_end
        ]
        oos_trades = [
            t for t in closed_trades
            if t.get("entry_date") and oos_start <= t["entry_date"] < oos_end
        ]

        is_sharpe = _compute_sharpe(is_trades)
        oos_sharpe = _compute_sharpe(oos_trades)
        is_return = _compute_return(is_trades, initial_capital)
        oos_return = _compute_return(oos_trades, initial_capital)

        # Walk-Forward Efficiency = OOS_Sharpe / IS_Sharpe
        wfe = round(oos_sharpe / is_sharpe, 2) if is_sharpe != 0 else 0.0

        windows.append({
            "is_start": is_start.isoformat(),
            "is_end": is_end.isoformat(),
            "oos_start": oos_start.isoformat(),
            "oos_end": oos_end.isoformat(),
            "is_sharpe": is_sharpe,
            "oos_sharpe": oos_sharpe,
            "is_return": is_return,
            "oos_return": oos_return,
            "is_trades": len(is_trades),
            "oos_trades": len(oos_trades),
            "wfe": wfe,
        })

        current_start += window_step

    if not windows:
        return {}

    # Stitch OOS equity curve
    oos_equity = _stitch_oos_equity(closed_trades, windows, initial_capital)

    # Average WFE
    wfe_values = [w["wfe"] for w in windows if w["wfe"] != 0]
    avg_wfe = round(sum(wfe_values) / len(wfe_values), 2) if wfe_values else 0.0

    return {
        "windows": windows,
        "oos_equity": oos_equity,
        "avg_wfe": avg_wfe,
    }


def _compute_sharpe(trades: list[dict]) -> float:
    """Compute annualized Sharpe from trade P&Ls."""
    if len(trades) < 2:
        return 0.0

    pnls = [t["pnl"] for t in trades if t.get("pnl") is not None]
    if len(pnls) < 2:
        return 0.0

    mean = sum(pnls) / len(pnls)
    var = sum((p - mean) ** 2 for p in pnls) / (len(pnls) - 1)
    std = math.sqrt(var) if var > 0 else 0

    if std == 0:
        return 0.0

    # Annualize assuming ~50 trades per year
    trades_per_year = 50
    return round((mean / std) * math.sqrt(trades_per_year), 2)


def _compute_return(trades: list[dict], initial_capital: float) -> float:
    """Compute total return % from trades."""
    total_pnl = sum(t["pnl"] for t in trades if t.get("pnl") is not None)
    if initial_capital == 0:
        return 0.0
    return round((total_pnl / initial_capital) * 100, 2)


def _stitch_oos_equity(
    closed_trades: list[dict],
    windows: list[dict],
    initial_capital: float,
) -> list[dict]:
    """Build a stitched equity curve from OOS-only trades."""
    oos_trades = []
    for w in windows:
        oos_start = date.fromisoformat(w["oos_start"])
        oos_end = date.fromisoformat(w["oos_end"])
        for t in closed_trades:
            if t.get("exit_date") and oos_start <= t["exit_date"] < oos_end:
                oos_trades.append(t)

    if not oos_trades:
        return []

    # Sort by exit date
    oos_trades.sort(key=lambda t: t["exit_date"])

    equity = initial_capital
    curve = []
    for t in oos_trades:
        equity += t.get("pnl", 0)
        curve.append({
            "date": t["exit_date"].isoformat(),
            "equity": round(equity, 2),
        })

    return curve
