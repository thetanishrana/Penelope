"""
Service for suggesting stop-loss and target price levels.

Uses technical indicators (ATR, EMAs, swing lows/highs) from DailyBar
to generate intelligent level suggestions based on setup type.
"""

from decimal import Decimal, ROUND_HALF_UP

from apps.market_data.models import DailyBar, Stock


class SuggestLevelsService:
    """Suggest stop-loss and target-price levels for a given stock and entry."""

    LOOKBACK_BARS = 20  # bars for swing high/low calculation

    @classmethod
    def suggest(
        cls,
        ticker: str,
        entry_price: Decimal,
        setup_type: str | None = None,
    ) -> dict:
        stock = Stock.objects.get(ticker__iexact=ticker)
        bars = list(
            DailyBar.objects.filter(stock=stock)
            .order_by("-time")[:cls.LOOKBACK_BARS]
        )

        if len(bars) < 5:
            raise ValueError(f"Insufficient price data for {ticker}.")

        latest = bars[0]
        atr = float(latest.atr_14) if latest.atr_14 else None
        ema_20 = float(latest.ema_20) if latest.ema_20 else None
        ema_50 = float(latest.ema_50) if latest.ema_50 else None
        entry = float(entry_price)

        # Swing low/high over lookback period
        lows = [float(b.low) for b in bars]
        highs = [float(b.high) for b in bars]
        swing_low = min(lows)
        swing_high = max(highs)

        # --- Stop suggestion ---
        stop, stop_reason = cls._suggest_stop(
            entry, setup_type, atr, ema_20, swing_low, bars
        )

        # --- Target suggestion ---
        target, target_reason = cls._suggest_target(
            entry, stop, setup_type, atr, ema_20, swing_high
        )

        return {
            "suggested_stop": Decimal(str(round(stop, 4))),
            "suggested_target": Decimal(str(round(target, 4))),
            "stop_reasoning": stop_reason,
            "target_reasoning": target_reason,
        }

    @classmethod
    def _suggest_stop(cls, entry, setup_type, atr, ema_20, swing_low, bars):
        if setup_type == "PULLBACK_MA" and ema_20 and atr:
            stop = ema_20 - 0.5 * atr
            reason = f"Below EMA-20 ({ema_20:.2f}) minus 0.5x ATR ({atr:.2f})"
        elif setup_type == "BREAKOUT" and atr:
            breakout_low = float(bars[0].low)
            stop = min(breakout_low, entry - atr)
            reason = f"Below breakout candle low ({breakout_low:.2f}) or 1x ATR below entry"
        elif atr:
            stop = swing_low - 0.5 * atr
            reason = f"Below {cls.LOOKBACK_BARS}-bar swing low ({swing_low:.2f}) minus 0.5x ATR"
        else:
            stop = swing_low * 0.995
            reason = f"0.5% below {cls.LOOKBACK_BARS}-bar swing low ({swing_low:.2f})"

        # Clamp stop to 1-10% below entry
        max_stop = entry * 0.99   # at most 1% below
        min_stop = entry * 0.90   # at least 10% below
        if stop > max_stop:
            stop = max_stop
            reason += " (clamped to min 1% risk)"
        elif stop < min_stop:
            stop = min_stop
            reason += " (clamped to max 10% risk)"

        return stop, reason

    @classmethod
    def _suggest_target(cls, entry, stop, setup_type, atr, ema_20, swing_high):
        risk = abs(entry - stop)

        if setup_type == "MEAN_REVERSION" and ema_20:
            target = ema_20
            reason = f"Mean reversion to EMA-20 ({ema_20:.2f})"
            if target <= entry:
                target = entry + 2 * risk
                reason = f"EMA-20 below entry; defaulting to 2:1 R:R ({target:.2f})"
        elif setup_type == "BREAKOUT":
            target = entry + 2 * risk
            reason = f"2x risk measured move above entry"
        elif setup_type == "PULLBACK_MA":
            target = min(swing_high, entry + 2 * risk)
            reason = f"Min of swing high ({swing_high:.2f}) and 2x risk"
        else:
            target = entry + 2 * risk
            reason = f"Default 2:1 R:R target"

        return target, reason
