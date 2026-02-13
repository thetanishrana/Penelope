"""
Bearish-engulfing pattern detector.

Identifies bearish engulfing candlestick patterns that occur at key
resistance levels (EMA 50, EMA 200, or Bollinger upper band), providing
a high-probability reversal entry for short positions.
"""

from __future__ import annotations

import logging

import pandas as pd

from apps.setups.services.pattern_detectors.base import (
    BasePatternDetector,
    PatternResult,
)

logger = logging.getLogger(__name__)


class BearishEngulfingDetector(BasePatternDetector):
    """Detect bearish engulfing candle at a resistance level."""

    name = "bearish_engulfing"

    RESISTANCE_PROXIMITY_PCT = 0.02  # within 2% of resistance level

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def detect(self, df: pd.DataFrame, ticker: str) -> PatternResult:
        if not self._has_enough_data(df, min_bars=50):
            return PatternResult(detected=False, explanation="Insufficient data.")

        try:
            today = df.iloc[-1]
            yesterday = df.iloc[-2]
        except IndexError:
            return PatternResult(detected=False, explanation="Insufficient data.")

        # ---- Extract values ----
        t_close = self._f(today, "close")
        t_open = self._f(today, "open")
        t_high = self._f(today, "high")
        t_low = self._f(today, "low")
        t_volume = self._f(today, "volume")

        y_close = self._f(yesterday, "close")
        y_open = self._f(yesterday, "open")
        y_volume = self._f(yesterday, "volume")

        ema_50 = self._f(today, "ema_50")
        ema_200 = self._f(today, "ema_200")
        bb_upper = self._f(today, "bb_upper")
        rsi = self._f(today, "rsi_14")
        atr = self._f(today, "atr_14")

        if any(
            v is None
            for v in [t_close, t_open, t_high, t_low, y_close, y_open]
        ):
            return PatternResult(
                detected=False, explanation="Missing OHLC values."
            )

        # ---- Detection logic ----

        # 1. Yesterday: bullish candle (close > open).
        yesterday_bullish = y_close > y_open
        if not yesterday_bullish:
            return PatternResult(
                detected=False,
                explanation="Yesterday's candle is not bullish.",
            )

        # 2. Today: bearish candle (close < open).
        today_bearish = t_close < t_open
        if not today_bearish:
            return PatternResult(
                detected=False,
                explanation="Today's candle is not bearish.",
            )

        # 3. Today's body engulfs yesterday's body.
        engulfs = t_open > y_close and t_close < y_open
        if not engulfs:
            return PatternResult(
                detected=False,
                explanation="Today's candle does not engulf yesterday's body.",
            )

        # 4. At resistance: near EMA 50, EMA 200, or BB upper (within 2%).
        resistance_levels = {}
        if ema_50 is not None:
            resistance_levels["EMA 50"] = ema_50
        if ema_200 is not None:
            resistance_levels["EMA 200"] = ema_200
        if bb_upper is not None:
            resistance_levels["BB Upper"] = bb_upper

        nearest_resistance_name = None
        nearest_resistance_value = None
        nearest_resistance_distance = float("inf")

        for name, level in resistance_levels.items():
            if level <= 0:
                continue
            distance_pct = abs(t_high - level) / level
            if distance_pct <= self.RESISTANCE_PROXIMITY_PCT:
                if distance_pct < nearest_resistance_distance:
                    nearest_resistance_name = name
                    nearest_resistance_value = level
                    nearest_resistance_distance = distance_pct

        if nearest_resistance_name is None:
            return PatternResult(
                detected=False,
                explanation="Engulfing pattern not near a key resistance level.",
            )

        # 5. Not in a strong uptrend rip: RSI not above 85.
        if rsi is not None and rsi > 85:
            return PatternResult(
                detected=False,
                explanation="RSI extremely overbought; pattern may be absorbed.",
            )

        # ---- Quality scoring (0-100) ----

        # Engulfing ratio: today body / yesterday body (+25 max).
        today_body = abs(t_close - t_open)
        yesterday_body = abs(y_close - y_open)
        if yesterday_body > 0:
            engulf_ratio = today_body / yesterday_body
        else:
            engulf_ratio = 2.0
        engulf_score = min(engulf_ratio * 10.0, 25.0)

        # Resistance proximity (+25 max): closer = better.
        proximity_score = max(
            25.0 * (1.0 - nearest_resistance_distance / self.RESISTANCE_PROXIMITY_PCT),
            0.0,
        )

        # Trend context: RSI elevated, near overbought (+20 max).
        if rsi is not None:
            if 60.0 <= rsi <= 80.0:
                trend_score = 20.0
            elif rsi > 80.0:
                trend_score = max(20.0 - (rsi - 80.0), 10.0)
            elif 50.0 <= rsi < 60.0:
                trend_score = 10.0 + (rsi - 50.0)
            else:
                trend_score = max(rsi * 0.2, 0.0)
        else:
            trend_score = 10.0

        # Volume confirmation: today vol > yesterday vol (+15 max).
        if (
            t_volume is not None
            and y_volume is not None
            and y_volume > 0
        ):
            vol_ratio = t_volume / y_volume
            vol_score = min(vol_ratio * 7.5, 15.0)
            vol_score = max(vol_score, 0.0)
        else:
            vol_score = 7.5

        # RSI in overbought zone (+15 max): best when 65-80.
        if rsi is not None:
            if 65.0 <= rsi <= 80.0:
                rsi_score = 15.0
            elif rsi > 80.0:
                rsi_score = max(15.0 - (rsi - 80.0) * 0.5, 5.0)
            elif 50.0 <= rsi < 65.0:
                rsi_score = (rsi - 50.0)
            else:
                rsi_score = 0.0
        else:
            rsi_score = 7.5

        pattern_quality = round(
            engulf_score + proximity_score + trend_score + vol_score + rsi_score,
            2,
        )
        pattern_quality = min(pattern_quality, 100.0)

        # ---- Trade levels (SHORT: entry at close, stop above high, target below) ----

        entry = round(t_close, 4)

        # Stop: above the engulfing candle high + 0.25 ATR.
        engulfing_high = t_high
        if atr is not None and atr > 0:
            stop = round(engulfing_high + 0.25 * atr, 4)
        else:
            stop = round(engulfing_high * 1.01, 4)

        if stop <= entry:
            if atr is not None and atr > 0:
                stop = round(entry + atr, 4)
            else:
                stop = round(entry * 1.03, 4)

        risk = stop - entry
        if risk <= 0:
            return PatternResult(
                detected=False,
                explanation="Cannot compute valid risk for trade levels.",
            )

        # Target: prior swing low (last 20 bars), or support level.
        recent_swing_low = float(df["low"].iloc[-20:].min())
        ema_20 = self._f(today, "ema_20")
        target_candidates = [recent_swing_low]
        if ema_20 is not None and ema_20 < entry:
            target_candidates.append(ema_20)
        if atr is not None and atr > 0:
            target_candidates.append(entry - 2.5 * atr)
        target_candidate = min(target_candidates)
        # Ensure at least 1.5:1 R:R.
        min_target = entry - 1.5 * risk
        target = round(min(target_candidate, min_target), 4)

        rr_ratio = (entry - target) / risk

        # ---- Explanation ----

        explanation = (
            f"{ticker} printed a bearish engulfing candle at the "
            f"{nearest_resistance_name} ({nearest_resistance_value:.2f}). "
            f"Yesterday's bullish candle (O={y_open:.2f}, C={y_close:.2f}) "
            f"was fully engulfed by today's bearish candle "
            f"(O={t_open:.2f}, C={t_close:.2f}) with an engulfing ratio of "
            f"{engulf_ratio:.2f}x. "
        )
        if t_volume is not None and y_volume is not None and y_volume > 0:
            explanation += (
                f"Volume increased {t_volume / y_volume:.1f}x vs yesterday. "
            )
        if rsi is not None:
            explanation += f"RSI at {rsi:.1f}. "
        explanation += (
            f"Short entry at {entry:.2f}, stop at {stop:.2f} (above engulfing high), "
            f"target at {target:.2f} for a {rr_ratio:.1f}:1 reward-to-risk ratio."
        )

        features = {
            "engulf_ratio": round(engulf_ratio, 4),
            "nearest_resistance": nearest_resistance_name,
            "nearest_resistance_value": round(nearest_resistance_value, 4),
            "resistance_distance_pct": round(nearest_resistance_distance * 100, 4),
            "today_body": round(today_body, 4),
            "yesterday_body": round(yesterday_body, 4),
            "ema_50": round(ema_50, 4) if ema_50 is not None else None,
            "ema_200": round(ema_200, 4) if ema_200 is not None else None,
            "bb_upper": round(bb_upper, 4) if bb_upper is not None else None,
            "rsi_14": round(rsi, 2) if rsi is not None else None,
            "atr_14": round(atr, 4) if atr is not None else None,
            "volume_ratio": (
                round(t_volume / y_volume, 4)
                if t_volume is not None and y_volume is not None and y_volume > 0
                else None
            ),
            "engulf_score": round(engulf_score, 2),
            "proximity_score": round(proximity_score, 2),
            "trend_score": round(trend_score, 2),
            "vol_score": round(vol_score, 2),
            "rsi_score": round(rsi_score, 2),
        }

        return PatternResult(
            detected=True,
            pattern_quality=pattern_quality,
            suggested_entry=entry,
            suggested_stop=stop,
            suggested_target=target,
            explanation=explanation,
            features=features,
        )
