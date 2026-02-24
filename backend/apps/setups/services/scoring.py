"""
Scoring service for detected trading setups.

Combines pattern quality, historical win rate, and risk/reward ratio
into a single composite score used for ranking.
"""

from __future__ import annotations

import logging
from typing import Optional

from apps.setups.models import SetupType
from apps.setups.services.pattern_detectors.base import PatternResult

logger = logging.getLogger(__name__)


# Baseline win rates per setup type, derived from backtesting benchmarks.
BASELINE_WIN_RATES: dict[str, float] = {
    SetupType.PULLBACK_MA: 0.55,
    SetupType.BREAKOUT: 0.50,
    SetupType.MEAN_REVERSION: 0.52,
    SetupType.BULLISH_ENGULFING: 0.48,
    SetupType.BEARISH_ENGULFING: 0.47,
    SetupType.BREAKDOWN: 0.48,
    SetupType.EPISODIC_PIVOT: 0.52,
}

# Default win rate for any unknown setup type.
DEFAULT_WIN_RATE = 0.50


class ScoringService:
    """
    Score a detected pattern and produce a composite ranking metric.

    The composite score blends:
      - 40 %  pattern quality  (from the detector, 0-100)
      - 30 %  historical win rate  (baseline lookup, scaled to 0-100)
      - 30 %  normalised risk/reward ratio  (capped at 100)
    """

    def score(
        self,
        pattern_result: PatternResult,
        setup_type: str,
    ) -> dict:
        """
        Compute all scoring dimensions for a single detected setup.

        Parameters
        ----------
        pattern_result : PatternResult
            Output from a pattern detector (must have ``detected=True``).
        setup_type : str
            The ``SetupType`` choice string.

        Returns
        -------
        dict
            Keys: ``pattern_quality``, ``historical_win_rate``,
            ``risk_reward_ratio``, ``normalized_rr``, ``composite_score``.
        """
        # ---- Pattern quality ----
        pattern_quality = max(min(pattern_result.pattern_quality, 100.0), 0.0)

        # ---- Historical win rate ----
        historical_win_rate = BASELINE_WIN_RATES.get(setup_type, DEFAULT_WIN_RATE)

        # ---- Risk / reward ratio ----
        entry = pattern_result.suggested_entry
        stop = pattern_result.suggested_stop
        target = pattern_result.suggested_target

        risk_reward_ratio = self._compute_risk_reward(entry, stop, target)
        normalized_rr = min(risk_reward_ratio * 25.0, 100.0)

        # ---- Composite ----
        composite_score = (
            0.4 * pattern_quality
            + 0.3 * (historical_win_rate * 100.0)
            + 0.3 * normalized_rr
        )
        composite_score = round(composite_score, 2)

        return {
            "pattern_quality": round(pattern_quality, 2),
            "historical_win_rate": round(historical_win_rate, 4),
            "risk_reward_ratio": round(risk_reward_ratio, 2),
            "normalized_rr": round(normalized_rr, 2),
            "composite_score": composite_score,
        }

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------

    @staticmethod
    def _compute_risk_reward(
        entry: Optional[float],
        stop: Optional[float],
        target: Optional[float],
    ) -> float:
        """
        Safely compute reward-to-risk ratio.

        Handles both long setups (stop < entry < target) and short
        setups (target < entry < stop).

        Returns 0.0 when the inputs are invalid or would cause division
        by zero.
        """
        if entry is None or stop is None or target is None:
            return 0.0

        risk = abs(entry - stop)
        if risk <= 0:
            return 0.0

        reward = abs(target - entry)
        if reward <= 0:
            return 0.0

        return reward / risk
