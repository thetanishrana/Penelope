"""
Discovery pipeline -- the top-level orchestrator for setup scanning.

For each supported setup type the pipeline:
  1. Pre-filters the stock universe down to plausible candidates.
  2. Loads recent daily bars into a DataFrame.
  3. Runs the appropriate pattern detector.
  4. Scores every detected setup.
  5. Ranks all setups and persists the top 20 to the database.
"""

from __future__ import annotations

import logging
import time
from datetime import date
from decimal import Decimal
from typing import Optional

import pandas as pd
from django.utils import timezone

from apps.market_data.models import DailyBar
from apps.setups.models import Setup, SetupType
from apps.setups.services.pattern_detectors.base import BasePatternDetector, PatternResult
from apps.setups.services.pattern_detectors.bearish_engulfing import BearishEngulfingDetector
from apps.setups.services.pattern_detectors.breakdown import BreakdownDetector
from apps.setups.services.pattern_detectors.breakout import BreakoutDetector
from apps.setups.services.pattern_detectors.bullish_engulfing import BullishEngulfingDetector
from apps.setups.services.pattern_detectors.episodic_pivot import EpisodicPivotDetector
from apps.setups.services.pattern_detectors.mean_reversion import MeanReversionDetector
from apps.setups.services.pattern_detectors.pullback_ma import PullbackMADetector
from apps.setups.services.prefilter import PreFilterService
from apps.setups.services.scoring import ScoringService

logger = logging.getLogger(__name__)

# Number of recent daily bars to load for each candidate.
LOOKBACK_BARS = 50

# Maximum setups to persist per scan.
TOP_N = 20

# Map each SetupType to its detector class.
DETECTOR_MAP: dict[str, BasePatternDetector] = {
    SetupType.PULLBACK_MA: PullbackMADetector(),
    SetupType.BREAKOUT: BreakoutDetector(),
    SetupType.MEAN_REVERSION: MeanReversionDetector(),
    SetupType.BULLISH_ENGULFING: BullishEngulfingDetector(),
    SetupType.BEARISH_ENGULFING: BearishEngulfingDetector(),
    SetupType.BREAKDOWN: BreakdownDetector(),
    SetupType.EPISODIC_PIVOT: EpisodicPivotDetector(),
}

# Column ordering expected by the pattern detectors.
BAR_COLUMNS = [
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
]


class DiscoveryPipeline:
    """
    End-to-end setup discovery pipeline.

    Usage::

        pipeline = DiscoveryPipeline()
        saved = pipeline.run()
    """

    def __init__(self) -> None:
        self.prefilter = PreFilterService()
        self.scorer = ScoringService()

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def run(self, scan_date: Optional[date] = None) -> list[Setup]:
        """
        Execute the full discovery pipeline.

        Parameters
        ----------
        scan_date : date, optional
            The date to scan against.  Defaults to today in the Django
            configured timezone.

        Returns
        -------
        list[Setup]
            The saved Setup objects (up to ``TOP_N``), ordered by rank.
        """
        if scan_date is None:
            scan_date = timezone.localdate()

        t0 = time.monotonic()
        logger.info("Starting setup discovery for %s.", scan_date)

        total_candidates = 0
        all_detected: list[dict] = []

        for setup_type in SetupType.values:
            detector = DETECTOR_MAP.get(setup_type)
            if detector is None:
                logger.warning("No detector registered for %s -- skipping.", setup_type)
                continue

            try:
                detected = self._scan_type(setup_type, detector, scan_date)
                total_candidates += detected["candidates_screened"]
                all_detected.extend(detected["results"])
            except Exception:
                logger.exception(
                    "Error scanning setup type %s on %s.", setup_type, scan_date
                )

        # Sort by composite_score descending and take top N.
        all_detected.sort(key=lambda d: d["composite_score"], reverse=True)
        top = all_detected[:TOP_N]

        # Assign ranks.
        for rank, item in enumerate(top, start=1):
            item["rank"] = rank

        # Persist.
        saved = self._persist(top, scan_date)

        elapsed = round(time.monotonic() - t0, 2)
        logger.info(
            "%d candidates screened, %d setups detected, top %d saved, took %.2fs.",
            total_candidates,
            len(all_detected),
            len(saved),
            elapsed,
        )

        return saved

    # ------------------------------------------------------------------
    # Internal helpers
    # ------------------------------------------------------------------

    def _scan_type(
        self,
        setup_type: str,
        detector: BasePatternDetector,
        scan_date: date,
    ) -> dict:
        """
        Run a single setup type through pre-filter, detection, and scoring.

        Returns a dict with ``candidates_screened`` (int) and ``results``
        (list of dicts ready for persistence).
        """
        candidates = self.prefilter.get_candidates(setup_type, scan_date=scan_date)
        candidate_list = list(candidates.values_list("pk", "ticker", named=True))

        results: list[dict] = []
        screened = 0

        for candidate in candidate_list:
            stock_id = candidate.pk
            ticker = candidate.ticker
            screened += 1

            try:
                df = self._load_bars(stock_id, scan_date)
                if df.empty:
                    continue

                result: PatternResult = detector.detect(df, ticker)
                if not result.detected:
                    continue

                scores = self.scorer.score(result, setup_type)

                results.append(
                    {
                        "stock_id": stock_id,
                        "ticker": ticker,
                        "setup_type": setup_type,
                        "pattern_result": result,
                        "scores": scores,
                        "composite_score": scores["composite_score"],
                    }
                )
            except Exception:
                logger.debug(
                    "Error processing %s for %s.", ticker, setup_type, exc_info=True
                )
                continue

        logger.info(
            "%s: screened %d candidates, detected %d setups.",
            setup_type,
            screened,
            len(results),
        )

        return {"candidates_screened": screened, "results": results}

    def _load_bars(self, stock_id: int, scan_date: date) -> pd.DataFrame:
        """
        Load the last ``LOOKBACK_BARS`` daily bars for a stock into a
        pandas DataFrame with columns matching ``BAR_COLUMNS``.
        """
        bars = (
            DailyBar.objects.filter(stock_id=stock_id, time__lte=scan_date)
            .order_by("-time")[:LOOKBACK_BARS]
        )

        rows = list(
            bars.values(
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
        )

        if not rows:
            return pd.DataFrame(columns=BAR_COLUMNS)

        df = pd.DataFrame(rows)

        # Convert Decimal fields to float for numeric operations.
        decimal_cols = [
            "open",
            "high",
            "low",
            "close",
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
            "relative_volume",
        ]
        for col in decimal_cols:
            if col in df.columns:
                df[col] = pd.to_numeric(df[col], errors="coerce")

        # volume and volume_sma_20 are integers; ensure they are numeric.
        for col in ("volume", "volume_sma_20"):
            if col in df.columns:
                df[col] = pd.to_numeric(df[col], errors="coerce")

        # Sort chronologically (oldest first) so iloc[-1] is the latest bar.
        df = df.sort_values("time").reset_index(drop=True)

        return df

    def _persist(self, items: list[dict], scan_date: date) -> list[Setup]:
        """
        Bulk-create (or update on conflict) Setup records for the
        top-ranked detections.
        """
        if not items:
            return []

        setup_objects: list[Setup] = []

        for item in items:
            pr: PatternResult = item["pattern_result"]
            scores = item["scores"]

            setup_objects.append(
                Setup(
                    stock_id=item["stock_id"],
                    scan_date=scan_date,
                    setup_type=item["setup_type"],
                    confidence_score=Decimal(str(scores["composite_score"])),
                    pattern_quality=Decimal(str(scores["pattern_quality"])),
                    historical_win_rate=Decimal(str(scores["historical_win_rate"])),
                    risk_reward_ratio=Decimal(str(scores["risk_reward_ratio"])),
                    composite_score=Decimal(str(scores["composite_score"])),
                    suggested_entry=Decimal(str(pr.suggested_entry)),
                    suggested_stop=Decimal(str(pr.suggested_stop)),
                    suggested_target=Decimal(str(pr.suggested_target)),
                    explanation=pr.explanation,
                    features=pr.features,
                    rank=item.get("rank"),
                )
            )

        saved = Setup.objects.bulk_create(
            setup_objects,
            update_conflicts=True,
            unique_fields=["stock", "scan_date", "setup_type"],
            update_fields=[
                "confidence_score",
                "pattern_quality",
                "historical_win_rate",
                "risk_reward_ratio",
                "composite_score",
                "suggested_entry",
                "suggested_stop",
                "suggested_target",
                "explanation",
                "features",
                "rank",
            ],
        )

        logger.info("Persisted %d setup records for %s.", len(saved), scan_date)
        return saved
