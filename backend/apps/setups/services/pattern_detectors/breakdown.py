"""
Breakdown pattern detector.

Identifies stocks that have broken down below a recent consolidation
range on elevated volume, signalling potential continuation of a
downtrend leg. This is the bearish counterpart to the Breakout detector.
"""

from __future__ import annotations

import logging

import pandas as pd

from apps.setups.services.pattern_detectors.base import (
    BasePatternDetector,
    PatternResult,
)

logger = logging.getLogger(__name__)


class BreakdownDetector(BasePatternDetector):
    """Detect breakdown below a consolidation range."""

    name = "breakdown"

    CONSOLIDATION_BARS = 20

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def detect(self, df: pd.DataFrame, ticker: str) -> PatternResult:
        min_required = self.CONSOLIDATION_BARS + 1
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

        # Compute relative volume if unavailable.
        if rel_vol is None and volume is not None and vol_sma is not None and vol_sma > 0:
            rel_vol = volume / vol_sma
        if rel_vol is None:
            rel_vol = 1.0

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

        # 1. Consolidation is "tight": width < 15% of range_low.
        tight = range_pct < 0.15
        if not tight:
            return PatternResult(
                detected=False,
                explanation=(
                    f"Consolidation too wide ({range_pct:.1%}). "
                    f"Need < 15% for a clean breakdown."
                ),
            )

        # 2. Last bar closes below the range low.
        breakdown = close < range_low
        if not breakdown:
            return PatternResult(
                detected=False,
                explanation="Close did not break below consolidation low.",
            )

        # 3. Relative volume > 1.5 (volume confirmation).
        vol_confirmed = rel_vol > 1.5
        if not vol_confirmed:
            return PatternResult(
                detected=False,
                explanation=f"Relative volume ({rel_vol:.2f}x) below 1.5x threshold.",
            )

        # 4. Price below EMA 20 (bearish trend support).
        below_ema20 = close < ema_20
        if not below_ema20:
            return PatternResult(
                detected=False,
                explanation="Price above EMA 20; no bearish trend confirmation.",
            )

        # 5. Not overextended: close > range_low * 0.97 (max 3% below).
        overextended = close < range_low * 0.97
        if overextended:
            return PatternResult(
                detected=False,
                explanation=(
                    f"Breakdown overextended ({((range_low / close) - 1) * 100:.1f}% "
                    f"below range low). Maximum 3%."
                ),
            )

        # ---- Quality scoring (0-100) ----

        # Consolidation tightness (+25 max).
        tightness_score = max(25.0 * (1.0 - range_pct / 0.15), 0.0)

        # Volume surge magnitude (+25 max).
        vol_surge_score = min((rel_vol - 1.0) * 25.0, 25.0)
        vol_surge_score = max(vol_surge_score, 0.0)

        # Clean break below level (+20 max).
        break_pct = (range_low - close) / range_low if range_low > 0 else 0
        clean_break_score = min(break_pct * 1000.0, 20.0)
        clean_break_score = max(clean_break_score, 0.0)

        # Trend alignment: price < EMA 50 (+15 max).
        if ema_50 is not None and ema_50 > 0:
            below_ema50 = close < ema_50
            ema50_pct = ((ema_50 - close) / ema_50) * 100 if below_ema50 else 0
            trend_score = min(ema50_pct * 1.5, 15.0) if below_ema50 else 0.0
        else:
            trend_score = 7.5

        # RSI momentum (+15 max): RSI below 50 confirms bearish momentum.
        if rsi is not None:
            if rsi <= 50:
                rsi_score = min((50 - rsi) * 0.3, 15.0)
            else:
                rsi_score = 0.0
        else:
            rsi_score = 7.5

        pattern_quality = round(
            tightness_score + vol_surge_score + clean_break_score + trend_score + rsi_score,
            2,
        )
        pattern_quality = min(pattern_quality, 100.0)

        # ---- Trade levels (SHORT: entry at close, stop above range, target below) ----

        entry = round(close, 4)

        # Stop: range_high or EMA 20, whichever is lower (tighter stop).
        stop_candidates = [s for s in [range_high, ema_20] if s is not None and s > entry]
        if stop_candidates:
            stop = round(min(stop_candidates), 4)
        else:
            atr = self._f(last, "atr_14")
            stop = round(entry + (atr if atr and atr > 0 else entry * 0.03), 4)

        if stop <= entry:
            atr = self._f(last, "atr_14")
            stop = round(entry + (atr if atr and atr > 0 else entry * 0.03), 4)

        risk = stop - entry
        if risk <= 0:
            return PatternResult(
                detected=False,
                explanation="Cannot compute valid risk for trade levels.",
            )

        # Target: measured move = range width subtracted from breakdown point.
        target = round(entry - range_width, 4)

        # ---- Explanation ----

        explanation = (
            f"{ticker} broke down below a {self.CONSOLIDATION_BARS}-day "
            f"consolidation range ({range_low:.2f} - {range_high:.2f}, "
            f"width {range_pct:.1%}). Close at {close:.2f} is below the "
            f"range low with {rel_vol:.2f}x relative volume confirming the move. "
            f"Price is below the EMA 20 ({ema_20:.2f})"
        )
        if ema_50 is not None:
            explanation += f" and EMA 50 ({ema_50:.2f})"
        explanation += (
            f". RSI at {rsi:.1f}. "
            f"Short entry at {entry:.2f}, stop at {stop:.2f}, "
            f"target at {target:.2f} (measured move)."
            if rsi is not None
            else (
                f". Short entry at {entry:.2f}, stop at {stop:.2f}, "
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
