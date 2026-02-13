"""
Pullback-to-Moving-Average pattern detector.

Identifies stocks in a healthy uptrend that have pulled back to their
20-period EMA, offering a potential continuation entry with favourable
risk/reward.
"""

from __future__ import annotations

import logging

import pandas as pd

from apps.setups.services.pattern_detectors.base import (
    BasePatternDetector,
    PatternResult,
)

logger = logging.getLogger(__name__)


class PullbackMADetector(BasePatternDetector):
    """Detect pullback to moving average in an uptrend."""

    name = "pullback_ma"

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def detect(self, df: pd.DataFrame, ticker: str) -> PatternResult:
        if not self._has_enough_data(df, min_bars=50):
            return PatternResult(detected=False, explanation="Insufficient data.")

        try:
            last = df.iloc[-1]
            prev = df.iloc[-2]
        except IndexError:
            return PatternResult(detected=False, explanation="Insufficient data.")

        # ---- Extract values safely ----
        close = self._f(last, "close")
        open_ = self._f(last, "open")
        low = self._f(last, "low")
        high = self._f(last, "high")
        ema_9 = self._f(last, "ema_9")
        ema_20 = self._f(last, "ema_20")
        ema_50 = self._f(last, "ema_50")
        rsi = self._f(last, "rsi_14")
        atr = self._f(last, "atr_14")
        volume = self._f(last, "volume")
        vol_sma = self._f(last, "volume_sma_20")

        if any(
            v is None
            for v in [close, open_, low, high, ema_9, ema_20, ema_50, rsi, atr]
        ):
            return PatternResult(
                detected=False, explanation="Missing indicator values."
            )

        # ---- Detection logic ----

        # 1. EMA alignment: ema_9 > ema_20 > ema_50 (uptrend)
        ema_aligned = ema_9 > ema_20 > ema_50
        if not ema_aligned:
            return PatternResult(detected=False, explanation="EMAs not aligned.")

        # 2. Price pulled back to within 1 ATR of EMA 20,
        #    or is between EMA 9 and EMA 20.
        distance_to_ema20 = abs(close - ema_20)
        near_ema20 = distance_to_ema20 <= atr
        between_emas = ema_20 <= close <= ema_9
        pullback_condition = near_ema20 or between_emas
        if not pullback_condition:
            return PatternResult(
                detected=False,
                explanation="Price not near EMA 20 pullback zone.",
            )

        # 3. Last candle shows bullish bounce: close > open, low near EMA 20.
        bullish_candle = close > open_
        low_near_ema20 = abs(low - ema_20) <= atr
        bounce = bullish_candle and low_near_ema20
        if not bounce:
            return PatternResult(
                detected=False,
                explanation="No bullish bounce candle at EMA 20.",
            )

        # 4. Volume not excessive (< 2x average) -- healthy pullback.
        if vol_sma is not None and vol_sma > 0:
            relative_vol = volume / vol_sma if volume is not None else 1.0
        else:
            relative_vol = 1.0  # assume normal when unavailable
        volume_ok = relative_vol < 2.0
        if not volume_ok:
            return PatternResult(
                detected=False,
                explanation="Volume too high for a healthy pullback.",
            )

        # 5. RSI between 40-65.
        rsi_ok = 40.0 <= rsi <= 65.0
        if not rsi_ok:
            return PatternResult(
                detected=False,
                explanation=f"RSI ({rsi:.1f}) outside 40-65 pullback sweet spot.",
            )

        # ---- Quality scoring (0-100) ----

        # EMA alignment strength (+30 max): larger spread = stronger trend.
        ema_spread_pct = ((ema_9 - ema_50) / ema_50 * 100) if ema_50 != 0 else 0
        ema_score = min(ema_spread_pct * 3.0, 30.0)
        ema_score = max(ema_score, 0.0)

        # Proximity to EMA 20 (+25 max): closer = better.
        proximity_pct = (distance_to_ema20 / atr) if atr > 0 else 1.0
        proximity_score = max(25.0 * (1.0 - proximity_pct), 0.0)

        # Bounce candle quality (+20 max): body size relative to range.
        body = abs(close - open_)
        candle_range = high - low if high > low else 0.001
        body_ratio = body / candle_range
        bounce_score = min(body_ratio * 20.0, 20.0)

        # RSI in sweet spot (+15 max): centred on 52.5 is ideal.
        rsi_distance = abs(rsi - 52.5)
        rsi_score = max(15.0 * (1.0 - rsi_distance / 12.5), 0.0)

        # Volume confirmation (+10 max): moderate volume is best (0.8-1.5x).
        if 0.8 <= relative_vol <= 1.5:
            vol_score = 10.0
        elif relative_vol < 0.8:
            vol_score = max(relative_vol / 0.8 * 10.0, 0.0)
        else:
            vol_score = max(10.0 * (1.0 - (relative_vol - 1.5) / 0.5), 0.0)

        pattern_quality = round(
            ema_score + proximity_score + bounce_score + rsi_score + vol_score, 2
        )
        pattern_quality = min(pattern_quality, 100.0)

        # ---- Trade levels ----

        entry = round(close, 4)

        # Stop: below EMA 50 or recent swing low (whichever is closer to entry).
        recent_swing_low = float(df["low"].iloc[-10:].min())
        stop_ema50 = ema_50
        stop_candidates = [s for s in [stop_ema50, recent_swing_low] if s < entry]
        if stop_candidates:
            stop = round(max(stop_candidates), 4)  # closest to entry
        else:
            stop = round(entry - atr, 4)

        # Ensure stop is strictly below entry to avoid zero-risk division.
        if stop >= entry:
            stop = round(entry - atr, 4)

        risk = entry - stop
        if risk <= 0:
            return PatternResult(
                detected=False,
                explanation="Cannot compute valid risk for trade levels.",
            )

        # Target: recent swing high (last 20 bars), or prior high + ATR extension.
        recent_swing_high = float(df["high"].iloc[-20:].max())
        # Use the higher of: swing high, or EMA 9 + 1.5 ATR (trend extension).
        trend_target = ema_9 + 1.5 * atr
        target_candidate = max(recent_swing_high, trend_target)
        # Ensure target gives at least 1.5:1 R:R.
        min_target = entry + 1.5 * risk
        target = round(max(target_candidate, min_target), 4)

        rr_ratio = (target - entry) / risk

        # ---- Explanation ----

        explanation = (
            f"{ticker} is in a healthy uptrend with EMAs aligned "
            f"(EMA 9={ema_9:.2f} > EMA 20={ema_20:.2f} > EMA 50={ema_50:.2f}). "
            f"Price pulled back to within {distance_to_ema20:.2f} of the EMA 20 "
            f"and printed a bullish bounce candle. RSI at {rsi:.1f} confirms the "
            f"stock is not overbought. Relative volume of {relative_vol:.2f}x "
            f"suggests a healthy, orderly pullback. "
            f"Entry at {entry:.2f}, stop at {stop:.2f}, "
            f"target at {target:.2f} for a {rr_ratio:.1f}:1 reward-to-risk ratio."
        )

        features = {
            "ema_9": round(ema_9, 4),
            "ema_20": round(ema_20, 4),
            "ema_50": round(ema_50, 4),
            "rsi_14": round(rsi, 2),
            "atr_14": round(atr, 4),
            "relative_volume": round(relative_vol, 4),
            "distance_to_ema20": round(distance_to_ema20, 4),
            "ema_spread_pct": round(ema_spread_pct, 4),
            "body_ratio": round(body_ratio, 4),
            "ema_score": round(ema_score, 2),
            "proximity_score": round(proximity_score, 2),
            "bounce_score": round(bounce_score, 2),
            "rsi_score": round(rsi_score, 2),
            "vol_score": round(vol_score, 2),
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

    # ------------------------------------------------------------------
    # Helpers
    # _f() is inherited from BasePatternDetector
