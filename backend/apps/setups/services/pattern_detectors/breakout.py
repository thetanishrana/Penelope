"""
Breakout pattern detector.

Identifies stocks that have broken out above a recent consolidation range
on elevated volume, signalling potential continuation of a new trend leg.
"""

from __future__ import annotations

import logging

import pandas as pd

from apps.setups.services.pattern_detectors.base import (
    BasePatternDetector,
    PatternResult,
)

logger = logging.getLogger(__name__)


class BreakoutDetector(BasePatternDetector):
    """Detect breakout above a consolidation range."""

    name = "breakout"

    CONSOLIDATION_BARS = 20

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def detect(self, df: pd.DataFrame, ticker: str) -> PatternResult:
        min_required = self.CONSOLIDATION_BARS + 1  # need the consolidation window + last bar
        if not self._has_enough_data(df, min_bars=min_required):
            return PatternResult(detected=False, explanation="Insufficient data.")

        try:
            last = df.iloc[-1]
        except IndexError:
            return PatternResult(detected=False, explanation="Insufficient data.")

        # ---- Extract last-bar values ----
        close = self._f(last, "close")
        open_ = self._f(last, "open")
        high = self._f(last, "high")
        low = self._f(last, "low")
        volume = self._f(last, "volume")
        ema_20 = self._f(last, "ema_20")
        ema_50 = self._f(last, "ema_50")
        rsi = self._f(last, "rsi_14")
        rel_vol = self._f(last, "relative_volume")
        vol_sma = self._f(last, "volume_sma_20")

        if any(v is None for v in [close, open_, high, low, ema_20]):
            return PatternResult(
                detected=False, explanation="Missing indicator values."
            )

        # Compute relative volume from raw data if the field is unavailable.
        if rel_vol is None and volume is not None and vol_sma is not None and vol_sma > 0:
            rel_vol = volume / vol_sma
        if rel_vol is None:
            rel_vol = 1.0  # default when truly unavailable

        # ---- Consolidation range (last 20 bars EXCLUDING the final bar) ----
        consol = df.iloc[-(self.CONSOLIDATION_BARS + 1) : -1]
        range_high = float(consol["high"].max())
        range_low = float(consol["low"].min())

        if range_low <= 0:
            return PatternResult(
                detected=False, explanation="Invalid consolidation range."
            )

        range_width = range_high - range_low
        range_pct = range_width / range_low

        # ---- Detection logic ----

        # 1. Consolidation is "tight": width < 15 % of range_low.
        tight = range_pct < 0.15
        if not tight:
            return PatternResult(
                detected=False,
                explanation=(
                    f"Consolidation too wide ({range_pct:.1%}). "
                    f"Need < 15% for a clean breakout."
                ),
            )

        # 2. Last bar closes above the range high.
        breakout = close > range_high
        if not breakout:
            return PatternResult(
                detected=False,
                explanation="Close did not break above consolidation high.",
            )

        # 3. Relative volume > 1.5 (volume confirmation).
        vol_confirmed = rel_vol > 1.5
        if not vol_confirmed:
            return PatternResult(
                detected=False,
                explanation=f"Relative volume ({rel_vol:.2f}x) below 1.5x threshold.",
            )

        # 4. Price above EMA 20 (trend support).
        above_ema20 = close > ema_20
        if not above_ema20:
            return PatternResult(
                detected=False,
                explanation="Price below EMA 20; no trend support.",
            )

        # 5. Not overextended: close < range_high * 1.03.
        overextended = close > range_high * 1.03
        if overextended:
            return PatternResult(
                detected=False,
                explanation=(
                    f"Breakout overextended ({((close / range_high) - 1) * 100:.1f}% "
                    f"above range high). Maximum 3%."
                ),
            )

        # ---- Quality scoring (0-100) ----

        # Consolidation tightness (+25 max): tighter = better.
        # Best at 5% range, worst at 15%.
        tightness_score = max(25.0 * (1.0 - range_pct / 0.15), 0.0)

        # Volume surge magnitude (+25 max).
        vol_surge_score = min((rel_vol - 1.0) * 25.0, 25.0)
        vol_surge_score = max(vol_surge_score, 0.0)

        # Clean break above level (+20 max): close solidly above range_high.
        break_pct = (close - range_high) / range_high if range_high > 0 else 0
        clean_break_score = min(break_pct * 1000.0, 20.0)  # 2% break = 20 pts
        clean_break_score = max(clean_break_score, 0.0)

        # Trend alignment: price > EMA 50 (+15 max).
        if ema_50 is not None and ema_50 > 0:
            above_ema50 = close > ema_50
            ema50_pct = ((close - ema_50) / ema_50) * 100 if above_ema50 else 0
            trend_score = min(ema50_pct * 1.5, 15.0) if above_ema50 else 0.0
        else:
            trend_score = 7.5  # neutral when unavailable

        # RSI momentum (+15 max): RSI above 50 signals momentum.
        if rsi is not None:
            if rsi >= 50:
                rsi_score = min((rsi - 50) * 0.3, 15.0)
            else:
                rsi_score = 0.0
        else:
            rsi_score = 7.5  # neutral

        pattern_quality = round(
            tightness_score + vol_surge_score + clean_break_score + trend_score + rsi_score,
            2,
        )
        pattern_quality = min(pattern_quality, 100.0)

        # ---- Trade levels ----

        entry = round(close, 4)

        # Stop: range_low or EMA 20, whichever is higher.
        stop_candidates = [s for s in [range_low, ema_20] if s is not None and s < entry]
        if stop_candidates:
            stop = round(max(stop_candidates), 4)
        else:
            atr = self._f(last, "atr_14")
            stop = round(entry - (atr if atr and atr > 0 else entry * 0.03), 4)

        if stop >= entry:
            atr = self._f(last, "atr_14")
            stop = round(entry - (atr if atr and atr > 0 else entry * 0.03), 4)

        risk = entry - stop
        if risk <= 0:
            return PatternResult(
                detected=False,
                explanation="Cannot compute valid risk for trade levels.",
            )

        # Target: measured move = range width added to breakout point.
        target = round(entry + range_width, 4)

        # ---- Explanation ----

        explanation = (
            f"{ticker} broke out above a {self.CONSOLIDATION_BARS}-day "
            f"consolidation range ({range_low:.2f} - {range_high:.2f}, "
            f"width {range_pct:.1%}). Close at {close:.2f} is above the "
            f"range high with {rel_vol:.2f}x relative volume confirming the move. "
            f"Price is above the EMA 20 ({ema_20:.2f})"
        )
        if ema_50 is not None:
            explanation += f" and EMA 50 ({ema_50:.2f})"
        explanation += (
            f". RSI at {rsi:.1f}. "
            f"Entry at {entry:.2f}, stop at {stop:.2f}, "
            f"target at {target:.2f} (measured move)."
            if rsi is not None
            else (
                f". Entry at {entry:.2f}, stop at {stop:.2f}, "
                f"target at {target:.2f} (measured move)."
            )
        )

        features = {
            "range_high": round(range_high, 4),
            "range_low": round(range_low, 4),
            "range_pct": round(range_pct, 4),
            "relative_volume": round(rel_vol, 4),
            "ema_20": round(ema_20, 4),
            "ema_50": round(ema_50, 4) if ema_50 is not None else None,
            "rsi_14": round(rsi, 2) if rsi is not None else None,
            "tightness_score": round(tightness_score, 2),
            "vol_surge_score": round(vol_surge_score, 2),
            "clean_break_score": round(clean_break_score, 2),
            "trend_score": round(trend_score, 2),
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

    # ------------------------------------------------------------------
    # Helpers
    # _f() is inherited from BasePatternDetector
