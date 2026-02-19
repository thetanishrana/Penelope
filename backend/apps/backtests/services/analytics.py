"""
Analytics service for backtest results.

Computes aggregate metrics from closed trades and equity history.
"""

from __future__ import annotations

import math
from collections import defaultdict


class BacktestAnalyticsService:
    @staticmethod
    def compute(
        closed_trades: list[dict],
        equity_history: list[dict],
        initial_capital: float,
        benchmark_data: dict | None = None,
        positions_per_day: list[int] | None = None,
        total_trading_days: int = 0,
    ) -> dict:
        total_trades = len(closed_trades)

        zero_result = {
            "total_trades": 0,
            "win_count": 0,
            "loss_count": 0,
            "win_rate": 0.0,
            "profit_factor": 0.0,
            "avg_r_multiple": 0.0,
            "max_drawdown_pct": 0.0,
            "total_return_pct": 0.0,
            "sharpe_ratio": 0.0,
            "equity_curve": equity_history,
            "performance_by_setup": {},
            "monthly_returns": {},
            # New metrics
            "cagr": 0.0,
            "sortino_ratio": 0.0,
            "calmar_ratio": 0.0,
            "max_drawdown_duration_days": 0,
            "recovery_factor": 0.0,
            "expectancy_r": 0.0,
            "expectancy_dollars": 0.0,
            "payoff_ratio": 0.0,
            "largest_win": 0.0,
            "largest_loss": 0.0,
            "avg_hold_winners": 0.0,
            "avg_hold_losers": 0.0,
            "max_consecutive_wins": 0,
            "max_consecutive_losses": 0,
            "sqn": 0.0,
            "exposure_pct": 0.0,
            "total_commissions": 0.0,
            "total_slippage_cost": 0.0,
            "alpha": 0.0,
            "beta": 0.0,
            "gross_profit": 0.0,
            "gross_loss": 0.0,
            # New JSON blobs
            "drawdown_series": [],
            "benchmark_curve": [],
            "yearly_returns": {},
            "trade_distribution": [],
            "rolling_sharpe": [],
        }

        if total_trades == 0:
            return zero_result

        # ── Basic metrics ──
        wins = [t for t in closed_trades if t["pnl"] > 0]
        losses = [t for t in closed_trades if t["pnl"] <= 0]
        win_count = len(wins)
        loss_count = len(losses)
        win_rate = round((win_count / total_trades) * 100, 2)

        gross_wins = sum(t["pnl"] for t in wins)
        gross_losses_abs = abs(sum(t["pnl"] for t in losses))
        profit_factor = round(gross_wins / gross_losses_abs, 2) if gross_losses_abs > 0 else 999.99

        r_multiples = [t["r_multiple"] for t in closed_trades if t["r_multiple"] is not None]
        avg_r = round(sum(r_multiples) / len(r_multiples), 2) if r_multiples else 0.0

        # ── Equity curve analysis ──
        final_equity = equity_history[-1]["equity"] if equity_history else initial_capital
        total_return_pct = round(
            ((final_equity - initial_capital) / initial_capital) * 100, 2
        )

        # Max drawdown + duration + drawdown series
        max_drawdown_pct = 0.0
        max_dd_duration = 0
        drawdown_series = []
        if equity_history:
            peak = equity_history[0]["equity"]
            current_dd_start = None
            current_dd_days = 0

            for point in equity_history:
                eq = point["equity"]
                if eq > peak:
                    peak = eq
                    current_dd_days = 0
                    current_dd_start = None
                else:
                    if current_dd_start is None and eq < peak:
                        current_dd_start = point["date"]
                    current_dd_days += 1

                drawdown = ((peak - eq) / peak) * 100 if peak > 0 else 0
                if drawdown > max_drawdown_pct:
                    max_drawdown_pct = drawdown
                max_dd_duration = max(max_dd_duration, current_dd_days)

                drawdown_series.append({
                    "date": point["date"],
                    "drawdown_pct": round(-drawdown, 2),
                })

        max_drawdown_pct = round(max_drawdown_pct, 2)

        # ── Daily returns for Sharpe/Sortino ──
        daily_returns = []
        if len(equity_history) > 1:
            for i in range(1, len(equity_history)):
                prev_eq = equity_history[i - 1]["equity"]
                curr_eq = equity_history[i]["equity"]
                if prev_eq > 0:
                    daily_returns.append((curr_eq - prev_eq) / prev_eq)

        # Sharpe ratio
        sharpe_ratio = 0.0
        if daily_returns:
            mean_ret = sum(daily_returns) / len(daily_returns)
            variance = sum((r - mean_ret) ** 2 for r in daily_returns) / len(daily_returns)
            std_ret = math.sqrt(variance) if variance > 0 else 0
            if std_ret > 0:
                sharpe_ratio = round((mean_ret / std_ret) * math.sqrt(252), 2)

        # Sortino ratio (only downside deviation)
        sortino_ratio = 0.0
        if daily_returns:
            mean_ret = sum(daily_returns) / len(daily_returns)
            downside_returns = [r for r in daily_returns if r < 0]
            if downside_returns:
                downside_var = sum(r ** 2 for r in downside_returns) / len(daily_returns)
                downside_std = math.sqrt(downside_var)
                if downside_std > 0:
                    sortino_ratio = round((mean_ret / downside_std) * math.sqrt(252), 2)

        # ── CAGR ──
        num_days = len(equity_history)
        cagr = 0.0
        if num_days > 1 and initial_capital > 0 and final_equity > 0:
            years = num_days / 365.0
            if years > 0:
                cagr = round(((final_equity / initial_capital) ** (1.0 / years) - 1) * 100, 2)

        # Calmar ratio
        calmar_ratio = 0.0
        if max_drawdown_pct > 0:
            calmar_ratio = round(cagr / max_drawdown_pct, 2)

        # Recovery factor
        recovery_factor = 0.0
        if max_drawdown_pct > 0:
            recovery_factor = round(total_return_pct / max_drawdown_pct, 2)

        # ── Trade-level metrics ──
        pnl_values = [t["pnl"] for t in closed_trades]
        largest_win = round(max(pnl_values), 2) if pnl_values else 0.0
        largest_loss = round(min(pnl_values), 2) if pnl_values else 0.0

        # Payoff ratio
        avg_win = (gross_wins / win_count) if win_count > 0 else 0
        avg_loss = (gross_losses_abs / loss_count) if loss_count > 0 else 0
        payoff_ratio = round(avg_win / avg_loss, 2) if avg_loss > 0 else 999.99

        # Expectancy
        win_rate_dec = win_count / total_trades
        loss_rate_dec = loss_count / total_trades
        expectancy_dollars = round(
            (win_rate_dec * avg_win) - (loss_rate_dec * avg_loss), 2
        )

        # Expectancy in R
        r_wins = [t["r_multiple"] for t in wins if t["r_multiple"] is not None]
        r_losses = [t["r_multiple"] for t in losses if t["r_multiple"] is not None]
        avg_r_win = (sum(r_wins) / len(r_wins)) if r_wins else 0
        avg_r_loss = abs(sum(r_losses) / len(r_losses)) if r_losses else 0
        expectancy_r = round(
            (win_rate_dec * avg_r_win) - (loss_rate_dec * avg_r_loss), 4
        )

        # Hold days analysis
        hold_days_winners = [t.get("hold_days", 0) for t in wins if t.get("hold_days")]
        hold_days_losers = [t.get("hold_days", 0) for t in losses if t.get("hold_days")]
        avg_hold_winners = round(
            sum(hold_days_winners) / len(hold_days_winners), 1
        ) if hold_days_winners else 0.0
        avg_hold_losers = round(
            sum(hold_days_losers) / len(hold_days_losers), 1
        ) if hold_days_losers else 0.0

        # Consecutive wins/losses
        max_con_wins = 0
        max_con_losses = 0
        cur_wins = 0
        cur_losses = 0
        for t in closed_trades:
            if t["pnl"] > 0:
                cur_wins += 1
                cur_losses = 0
                max_con_wins = max(max_con_wins, cur_wins)
            else:
                cur_losses += 1
                cur_wins = 0
                max_con_losses = max(max_con_losses, cur_losses)

        # SQN (System Quality Number)
        sqn = 0.0
        if r_multiples and len(r_multiples) > 1:
            mean_r = sum(r_multiples) / len(r_multiples)
            r_var = sum((r - mean_r) ** 2 for r in r_multiples) / (len(r_multiples) - 1)
            r_std = math.sqrt(r_var) if r_var > 0 else 0
            if r_std > 0:
                sqn = round((mean_r / r_std) * math.sqrt(len(r_multiples)), 2)

        # Exposure %
        exposure_pct = 0.0
        if positions_per_day and total_trading_days > 0:
            days_with_positions = sum(1 for p in positions_per_day if p > 0)
            exposure_pct = round((days_with_positions / total_trading_days) * 100, 2)

        # Commission & slippage totals
        total_commissions = round(sum(t.get("commission", 0) for t in closed_trades), 2)
        total_slippage_cost = round(sum(t.get("slippage_cost", 0) for t in closed_trades), 2)

        # Gross profit / loss
        gross_profit = round(gross_wins, 2)
        gross_loss = round(-gross_losses_abs, 2)

        # ── Benchmark analysis ──
        benchmark_curve = []
        alpha_val = 0.0
        beta_val = 0.0
        if benchmark_data and equity_history:
            # Build benchmark equity curve (buy-and-hold from initial capital)
            bm_dates = sorted(benchmark_data.keys())
            if bm_dates:
                bm_start = benchmark_data[bm_dates[0]]["close"]
                for d in bm_dates:
                    bm_eq = initial_capital * (benchmark_data[d]["close"] / bm_start)
                    benchmark_curve.append({
                        "date": d.isoformat(),
                        "equity": round(bm_eq, 2),
                    })

                # Calculate benchmark daily returns
                bm_daily_returns = []
                for i in range(1, len(bm_dates)):
                    prev = benchmark_data[bm_dates[i - 1]]["close"]
                    curr = benchmark_data[bm_dates[i]]["close"]
                    if prev > 0:
                        bm_daily_returns.append((curr - prev) / prev)

                # Alpha and Beta
                if bm_daily_returns and daily_returns:
                    min_len = min(len(daily_returns), len(bm_daily_returns))
                    strat_rets = daily_returns[:min_len]
                    bm_rets = bm_daily_returns[:min_len]

                    if min_len > 1:
                        bm_mean = sum(bm_rets) / len(bm_rets)
                        strat_mean = sum(strat_rets) / len(strat_rets)

                        cov = sum(
                            (s - strat_mean) * (b - bm_mean)
                            for s, b in zip(strat_rets, bm_rets)
                        ) / (min_len - 1)
                        bm_var = sum(
                            (b - bm_mean) ** 2 for b in bm_rets
                        ) / (min_len - 1)

                        if bm_var > 0:
                            beta_val = round(cov / bm_var, 4)
                            # Annualized alpha
                            bm_total_ret = (benchmark_data[bm_dates[-1]]["close"] / bm_start - 1) * 100
                            alpha_val = round(total_return_pct - (beta_val * bm_total_ret), 4)

        # ── Performance by setup type ──
        setup_perf: dict[str, dict] = defaultdict(
            lambda: {"count": 0, "wins": 0, "pnl": 0.0, "r_sum": 0.0, "hold_sum": 0}
        )
        for t in closed_trades:
            st = t["setup_type"]
            setup_perf[st]["count"] += 1
            if t["pnl"] > 0:
                setup_perf[st]["wins"] += 1
            setup_perf[st]["pnl"] += t["pnl"]
            if t["r_multiple"] is not None:
                setup_perf[st]["r_sum"] += t["r_multiple"]
            setup_perf[st]["hold_sum"] += t.get("hold_days", 0)

        performance_by_setup = {}
        for st, perf in setup_perf.items():
            cnt = perf["count"]
            performance_by_setup[st] = {
                "count": cnt,
                "wins": perf["wins"],
                "win_rate": round((perf["wins"] / cnt) * 100, 2) if cnt > 0 else 0,
                "pnl": round(perf["pnl"], 2),
                "avg_r": round(perf["r_sum"] / cnt, 2) if cnt > 0 else 0,
                "avg_hold": round(perf["hold_sum"] / cnt, 1) if cnt > 0 else 0,
            }

        # ── Monthly returns ──
        monthly: dict[str, float] = defaultdict(float)
        for t in closed_trades:
            if t["exit_date"]:
                month_key = t["exit_date"].strftime("%Y-%m")
                monthly[month_key] += t["pnl"]

        monthly_returns = {k: round(v, 2) for k, v in sorted(monthly.items())}

        # ── Yearly returns ──
        yearly: dict[str, float] = defaultdict(float)
        for t in closed_trades:
            if t["exit_date"]:
                year_key = t["exit_date"].strftime("%Y")
                yearly[year_key] += t["pnl"]
        yearly_returns = {}
        for yr, pnl in sorted(yearly.items()):
            yearly_returns[yr] = round((pnl / initial_capital) * 100, 2)

        # ── Trade distribution (P&L histogram buckets) ──
        trade_distribution = _compute_trade_distribution(pnl_values)

        # ── Rolling Sharpe (6-month / 126 trading days) ──
        rolling_sharpe = _compute_rolling_sharpe(equity_history, window=126)

        return {
            "total_trades": total_trades,
            "win_count": win_count,
            "loss_count": loss_count,
            "win_rate": win_rate,
            "profit_factor": profit_factor,
            "avg_r_multiple": avg_r,
            "max_drawdown_pct": max_drawdown_pct,
            "total_return_pct": total_return_pct,
            "sharpe_ratio": sharpe_ratio,
            "equity_curve": equity_history,
            "performance_by_setup": performance_by_setup,
            "monthly_returns": monthly_returns,
            # New scalar metrics
            "cagr": cagr,
            "sortino_ratio": sortino_ratio,
            "calmar_ratio": calmar_ratio,
            "max_drawdown_duration_days": max_dd_duration,
            "recovery_factor": recovery_factor,
            "expectancy_r": expectancy_r,
            "expectancy_dollars": expectancy_dollars,
            "payoff_ratio": payoff_ratio,
            "largest_win": largest_win,
            "largest_loss": largest_loss,
            "avg_hold_winners": avg_hold_winners,
            "avg_hold_losers": avg_hold_losers,
            "max_consecutive_wins": max_con_wins,
            "max_consecutive_losses": max_con_losses,
            "sqn": sqn,
            "exposure_pct": exposure_pct,
            "total_commissions": total_commissions,
            "total_slippage_cost": total_slippage_cost,
            "alpha": alpha_val,
            "beta": beta_val,
            "gross_profit": gross_profit,
            "gross_loss": gross_loss,
            # New JSON blobs
            "drawdown_series": drawdown_series,
            "benchmark_curve": benchmark_curve,
            "yearly_returns": yearly_returns,
            "trade_distribution": trade_distribution,
            "rolling_sharpe": rolling_sharpe,
        }


def _compute_trade_distribution(pnl_values: list[float]) -> list[dict]:
    """Compute P&L distribution histogram with auto-sized buckets."""
    if not pnl_values:
        return []

    min_pnl = min(pnl_values)
    max_pnl = max(pnl_values)

    if min_pnl == max_pnl:
        return [{"bucket": f"{min_pnl:.0f}", "count": len(pnl_values)}]

    # ~15 buckets
    bucket_size = (max_pnl - min_pnl) / 15
    if bucket_size <= 0:
        bucket_size = 1

    # Round bucket_size to a nice number
    magnitude = 10 ** math.floor(math.log10(max(abs(bucket_size), 1)))
    bucket_size = math.ceil(bucket_size / magnitude) * magnitude

    buckets: dict[float, int] = defaultdict(int)
    for pnl in pnl_values:
        bucket_start = math.floor(pnl / bucket_size) * bucket_size
        buckets[bucket_start] += 1

    result = []
    for key in sorted(buckets):
        label = f"{key:.0f}" if abs(key) >= 1 else f"{key:.2f}"
        result.append({"bucket": label, "count": buckets[key]})

    return result


def _compute_rolling_sharpe(
    equity_history: list[dict],
    window: int = 126,
) -> list[dict]:
    """Compute rolling Sharpe ratio over a sliding window."""
    if len(equity_history) < window + 1:
        return []

    rolling = []
    for i in range(window, len(equity_history)):
        window_data = equity_history[i - window:i + 1]
        returns = []
        for j in range(1, len(window_data)):
            prev = window_data[j - 1]["equity"]
            curr = window_data[j]["equity"]
            if prev > 0:
                returns.append((curr - prev) / prev)

        if returns:
            mean_ret = sum(returns) / len(returns)
            var = sum((r - mean_ret) ** 2 for r in returns) / len(returns)
            std = math.sqrt(var) if var > 0 else 0
            sharpe = round((mean_ret / std) * math.sqrt(252), 2) if std > 0 else 0
        else:
            sharpe = 0

        rolling.append({
            "date": equity_history[i]["date"],
            "sharpe": sharpe,
        })

    return rolling
