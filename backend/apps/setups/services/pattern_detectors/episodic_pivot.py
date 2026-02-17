"""
Episodic pivot pattern detector.

Identifies stocks that gap up significantly on massive volume — typically
driven by earnings surprises, FDA approvals, or other binary catalysts.
These "episodic pivots" often mark the start of a new trend leg.
"""

from __future__ import annotations

import logging

import pandas as pd

from apps.setups.services.pattern_detectors.base import (
    BasePatternDetector,
    PatternResult,
)

logger = logging.getLogger(__name__)


class EpisodicPivotDetector(BasePatternDetector):
    """Detect gap-up episodic pivots on elevated volume."""

    name = "episodic_pivot"

    GAP_THRESHOLD = 0.04  # 4% minimum gap
    VOLUME_THRESHOLD = 2.0  # 2x average volume
    MIN_BARS = 10  # Need enough prior bars for context

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def detect(self, df: pd.DataFrame, ticker: str) -> PatternResult:
        if not self._has_enough_data(df, min_bars=self.MIN_BARS):
            return PatternResult(detected=False, explanation="Insufficient data.")

        try:
            last = df.iloc[-1]
            prev = df.iloc[-2]
        except IndexError:
            return PatternResult(detected=False, explanation="Insufficient data.")

        # ---- Extract values ----
        close = self._f(last, "close")
        open_ = self._f(last, "open")
        high = self._f(last, "high")
        low = self._f(last, "low")
        prev_close = self._f(prev, "close")
        rel_vol = self._f(last, "relative_volume")
        volume = self._f(last, "volume")
        vol_sma = self._f(last, "volume_sma_20")
        ema_9 = self._f(last, "ema_9")
        ema_20 = self._f(last, "ema_20")
        ema_50 = self._f(last, "ema_50")
        rsi = self._f(last, "rsi_14")

        if any(v is None for v in [close, open_, high, low, prev_close]):
            return PatternResult(detected=False, explanation="Missing price data.")

        # Compute relative volume from raw data if field is unavailable.
        if rel_vol is None and volume is not None and vol_sma is not None and vol_sma > 0:
            rel_vol = volume / vol_sma
        if rel_vol is None:
            rel_vol = 1.0

        # ---- Required conditions ----

        # 1. Gap up > 4%.
        gap_pct = (open_ - prev_close) / prev_close if prev_close > 0 else 0
        if gap_pct < self.GAP_THRESHOLD:
            return PatternResult(
                detected=False,
                explanation=f"Gap ({gap_pct:.1%}) below {self.GAP_THRESHOLD:.0%} threshold.",
            )

        # 2. Volume > 2x average.
        if rel_vol < self.VOLUME_THRESHOLD:
            return PatternResult(
                detected=False,
                explanation=f"Relative volume ({rel_vol:.2f}x) below {self.VOLUME_THRESHOLD:.1f}x threshold.",
            )

        # ---- Quality scoring (0-100) ----

        # Gap magnitude beyond 4% threshold (+25 max).
        # At 8% gap -> 25 pts; at 4% gap -> 0 pts.
        gap_excess = gap_pct - self.GAP_THRESHOLD
        gap_score = min(gap_excess / 0.04 * 25.0, 25.0)
        gap_score = max(gap_score, 0.0)

        # Closes in upper half of day's range (+20 max).
        day_range = high - low
        if day_range > 0:
            range_position = (close - low) / day_range
            close_score = range_position * 20.0
        else:
            close_score = 10.0  # neutral
        close_score = min(close_score, 20.0)

        # Above all key MAs (+20 max, ~6.7 per MA).
        ma_score = 0.0
        ma_count = 0
        for ma_val, label in [(ema_9, "ema_9"), (ema_20, "ema_20"), (ema_50, "ema_50")]:
            if ma_val is not None and ma_val > 0:
                ma_count += 1
                if close > ma_val:
                    ma_score += 6.67
        if ma_count == 0:
            ma_score = 10.0  # neutral when no MAs available
        ma_score = min(ma_score, 20.0)

        # RSI > 50 (+15 max).
        if rsi is not None:
            if rsi > 50:
                rsi_score = min((rsi - 50) * 0.3, 15.0)
            else:
                rsi_score = 0.0
        else:
            rsi_score = 7.5  # neutral

        # Prior consolidation: low relative volume in prior bars (+20 max).
        # Low avg relative_volume in the 5 bars before the pivot signals
        # that volume surged unexpectedly.
        prior_bars = df.iloc[-7:-1] if len(df) >= 7 else df.iloc[:-1]
        prior_rel_vols = prior_bars["relative_volume"].dropna()
        if len(prior_rel_vols) >= 3:
            avg_prior_rv = float(prior_rel_vols.mean())
            # Lower prior volume = higher score. At 0.5x avg -> 20 pts; at 1.5x -> 0 pts.
            consol_score = max(20.0 * (1.0 - (avg_prior_rv - 0.5) / 1.0), 0.0)
            consol_score = min(consol_score, 20.0)
        else:
            consol_score = 10.0  # neutral

        pattern_quality = round(
            gap_score + close_score + ma_score + rsi_score + consol_score, 2
        )
        pattern_quality = min(pattern_quality, 100.0)

        # ---- Trade levels ----

        entry = round(close, 4)
        # Stop: gap fill level (previous day's close).
        stop = round(prev_close, 4)

        if stop >= entry:
            return PatternResult(
                detected=False,
                explanation="Stop >= entry; gap closed intraday.",
            )

        risk = entry - stop
        # Target: 2:1 R:R.
        target = round(entry + 2.0 * risk, 4)

        # ---- Explanation ----

        explanation = (
            f"{ticker} gapped up {gap_pct:.1%} on {rel_vol:.1f}x relative volume, "
            f"signaling an episodic pivot. Open at {open_:.2f} vs prior close {prev_close:.2f}. "
            f"Closed at {close:.2f}"
        )
        if high != close:
            range_pos_pct = (close - low) / day_range * 100 if day_range > 0 else 0
            explanation += f" ({range_pos_pct:.0f}% of day's range)"
        explanation += "."

        if ema_50 is not None:
            above_emas = []
            if ema_9 is not None and close > ema_9:
                above_emas.append(f"EMA 9 ({ema_9:.2f})")
            if ema_20 is not None and close > ema_20:
                above_emas.append(f"EMA 20 ({ema_20:.2f})")
            if close > ema_50:
                above_emas.append(f"EMA 50 ({ema_50:.2f})")
            if above_emas:
                explanation += f" Above {', '.join(above_emas)}."

        if rsi is not None:
            explanation += f" RSI at {rsi:.1f}."

        explanation += (
            f" Entry at {entry:.2f}, stop at {stop:.2f} (gap fill), "
            f"target at {target:.2f} (2:1 R:R)."
        )

        features = {
            "gap_pct": round(gap_pct, 4),
            "relative_volume": round(rel_vol, 4),
            "prev_close": round(prev_close, 4),
            "range_position": round((close - low) / day_range, 4) if day_range > 0 else 0.5,
            "ema_9": round(ema_9, 4) if ema_9 is not None else None,
            "ema_20": round(ema_20, 4) if ema_20 is not None else None,
            "ema_50": round(ema_50, 4) if ema_50 is not None else None,
            "rsi_14": round(rsi, 2) if rsi is not None else None,
            "gap_score": round(gap_score, 2),
            "close_score": round(close_score, 2),
            "ma_score": round(ma_score, 2),
            "rsi_score": round(rsi_score, 2),
            "consol_score": round(consol_score, 2),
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
