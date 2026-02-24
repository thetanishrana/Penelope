"""
Backtest engine -- simulates trades for historical setups.

Reuses the same pattern detectors and scoring service as the live
discovery pipeline but runs them day-by-day over a historical window.
"""

from __future__ import annotations

import logging
from collections import defaultdict
from datetime import date
from decimal import Decimal
from typing import Optional

import pandas as pd

from apps.backtests.models import BacktestRun, BacktestTrade
from apps.backtests.services.analytics import BacktestAnalyticsService
from apps.market_data.models import DailyBar, Stock
from apps.setups.models import SetupType
from apps.setups.services.pattern_detectors.base import PatternResult
from apps.setups.services.ranking import BAR_COLUMNS, DETECTOR_MAP
from apps.setups.services.scoring import ScoringService

logger = logging.getLogger(__name__)

LOOKBACK_BARS = 50
SHORT_SETUP_TYPES = {SetupType.BREAKDOWN, SetupType.BEARISH_ENGULFING}


class _OpenPosition:
    """In-flight position being tracked."""

    __slots__ = (
        "stock_id",
        "ticker",
        "setup_type",
        "signal_date",
        "entry_date",
        "entry_price",
        "stop_price",
        "target_price",
        "shares",
        "is_short",
        "confidence_score",
        "days_held",
        "highest_high",
        "lowest_low",
        "commission",
        "slippage_cost",
        "scaled_out",
        "original_shares",
    )

    def __init__(self, **kwargs):
        for k, v in kwargs.items():
            setattr(self, k, v)
        self.days_held = 0
        self.highest_high = kwargs.get("entry_price", 0)
        self.lowest_low = kwargs.get("entry_price", float("inf"))
        self.commission = 0.0
        self.slippage_cost = 0.0
        self.scaled_out = False
        self.original_shares = kwargs.get("shares", 0)


class BacktestEngine:
    """
    Runs a full backtest for a BacktestRun configuration.

    Usage::

        engine = BacktestEngine(run)
        engine.execute()
    """

    def __init__(self, run: BacktestRun) -> None:
        self.run = run
        self.scorer = ScoringService()
        self.selected_detectors = {
            st: DETECTOR_MAP[st]
            for st in run.setup_types
            if st in DETECTOR_MAP
        }

    def execute(self) -> None:
        run = self.run
        capital = float(run.initial_capital)
        risk_pct = float(run.risk_per_trade_pct) / 100.0
        min_conf = float(run.min_confidence)
        min_rr = float(run.min_risk_reward)
        max_hold = run.max_holding_days
        max_positions = run.max_concurrent_positions
        slippage_pct = float(run.slippage_pct) / 100.0
        max_entry_gap = float(run.max_entry_gap_pct) / 100.0
        gap_slippage = run.gap_slippage_enabled
        stop_method = run.stop_method
        trailing_method = run.trailing_stop_method
        scale_out = run.scale_out_enabled
        scale_out_pct = float(run.scale_out_pct_at_1r) / 100.0
        sizing_method = run.position_sizing_method

        # Commission config
        comm_model = run.commission_model
        comm_value = float(run.commission_value)

        # Trailing stop params
        trailing_atr_mult = float(run.trailing_atr_multiplier)
        trailing_pct_val = float(run.trailing_pct) / 100.0

        # ATR stop params
        atr_stop_mult = float(run.atr_stop_multiplier)

        # Resolve stock universe
        stocks = self._resolve_universe(run)

        if not stocks:
            mode_label = {
                "watchlist": "selected watchlists",
                "custom": "custom tickers",
            }.get(run.stock_universe_mode, "S&P 500")
            logger.warning("No stocks found for backtest (universe: %s).", mode_label)
            return

        # Get all trading days in range
        trading_days = list(
            DailyBar.objects.filter(
                time__gte=run.start_date,
                time__lte=run.end_date,
            )
            .values_list("time", flat=True)
            .distinct()
            .order_by("time")
        )

        if not trading_days:
            logger.warning("No trading days in range %s to %s.", run.start_date, run.end_date)
            return

        # Build a map: stock_id -> {date -> bar_dict}
        all_bar_data = self._load_all_bars(stocks, trading_days)

        # Load benchmark data
        benchmark_data = self._load_benchmark(run.benchmark_ticker, trading_days)

        open_positions: list[_OpenPosition] = []
        closed_trades: list[dict] = []
        equity_history: list[dict] = []
        positions_per_day: list[int] = []
        current_equity = capital

        total_stocks = len(stocks)

        for day_idx, current_day in enumerate(trading_days):
            # 1. Check open positions for exits
            still_open = []
            for pos in open_positions:
                bar = all_bar_data.get(pos.stock_id, {}).get(current_day)
                if bar is None:
                    pos.days_held += 1
                    still_open.append(pos)
                    continue

                pos.days_held += 1

                # Update highest high / lowest low for trailing stops
                if not pos.is_short:
                    pos.highest_high = max(pos.highest_high, bar["high"])
                else:
                    pos.lowest_low = min(pos.lowest_low, bar["low"])

                # Update trailing stops
                if trailing_method != "none":
                    self._update_trailing_stop(pos, bar, all_bar_data, trailing_method,
                                               trailing_atr_mult, trailing_pct_val)

                # Scale-out: partial exit at 1R target
                if scale_out and not pos.scaled_out:
                    risk_per_share = abs(pos.entry_price - pos.stop_price)
                    if risk_per_share > 0:
                        if pos.is_short:
                            target_1r = pos.entry_price - risk_per_share
                            hit_1r = bar["low"] <= target_1r
                        else:
                            target_1r = pos.entry_price + risk_per_share
                            hit_1r = bar["high"] >= target_1r

                        if hit_1r:
                            shares_to_exit = int(pos.shares * scale_out_pct)
                            if shares_to_exit > 0:
                                exit_price = target_1r
                                # Apply slippage to scale-out
                                if slippage_pct > 0:
                                    if pos.is_short:
                                        exit_price *= (1 + slippage_pct)
                                    else:
                                        exit_price *= (1 - slippage_pct)

                                pnl_partial = self._calc_pnl_raw(
                                    pos.is_short, pos.entry_price, exit_price, shares_to_exit
                                )
                                comm_partial = self._calc_commission(
                                    comm_model, comm_value, shares_to_exit, exit_price
                                )
                                pos.commission += comm_partial

                                closed_trades.append(self._build_trade_dict(
                                    pos, current_day, exit_price, "TARGET_HIT",
                                    shares_to_exit, pnl_partial, comm_partial, 0.0,
                                ))
                                current_equity += pnl_partial - comm_partial
                                pos.shares -= shares_to_exit
                                pos.scaled_out = True
                                # Move stop to breakeven on remainder
                                pos.stop_price = pos.entry_price

                exit_info = self._check_exit(
                    pos, bar, max_hold, current_day == trading_days[-1],
                    gap_slippage, trailing_method,
                )

                if exit_info:
                    exit_price = exit_info["exit_price"]
                    # Apply slippage to exit
                    if slippage_pct > 0:
                        if pos.is_short:
                            exit_price *= (1 + slippage_pct)
                        else:
                            exit_price *= (1 - slippage_pct)
                        slip_cost = abs(exit_info["exit_price"] - exit_price) * pos.shares
                        pos.slippage_cost += slip_cost

                    pnl = self._calc_pnl_raw(pos.is_short, pos.entry_price, exit_price, pos.shares)
                    comm = self._calc_commission(comm_model, comm_value, pos.shares, exit_price)
                    pos.commission += comm

                    closed_trades.append(self._build_trade_dict(
                        pos, current_day, exit_price, exit_info["reason"],
                        pos.shares, pnl, pos.commission, pos.slippage_cost,
                    ))
                    current_equity += pnl - comm
                else:
                    still_open.append(pos)

            open_positions = still_open

            # Track positions count for exposure calculation
            positions_per_day.append(len(open_positions))

            # 2. Scan for new signals (skip last day — no next-day entry)
            if day_idx < len(trading_days) - 1:
                next_day = trading_days[day_idx + 1]

                # Collect all signals for this day, then prioritize
                day_signals = []

                for stock_idx, stock in enumerate(stocks):
                    # Update progress every 50 stocks
                    if stock_idx % 50 == 0 and total_stocks > 0:
                        progress = int(
                            ((day_idx * total_stocks + stock_idx)
                             / (len(trading_days) * total_stocks)) * 100
                        )
                        if progress != run.progress_pct:
                            run.progress_pct = min(progress, 99)
                            run.save(update_fields=["progress_pct"])

                    # Skip if already in a position for this stock
                    if any(p.stock_id == stock.pk for p in open_positions):
                        continue

                    signals = self._detect_signals(
                        stock.pk, stock.ticker, current_day, all_bar_data
                    )

                    for sig in signals:
                        if sig["composite_score"] < min_conf:
                            continue
                        if sig["risk_reward_ratio"] < min_rr:
                            continue

                        # Get next day's bar for entry
                        next_bar = all_bar_data.get(stock.pk, {}).get(next_day)
                        if next_bar is None:
                            continue

                        entry_price = next_bar["open"]
                        is_short = sig["setup_type"] in SHORT_SETUP_TYPES

                        # Determine stop price based on stop method
                        if stop_method == "atr_based":
                            atr = next_bar.get("atr_14")
                            if atr and atr > 0:
                                if is_short:
                                    stop_price = entry_price + atr * atr_stop_mult
                                    target_price = entry_price - atr * atr_stop_mult * float(run.min_risk_reward)
                                else:
                                    stop_price = entry_price - atr * atr_stop_mult
                                    target_price = entry_price + atr * atr_stop_mult * float(run.min_risk_reward)
                            else:
                                stop_price = sig["stop"]
                                target_price = sig["target"]
                        elif stop_method == "fixed_pct":
                            fixed_pct = float(run.fixed_stop_pct) / 100.0
                            if is_short:
                                stop_price = entry_price * (1 + fixed_pct)
                                target_price = entry_price * (1 - fixed_pct * float(run.min_risk_reward))
                            else:
                                stop_price = entry_price * (1 - fixed_pct)
                                target_price = entry_price * (1 + fixed_pct * float(run.min_risk_reward))
                        else:  # pattern_based
                            stop_price = sig["stop"]
                            target_price = sig["target"]

                        # Entry gap filter
                        prev_bar = all_bar_data.get(stock.pk, {}).get(current_day)
                        if prev_bar and max_entry_gap > 0:
                            prev_close = prev_bar["close"]
                            if prev_close > 0:
                                gap_pct = abs(entry_price - prev_close) / prev_close
                                if gap_pct > max_entry_gap:
                                    continue

                        # Apply slippage to entry
                        raw_entry = entry_price
                        if slippage_pct > 0:
                            if is_short:
                                entry_price *= (1 - slippage_pct)
                            else:
                                entry_price *= (1 + slippage_pct)
                            entry_slip = abs(entry_price - raw_entry)
                        else:
                            entry_slip = 0.0

                        risk_per_share = abs(entry_price - stop_price)
                        if risk_per_share <= 0:
                            continue

                        # Position sizing
                        if sizing_method == "fixed_dollar":
                            fixed_amt = float(run.fixed_dollar_amount or 10000)
                            shares = int(fixed_amt / entry_price)
                        elif sizing_method == "fixed_shares":
                            shares = run.fixed_shares_amount or 100
                        else:  # percent_risk
                            position_risk = current_equity * risk_pct
                            shares = int(position_risk / risk_per_share)

                        if shares <= 0:
                            continue

                        day_signals.append({
                            "stock": stock,
                            "sig": sig,
                            "entry_price": entry_price,
                            "stop_price": stop_price,
                            "target_price": target_price,
                            "is_short": is_short,
                            "shares": shares,
                            "next_day": next_day,
                            "current_day": current_day,
                            "entry_slip": entry_slip,
                        })

                # Sort by confidence (highest first) and enforce max positions
                day_signals.sort(key=lambda s: s["sig"]["composite_score"], reverse=True)

                for entry in day_signals:
                    if len(open_positions) >= max_positions:
                        break

                    # Skip if already in position for this stock (may have been added this iteration)
                    if any(p.stock_id == entry["stock"].pk for p in open_positions):
                        continue

                    # Calculate entry commission
                    entry_comm = self._calc_commission(
                        comm_model, comm_value, entry["shares"], entry["entry_price"]
                    )
                    entry_slip_cost = entry["entry_slip"] * entry["shares"]

                    pos = _OpenPosition(
                        stock_id=entry["stock"].pk,
                        ticker=entry["stock"].ticker,
                        setup_type=entry["sig"]["setup_type"],
                        signal_date=entry["current_day"],
                        entry_date=entry["next_day"],
                        entry_price=entry["entry_price"],
                        stop_price=entry["stop_price"],
                        target_price=entry["target_price"],
                        shares=entry["shares"],
                        is_short=entry["is_short"],
                        confidence_score=entry["sig"]["composite_score"],
                    )
                    pos.commission = entry_comm
                    pos.slippage_cost = entry_slip_cost
                    pos.original_shares = entry["shares"]
                    current_equity -= entry_comm
                    open_positions.append(pos)

            # Record equity
            equity_history.append({
                "date": current_day.isoformat(),
                "equity": round(current_equity, 2),
            })

        # Close any remaining positions at last day's close
        if open_positions:
            last_day = trading_days[-1]
            for pos in open_positions:
                bar = all_bar_data.get(pos.stock_id, {}).get(last_day)
                exit_price = bar["close"] if bar else pos.entry_price

                if slippage_pct > 0:
                    raw_exit = exit_price
                    if pos.is_short:
                        exit_price *= (1 + slippage_pct)
                    else:
                        exit_price *= (1 - slippage_pct)
                    pos.slippage_cost += abs(exit_price - raw_exit) * pos.shares

                pnl = self._calc_pnl_raw(pos.is_short, pos.entry_price, exit_price, pos.shares)
                comm = self._calc_commission(comm_model, comm_value, pos.shares, exit_price)
                pos.commission += comm

                closed_trades.append(self._build_trade_dict(
                    pos, last_day, exit_price, "END_OF_PERIOD",
                    pos.shares, pnl, pos.commission, pos.slippage_cost,
                ))
                current_equity += pnl - comm

        # Persist trades
        if closed_trades:
            trade_objects = [
                BacktestTrade(
                    run=run,
                    stock_id=t["stock_id"],
                    setup_type=t["setup_type"],
                    signal_date=t["signal_date"],
                    entry_date=t["entry_date"],
                    entry_price=Decimal(str(t["entry_price"])),
                    stop_price=Decimal(str(t["stop_price"])),
                    target_price=Decimal(str(t["target_price"])),
                    exit_date=t["exit_date"],
                    exit_price=Decimal(str(t["exit_price"])),
                    exit_reason=t["exit_reason"],
                    shares=t["shares"],
                    pnl=Decimal(str(t["pnl"])),
                    r_multiple=Decimal(str(t["r_multiple"])),
                    confidence_score=Decimal(str(t["confidence_score"])),
                    is_short=t["is_short"],
                    commission=Decimal(str(round(t["commission"], 4))),
                    slippage_cost=Decimal(str(round(t["slippage_cost"], 4))),
                    net_pnl=Decimal(str(round(t["net_pnl"], 2))),
                    hold_days=t["hold_days"],
                    direction="short" if t["is_short"] else "long",
                )
                for t in closed_trades
            ]
            BacktestTrade.objects.bulk_create(trade_objects)

        # Compute analytics and save to run
        analytics = BacktestAnalyticsService.compute(
            closed_trades, equity_history, float(run.initial_capital),
            benchmark_data=benchmark_data,
            positions_per_day=positions_per_day,
            total_trading_days=len(trading_days),
        )

        # Monte Carlo simulation
        if run.monte_carlo_enabled and closed_trades:
            from apps.backtests.services.monte_carlo import run_monte_carlo
            mc_results = run_monte_carlo(
                closed_trades,
                float(run.initial_capital),
                num_simulations=run.monte_carlo_simulations,
            )
            analytics["monte_carlo_results"] = mc_results

        # Walk-Forward analysis
        if run.walk_forward_enabled and closed_trades:
            from apps.backtests.services.walk_forward import run_walk_forward
            wf_results = run_walk_forward(
                closed_trades,
                equity_history,
                float(run.initial_capital),
                start_date=run.start_date,
                end_date=run.end_date,
                in_sample_months=run.wf_in_sample_months,
                out_of_sample_months=run.wf_out_of_sample_months,
            )
            analytics["walk_forward_results"] = wf_results

        self._save_analytics(run, analytics)

        logger.info(
            "Backtest #%d complete: %d trades, %.2f%% win rate, %.2f%% return.",
            run.pk,
            analytics["total_trades"],
            analytics["win_rate"],
            analytics["total_return_pct"],
        )

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------

    def _resolve_universe(self, run: BacktestRun) -> list:
        """Resolve stock universe with min price/volume filters."""
        from django.db.models import Avg, Q

        base_filter = Q(is_active=True)
        if run.stock_universe_mode == "watchlist":
            base_filter &= Q(watchlistitem__watchlist_id__in=run.watchlist_ids)
        elif run.stock_universe_mode == "custom":
            base_filter &= Q(ticker__in=run.custom_tickers)
        else:
            base_filter &= Q(is_sp500=True)

        # Apply min price/volume filters via recent bars
        min_price = float(run.min_price)
        min_vol = run.min_avg_volume

        stocks = list(
            Stock.objects.filter(base_filter)
            .distinct()
            .values_list("pk", "ticker", named=True)
        )

        if min_price > 0 or min_vol > 0:
            # Filter by checking recent average price/volume from DailyBar
            from datetime import timedelta
            cutoff = run.end_date - timedelta(days=30)
            stock_ids = [s.pk for s in stocks]

            valid_ids = set()
            stats = (
                DailyBar.objects.filter(stock_id__in=stock_ids, time__gte=cutoff, time__lte=run.end_date)
                .values("stock_id")
                .annotate(avg_close=Avg("close"), avg_vol=Avg("volume"))
            )
            for stat in stats:
                avg_close = float(stat["avg_close"] or 0)
                avg_vol = float(stat["avg_vol"] or 0)
                if avg_close >= min_price and avg_vol >= min_vol:
                    valid_ids.add(stat["stock_id"])

            stocks = [s for s in stocks if s.pk in valid_ids]

        return stocks

    def _load_all_bars(
        self,
        stocks: list,
        trading_days: list[date],
    ) -> dict[int, dict[date, dict]]:
        """
        Batch-load all bars for all stocks covering lookback + range.

        Returns: {stock_id: {date: {open, high, low, close, volume, ...}}}
        """
        from datetime import timedelta

        earliest = trading_days[0] - timedelta(days=LOOKBACK_BARS * 2)
        latest = trading_days[-1]
        stock_ids = [s.pk for s in stocks]

        bars_qs = (
            DailyBar.objects.filter(
                stock_id__in=stock_ids,
                time__gte=earliest,
                time__lte=latest,
            )
            .values(
                "stock_id",
                "time",
                "open",
                "high",
                "low",
                "close",
                "volume",
                "ema_9",
                "ema_20",
                "ema_50",
                "ema_200",
                "rsi_14",
                "macd_line",
                "macd_signal",
                "macd_histogram",
                "bb_upper",
                "bb_middle",
                "bb_lower",
                "atr_14",
                "volume_sma_20",
                "relative_volume",
            )
            .order_by("stock_id", "time")
        )

        result: dict[int, dict[date, dict]] = defaultdict(dict)
        for bar in bars_qs.iterator(chunk_size=5000):
            # Convert Decimals to float
            row = {}
            for k, v in bar.items():
                if k == "stock_id":
                    continue
                elif isinstance(v, Decimal):
                    row[k] = float(v)
                else:
                    row[k] = v
            result[bar["stock_id"]][bar["time"]] = row

        return dict(result)

    def _load_benchmark(
        self,
        ticker: str,
        trading_days: list[date],
    ) -> dict[date, dict]:
        """Load benchmark daily bars (e.g., SPY) for the backtest period."""
        benchmark_stock = Stock.objects.filter(ticker=ticker.upper()).first()
        if not benchmark_stock:
            return {}

        bars = (
            DailyBar.objects.filter(
                stock=benchmark_stock,
                time__gte=trading_days[0],
                time__lte=trading_days[-1],
            )
            .values("time", "open", "high", "low", "close", "volume")
            .order_by("time")
        )

        result = {}
        for bar in bars:
            row = {}
            for k, v in bar.items():
                if isinstance(v, Decimal):
                    row[k] = float(v)
                else:
                    row[k] = v
            result[bar["time"]] = row

        return result

    def _detect_signals(
        self,
        stock_id: int,
        ticker: str,
        scan_date: date,
        all_bar_data: dict,
    ) -> list[dict]:
        """Run selected detectors on the lookback window ending at scan_date."""
        stock_bars = all_bar_data.get(stock_id, {})
        if not stock_bars:
            return []

        # Build a DataFrame from the last LOOKBACK_BARS up to scan_date
        dates = sorted(d for d in stock_bars if d <= scan_date)
        dates = dates[-LOOKBACK_BARS:]

        if len(dates) < 20:  # Need minimum bars
            return []

        rows = [stock_bars[d] for d in dates]
        df = pd.DataFrame(rows)

        # Ensure correct columns exist
        for col in BAR_COLUMNS:
            if col not in df.columns:
                df[col] = None

        # Convert to numeric
        for col in df.columns:
            if col != "time":
                df[col] = pd.to_numeric(df[col], errors="coerce")

        df = df.sort_values("time").reset_index(drop=True)

        signals = []
        for setup_type, detector in self.selected_detectors.items():
            try:
                result: PatternResult = detector.detect(df, ticker)
                if not result.detected:
                    continue

                scores = self.scorer.score(result, setup_type)
                signals.append({
                    "setup_type": setup_type,
                    "composite_score": scores["composite_score"],
                    "risk_reward_ratio": scores["risk_reward_ratio"],
                    "entry": result.suggested_entry,
                    "stop": result.suggested_stop,
                    "target": result.suggested_target,
                })
            except Exception:
                logger.debug(
                    "Error detecting %s for %s on %s.",
                    setup_type, ticker, scan_date,
                    exc_info=True,
                )
                continue

        return signals

    @staticmethod
    def _check_exit(
        pos: _OpenPosition,
        bar: dict,
        max_hold: int,
        is_last_day: bool,
        gap_slippage: bool = True,
        trailing_method: str = "none",
    ) -> Optional[dict]:
        """Check if a position should be exited on this bar."""
        high = bar["high"]
        low = bar["low"]
        close = bar["close"]
        open_price = bar["open"]

        if pos.is_short:
            # Gap slippage: if open > stop, fill at open (worse for short)
            if gap_slippage and open_price >= pos.stop_price:
                return {"exit_price": open_price, "reason": "STOP_HIT"}
            if gap_slippage and open_price <= pos.target_price:
                return {"exit_price": open_price, "reason": "TARGET_HIT"}

            stop_hit = high >= pos.stop_price
            target_hit = low <= pos.target_price
        else:
            # Gap slippage: if open < stop, fill at open (worse for long)
            if gap_slippage and open_price <= pos.stop_price:
                return {"exit_price": open_price, "reason": "STOP_HIT"}
            if gap_slippage and open_price >= pos.target_price:
                return {"exit_price": open_price, "reason": "TARGET_HIT"}

            stop_hit = low <= pos.stop_price
            target_hit = high >= pos.target_price

        # Both hit same bar → conservative: assume stop
        if stop_hit and target_hit:
            return {"exit_price": pos.stop_price, "reason": "STOP_HIT"}
        if stop_hit:
            return {"exit_price": pos.stop_price, "reason": "STOP_HIT"}
        if target_hit:
            return {"exit_price": pos.target_price, "reason": "TARGET_HIT"}

        if pos.days_held >= max_hold:
            return {"exit_price": close, "reason": "MAX_HOLD"}

        if is_last_day:
            return {"exit_price": close, "reason": "END_OF_PERIOD"}

        return None

    @staticmethod
    def _update_trailing_stop(
        pos: _OpenPosition,
        bar: dict,
        all_bar_data: dict,
        trailing_method: str,
        trailing_atr_mult: float,
        trailing_pct_val: float,
    ) -> None:
        """Update trailing stop for a position. Stop only moves favorably."""
        if trailing_method == "pct_trail":
            if pos.is_short:
                new_stop = pos.lowest_low * (1 + trailing_pct_val)
                if new_stop < pos.stop_price:
                    pos.stop_price = new_stop
            else:
                new_stop = pos.highest_high * (1 - trailing_pct_val)
                if new_stop > pos.stop_price:
                    pos.stop_price = new_stop
        elif trailing_method == "atr_trail":
            atr = bar.get("atr_14")
            if atr and atr > 0:
                if pos.is_short:
                    new_stop = pos.lowest_low + atr * trailing_atr_mult
                    if new_stop < pos.stop_price:
                        pos.stop_price = new_stop
                else:
                    new_stop = pos.highest_high - atr * trailing_atr_mult
                    if new_stop > pos.stop_price:
                        pos.stop_price = new_stop

    @staticmethod
    def _calc_pnl_raw(is_short: bool, entry: float, exit_price: float, shares: int) -> float:
        """Calculate raw P&L."""
        if is_short:
            return (entry - exit_price) * shares
        return (exit_price - entry) * shares

    @staticmethod
    def _calc_commission(model: str, value: float, shares: int, price: float) -> float:
        """Calculate commission for a trade leg."""
        if model == "none" or value <= 0:
            return 0.0
        if model == "per_share":
            return value * shares
        if model == "flat":
            return value
        if model == "pct":
            return (value / 100.0) * price * shares
        return 0.0

    @staticmethod
    def _build_trade_dict(
        pos: _OpenPosition,
        exit_date: date,
        exit_price: float,
        exit_reason: str,
        shares: int,
        pnl: float,
        commission: float,
        slippage_cost: float,
    ) -> dict:
        """Build a trade dict from position data."""
        risk_per_share = abs(pos.entry_price - pos.stop_price)
        r_mult = pnl / (shares * risk_per_share) if risk_per_share > 0 else 0
        net_pnl = pnl - commission

        return {
            "stock_id": pos.stock_id,
            "setup_type": pos.setup_type,
            "signal_date": pos.signal_date,
            "entry_date": pos.entry_date,
            "entry_price": pos.entry_price,
            "stop_price": pos.stop_price,
            "target_price": pos.target_price,
            "exit_date": exit_date,
            "exit_price": round(exit_price, 4),
            "exit_reason": exit_reason,
            "shares": shares,
            "pnl": round(pnl, 2),
            "r_multiple": round(r_mult, 2),
            "confidence_score": pos.confidence_score,
            "is_short": pos.is_short,
            "commission": commission,
            "slippage_cost": slippage_cost,
            "net_pnl": round(net_pnl, 2),
            "hold_days": pos.days_held,
        }

    @staticmethod
    def _save_analytics(run: BacktestRun, analytics: dict) -> None:
        """Save all analytics results to the BacktestRun model."""
        # Existing fields
        run.total_trades = analytics["total_trades"]
        run.win_count = analytics["win_count"]
        run.loss_count = analytics["loss_count"]
        run.win_rate = Decimal(str(analytics["win_rate"]))
        run.profit_factor = Decimal(str(analytics["profit_factor"]))
        run.avg_r_multiple = Decimal(str(analytics["avg_r_multiple"]))
        run.max_drawdown_pct = Decimal(str(analytics["max_drawdown_pct"]))
        run.total_return_pct = Decimal(str(analytics["total_return_pct"]))
        run.sharpe_ratio = Decimal(str(analytics["sharpe_ratio"]))
        run.equity_curve = analytics["equity_curve"]
        run.performance_by_setup = analytics["performance_by_setup"]
        run.monthly_returns = analytics["monthly_returns"]

        # New scalar metrics
        for field in [
            "cagr", "sortino_ratio", "calmar_ratio", "max_drawdown_duration_days",
            "recovery_factor", "expectancy_r", "expectancy_dollars",
            "payoff_ratio", "largest_win", "largest_loss",
            "avg_hold_winners", "avg_hold_losers",
            "max_consecutive_wins", "max_consecutive_losses",
            "sqn", "exposure_pct", "total_commissions", "total_slippage_cost",
            "alpha", "beta", "gross_profit", "gross_loss",
        ]:
            val = analytics.get(field)
            if val is not None and not isinstance(val, (dict, list)):
                setattr(run, field, Decimal(str(val)) if isinstance(val, float) else val)

        # New JSON blobs
        for field in [
            "drawdown_series", "benchmark_curve", "yearly_returns",
            "trade_distribution", "rolling_sharpe",
            "monte_carlo_results", "walk_forward_results",
        ]:
            val = analytics.get(field)
            if val is not None:
                setattr(run, field, val)

        run.progress_pct = 100
        run.save()
