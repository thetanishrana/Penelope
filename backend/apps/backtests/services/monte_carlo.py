"""
Monte Carlo simulation for backtest results.

Shuffles trade order N times, replays equity curves,
and computes confidence intervals.
"""

from __future__ import annotations

import random
from typing import Any


def run_monte_carlo(
    closed_trades: list[dict],
    initial_capital: float,
    num_simulations: int = 1000,
) -> dict[str, Any]:
    """
    Run Monte Carlo simulation by shuffling trade order.

    Returns dict with percentile equity curves:
    {
        "p5": [{date_idx, equity}],
        "p25": [{date_idx, equity}],
        "p50": [{date_idx, equity}],
        "p75": [{date_idx, equity}],
        "p95": [{date_idx, equity}],
        "final_equity_distribution": {p5, p25, p50, p75, p95},
    }
    """
    if not closed_trades or len(closed_trades) < 2:
        return {}

    # Extract net P&L per trade
    pnls = []
    for t in closed_trades:
        net = t.get("net_pnl", t.get("pnl", 0))
        commission = t.get("commission", 0)
        if net is not None:
            pnls.append(net)
        elif t.get("pnl") is not None:
            pnls.append(t["pnl"] - commission)

    if not pnls:
        return {}

    n_trades = len(pnls)
    final_equities = []
    all_curves = []

    for _ in range(num_simulations):
        shuffled = pnls[:]
        random.shuffle(shuffled)

        equity = initial_capital
        curve = [equity]
        for p in shuffled:
            equity += p
            curve.append(equity)

        all_curves.append(curve)
        final_equities.append(equity)

    # Sort final equities for percentile calculation
    final_equities.sort()

    def percentile(data: list, pct: float) -> float:
        idx = int(len(data) * pct / 100.0)
        idx = max(0, min(idx, len(data) - 1))
        return round(data[idx], 2)

    # Build percentile curves (sample at each trade step)
    percentile_curves = {}
    for label, pct in [("p5", 5), ("p25", 25), ("p50", 50), ("p75", 75), ("p95", 95)]:
        curve_at_pct = []
        for step in range(n_trades + 1):
            values_at_step = sorted(c[step] for c in all_curves)
            curve_at_pct.append({
                "trade_idx": step,
                "equity": percentile(values_at_step, pct),
            })
        percentile_curves[label] = curve_at_pct

    return {
        **percentile_curves,
        "final_equity_distribution": {
            "p5": percentile(final_equities, 5),
            "p25": percentile(final_equities, 25),
            "p50": percentile(final_equities, 50),
            "p75": percentile(final_equities, 75),
            "p95": percentile(final_equities, 95),
        },
        "num_simulations": num_simulations,
    }
