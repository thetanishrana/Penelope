"""
Base classes for pattern detection.

Every concrete pattern detector inherits from ``BasePatternDetector`` and
returns a ``PatternResult`` dataclass describing whether the pattern was
found, its quality score, suggested trade levels, and supporting features.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Optional

import pandas as pd


@dataclass
class PatternResult:
    """Container for the output of a single pattern detection run."""

    detected: bool
    pattern_quality: float = 0.0  # 0-100
    suggested_entry: Optional[float] = None
    suggested_stop: Optional[float] = None
    suggested_target: Optional[float] = None
    explanation: str = ""
    features: dict = field(default_factory=dict)


class BasePatternDetector(ABC):
    """
    Abstract base for all pattern detectors.

    Sub-classes must set ``name`` and implement ``detect``.
    """

    name: str = "base"

    @abstractmethod
    def detect(self, df: pd.DataFrame, ticker: str) -> PatternResult:
        """Analyse a DataFrame of daily bars and return a detection result."""
        pass

    def _has_enough_data(self, df: pd.DataFrame, min_bars: int = 50) -> bool:
        """Return True when the DataFrame has at least *min_bars* rows."""
        return len(df) >= min_bars

    @staticmethod
    def _f(row: pd.Series, col: str) -> Optional[float]:
        """Extract a value as float, returning None when missing or NaN."""
        try:
            val = row[col]
            if pd.isna(val):
                return None
            return float(val)
        except (KeyError, TypeError, ValueError):
            return None
