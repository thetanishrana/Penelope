"""
Mean-reversion pattern detector.

Identifies oversold bounce opportunities where a stock has become deeply
oversold (RSI <= 30, below Bollinger lower band) but remains in a
long-term uptrend (above EMA 200), and prints a reversal candle.
"""

from __future__ import annotations

import logging

import pandas as pd

from apps.setups.services.pattern_detectors.base import (
    BasePatternDetector,
    PatternResult,
)

logger = logging.getLogger(__name__)


class MeanReversionDetector(BasePatternDetector):
    """Detect oversold bounce / mean-reversion opportunity."""

    name = "mean_reversion"

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def detect(self, df: pd.DataFrame, ticker: str) -> PatternResult:
        if not self._has_enough_data(df, min_bars=50):
            return PatternResult(detected=False, explanation="Insufficient data.")

        try:
            last = df.iloc[-1]
        except IndexError:
            return PatternResult(detected=False, explanation="Insufficient data.")

        # ---- Extract values ----
        close = self._f(last, "close")
        open_ = self._f(last, "open")
        high = self._f(last, "high")
        low = self._f(last, "low")
        rsi = self._f(last, "rsi_14")
        bb_lower = self._f(last, "bb_lower")
        bb_middle = self._f(last, "bb_middle")
        ema_200 = self._f(last, "ema_200")
        atr = self._f(last, "atr_14")
        volume = self._f(last, "volume")
        vol_sma = self._f(last, "volume_sma_20")

        if any(v is None for v in [close, open_, high, low, rsi, bb_lower, ema_200]):
            return PatternResult(
                detected=False, explanation="Missing indicator values."
            )

        # ---- Detection logic ----

        # 1. RSI <= 30 (oversold).
        oversold = rsi <= 30.0
        if not oversold:
            return PatternResult(
                detected=False,
                explanation=f"RSI ({rsi:.1f}) not oversold (need <= 30).",
            )

        # 2. Price at or below Bollinger Band lower.
        below_bb = close <= bb_lower
        if not below_bb:
            return PatternResult(
                detected=False,
                explanation="Price not at or below Bollinger lower band.",
            )

        # 3. Price still above EMA 200 (long-term uptrend intact).
        above_ema200 = close > ema_200
        if not above_ema200:
            return PatternResult(
                detected=False,
                explanation="Price below EMA 200; long-term trend not supportive.",
            )

        # 4. Last candle shows reversal: bullish candle OR hammer.
        bullish = close > open_
        body = abs(close - open_)
        lower_wick = min(open_, close) - low
        candle_range = high - low if high > low else 0.001
        # Hammer: small body with long lower wick >= 2x body.
        hammer = lower_wick >= 2.0 * body and body > 0
        reversal_candle = bullish or hammer
        if not reversal_candle:
            return PatternResult(
                detected=False,
                explanation="No reversal candle (bullish close or hammer) detected.",
            )

        # ---- Quality scoring (0-100) ----

        # RSI depth below 30 (+25 max): lower RSI = stronger signal.
        rsi_depth = 30.0 - rsi  # how far below 30
        rsi_score = min(rsi_depth * 2.5, 25.0)
        rsi_score = max(rsi_score, 0.0)

        # Distance below BB lower (+20 max).
        bb_distance = bb_lower - close
        bb_distance_pct = (bb_distance / bb_lower * 100) if bb_lower > 0 else 0
        bb_score = min(bb_distance_pct * 10.0, 20.0)
        bb_score = max(bb_score, 0.0)

        # Still above EMA 200 (+20 max): further above = better.
        ema200_pct = ((close - ema_200) / ema_200 * 100) if ema_200 > 0 else 0
        ema200_score = min(ema200_pct * 2.0, 20.0)
        ema200_score = max(ema200_score, 0.0)

        # Reversal candle quality (+20 max).
        if hammer and bullish:
            candle_score = 20.0
        elif hammer:
            wick_ratio = lower_wick / body if body > 0 else 2.0
            candle_score = min(wick_ratio * 5.0, 18.0)
        elif bullish:
            body_ratio = body / candle_range
            candle_score = min(body_ratio * 15.0, 15.0)
        else:
            candle_score = 0.0
        candle_score = max(candle_score, 0.0)

        # Volume on reversal (+15 max): higher volume = more conviction.
        if vol_sma is not None and vol_sma > 0 and volume is not None:
            rel_vol = volume / vol_sma
        else:
            rel_vol = 1.0
        vol_score = min(rel_vol * 7.5, 15.0)
        vol_score = max(vol_score, 0.0)

        pattern_quality = round(
            rsi_score + bb_score + ema200_score + candle_score + vol_score, 2
        )
        pattern_quality = min(pattern_quality, 100.0)

        # ---- Trade levels ----

        entry = round(close, 4)

        # Stop: below recent swing low (min of last 5 bars low) - 0.5 ATR.
        swing_low = float(df["low"].iloc[-5:].min())
        if atr is not None and atr > 0:
            stop = round(swing_low - 0.5 * atr, 4)
        else:
            stop = round(swing_low * 0.99, 4)  # fallback: 1% below swing low

        if stop >= entry:
            if atr is not None and atr > 0:
                stop = round(entry - atr, 4)
            else:
                stop = round(entry * 0.97, 4)

        risk = entry - stop
        if risk <= 0:
            return PatternResult(
                detected=False,
                explanation="Cannot compute valid risk for trade levels.",
            )

        # Target: BB middle (EMA 20) as first target.
        if bb_middle is not None:
            target = round(float(bb_middle), 4)
        else:
            target = round(entry + 2.0 * risk, 4)

        # Ensure target is above entry.
        if target <= entry:
            target = round(entry + 2.0 * risk, 4)

        # ---- Explanation ----

        candle_desc = "bullish engulfing" if bullish else "hammer"
        if hammer and bullish:
            candle_desc = "bullish hammer"

        explanation = (
            f"{ticker} is deeply oversold with RSI at {rsi:.1f} and price "
            f"({close:.2f}) at or below the Bollinger lower band ({bb_lower:.2f}). "
            f"The stock remains above the EMA 200 ({ema_200:.2f}), indicating the "
            f"long-term uptrend is intact. A {candle_desc} reversal candle printed "
            f"with {rel_vol:.2f}x relative volume. "
            f"Entry at {entry:.2f}, stop at {stop:.2f} (below swing low), "
            f"target at {target:.2f} (Bollinger middle band)."
        )

        features = {
            "rsi_14": round(rsi, 2),
            "bb_lower": round(bb_lower, 4),
            "bb_middle": round(bb_middle, 4) if bb_middle is not None else None,
            "ema_200": round(ema_200, 4),
            "atr_14": round(atr, 4) if atr is not None else None,
            "relative_volume": round(rel_vol, 4),
            "swing_low": round(swing_low, 4),
            "rsi_depth": round(rsi_depth, 2),
            "bb_distance_pct": round(bb_distance_pct, 4),
            "is_hammer": hammer,
            "is_bullish": bullish,
            "rsi_score": round(rsi_score, 2),
            "bb_score": round(bb_score, 2),
            "ema200_score": round(ema200_score, 2),
            "candle_score": round(candle_score, 2),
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
