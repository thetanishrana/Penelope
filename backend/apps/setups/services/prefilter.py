"""
Pre-filter service for setup discovery.

Applies fast Django ORM filters against the latest DailyBar indicators
to narrow the universe of active stocks down to a manageable set of
candidates before running the more expensive pattern detectors.
"""

from __future__ import annotations

import logging
from typing import Optional

from django.db.models import (
    F,
    OuterRef,
    Q,
    QuerySet,
    Subquery,
)

from apps.market_data.models import DailyBar, Stock
from apps.setups.models import SetupType

logger = logging.getLogger(__name__)

# Minimum thresholds for candidate stocks.
MIN_PRICE = 5.0
MAX_PRICE = 500.0
MIN_VOLUME = 500_000
MIN_MARKET_CAP = 500_000_000  # 500 M


class PreFilterService:
    """
    Reduce the stock universe to a short-list of plausible candidates
    for a given setup type using inexpensive ORM queries on pre-computed
    indicator fields.
    """

    def get_candidates(
        self,
        setup_type: str,
        scan_date: Optional["date"] = None,  # noqa: F821
    ) -> QuerySet:
        """
        Return a ``QuerySet[Stock]`` with the latest DailyBar data
        annotated, filtered by base criteria and setup-specific fast
        filters.

        Parameters
        ----------
        setup_type : str
            One of the ``SetupType`` choices.
        scan_date : date, optional
            If provided, only consider bars up to this date.

        Returns
        -------
        QuerySet
            Stock objects that pass the pre-filter.
        """
        # Build a subquery for the latest DailyBar per stock.
        latest_bar_subquery = (
            DailyBar.objects.filter(stock=OuterRef("pk"))
            .order_by("-time")
        )
        if scan_date is not None:
            latest_bar_subquery = latest_bar_subquery.filter(time__lte=scan_date)

        # Annotate each Stock with its latest bar's fields.
        qs = (
            Stock.objects.filter(is_active=True)
            .annotate(
                latest_close=Subquery(latest_bar_subquery.values("close")[:1]),
                latest_open=Subquery(latest_bar_subquery.values("open")[:1]),
                latest_high=Subquery(latest_bar_subquery.values("high")[:1]),
                latest_low=Subquery(latest_bar_subquery.values("low")[:1]),
                latest_volume=Subquery(latest_bar_subquery.values("volume")[:1]),
                latest_ema_9=Subquery(latest_bar_subquery.values("ema_9")[:1]),
                latest_ema_20=Subquery(latest_bar_subquery.values("ema_20")[:1]),
                latest_ema_50=Subquery(latest_bar_subquery.values("ema_50")[:1]),
                latest_ema_200=Subquery(latest_bar_subquery.values("ema_200")[:1]),
                latest_rsi_14=Subquery(latest_bar_subquery.values("rsi_14")[:1]),
                latest_relative_volume=Subquery(
                    latest_bar_subquery.values("relative_volume")[:1]
                ),
                latest_volume_sma_20=Subquery(
                    latest_bar_subquery.values("volume_sma_20")[:1]
                ),
                latest_bar_time=Subquery(latest_bar_subquery.values("time")[:1]),
            )
        )

        # ---- Base criteria ----
        # Must have a latest bar.
        qs = qs.filter(latest_close__isnull=False)

        # Price range.
        qs = qs.filter(latest_close__gte=MIN_PRICE, latest_close__lte=MAX_PRICE)

        # Liquidity: volume_sma_20 > MIN_VOLUME, or raw volume if sma not available.
        volume_filter = Q(latest_volume_sma_20__gt=MIN_VOLUME) | (
            Q(latest_volume_sma_20__isnull=True) & Q(latest_volume__gt=MIN_VOLUME)
        )
        qs = qs.filter(volume_filter)

        # Market cap (when available).
        qs = qs.filter(
            Q(market_cap__gte=MIN_MARKET_CAP) | Q(market_cap__isnull=True)
        )

        # ---- Setup-specific fast filters ----
        qs = self._apply_setup_filter(qs, setup_type)

        count = qs.count()
        logger.info(
            "PreFilter for %s: %d candidates after fast filter.", setup_type, count
        )

        return qs

    # ------------------------------------------------------------------
    # Private helpers
    # ------------------------------------------------------------------

    def _apply_setup_filter(self, qs: QuerySet, setup_type: str) -> QuerySet:
        """Apply per-type ORM-level filters to further narrow candidates."""

        if setup_type == SetupType.PULLBACK_MA:
            # EMA alignment: ema_9 > ema_20 > ema_50.
            qs = qs.filter(
                latest_ema_9__isnull=False,
                latest_ema_20__isnull=False,
                latest_ema_50__isnull=False,
                latest_ema_9__gt=F("latest_ema_20"),
                latest_ema_20__gt=F("latest_ema_50"),
            )
            # RSI in a reasonable range.
            qs = qs.filter(
                latest_rsi_14__isnull=False,
                latest_rsi_14__gte=35,
                latest_rsi_14__lte=70,
            )

        elif setup_type == SetupType.BREAKOUT:
            # Price above EMA 20 and elevated relative volume.
            qs = qs.filter(
                latest_ema_20__isnull=False,
                latest_close__gt=F("latest_ema_20"),
            )
            qs = qs.filter(
                Q(latest_relative_volume__gte=1.3)
                | Q(latest_relative_volume__isnull=True)
            )

        elif setup_type == SetupType.MEAN_REVERSION:
            # RSI < 35 and price above EMA 200 (or EMA 200 available).
            qs = qs.filter(
                latest_rsi_14__isnull=False,
                latest_rsi_14__lt=35,
            )
            qs = qs.filter(
                Q(latest_close__gt=F("latest_ema_200"))
                | Q(latest_ema_200__isnull=True)
            )

        elif setup_type == SetupType.BULLISH_ENGULFING:
            # Broad filter: price above EMA 200 (or ema_200 available).
            qs = qs.filter(
                Q(latest_close__gt=F("latest_ema_200"))
                | Q(latest_ema_200__isnull=True)
            )

        elif setup_type == SetupType.BEARISH_ENGULFING:
            # Bearish engulfing: RSI elevated (above 50) or near resistance.
            qs = qs.filter(
                Q(latest_rsi_14__gte=50) | Q(latest_rsi_14__isnull=True)
            )

        elif setup_type == SetupType.BREAKDOWN:
            # Breakdown: price below EMA 20, volume confirmation.
            qs = qs.filter(
                latest_ema_20__isnull=False,
                latest_close__lt=F("latest_ema_20"),
            )
            qs = qs.filter(
                Q(latest_relative_volume__gte=1.3)
                | Q(latest_relative_volume__isnull=True)
            )

        elif setup_type == SetupType.EPISODIC_PIVOT:
            # Episodic pivot: volume surge proxy + momentum.
            qs = qs.filter(
                Q(latest_relative_volume__gte=1.5)
                | Q(latest_relative_volume__isnull=True)
            )
            qs = qs.filter(
                Q(latest_rsi_14__gte=50) | Q(latest_rsi_14__isnull=True)
            )

        else:
            logger.warning("Unknown setup type '%s'; no extra filter applied.", setup_type)

        return qs
