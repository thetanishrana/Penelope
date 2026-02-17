from django.db import models

from apps.market_data.models import Stock


class SetupType(models.TextChoices):
    """Enumeration of supported setup / pattern types."""

    PULLBACK_MA = "PULLBACK_MA", "Pullback to Moving Average"
    BREAKOUT = "BREAKOUT", "Breakout"
    MEAN_REVERSION = "MEAN_REVERSION", "Mean Reversion"
    BULLISH_ENGULFING = "BULLISH_ENGULFING", "Bullish Engulfing"
    BEARISH_ENGULFING = "BEARISH_ENGULFING", "Bearish Engulfing"
    BREAKDOWN = "BREAKDOWN", "Breakdown"
    EPISODIC_PIVOT = "EPISODIC_PIVOT", "Episodic Pivot"


class Setup(models.Model):
    """
    A detected trading setup for a specific stock on a specific date.

    Each setup captures the pattern type, scoring metrics (confidence,
    pattern quality, historical win rate, risk/reward, composite),
    suggested trade levels, a human-readable explanation, and the raw
    feature data used by the detector.
    """

    stock = models.ForeignKey(
        Stock,
        on_delete=models.CASCADE,
        related_name="setups",
    )
    scan_date = models.DateField(
        db_index=True,
        help_text="The date on which the scan detected this setup.",
    )
    setup_type = models.CharField(
        max_length=30,
        choices=SetupType.choices,
        help_text="Category of the detected pattern.",
    )

    # --- Scoring ---
    confidence_score = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        help_text="Overall confidence in the setup (0-100).",
    )
    pattern_quality = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        help_text="Quality of the chart pattern itself (0-100).",
    )
    historical_win_rate = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        help_text="Backtested win rate for this pattern type on this stock.",
    )
    risk_reward_ratio = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        help_text="Reward-to-risk ratio for the suggested trade.",
    )
    composite_score = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        help_text="Weighted composite of all scoring dimensions.",
    )

    # --- Suggested trade levels ---
    suggested_entry = models.DecimalField(
        max_digits=10,
        decimal_places=4,
        help_text="Suggested entry price.",
    )
    suggested_stop = models.DecimalField(
        max_digits=10,
        decimal_places=4,
        help_text="Suggested stop-loss price.",
    )
    suggested_target = models.DecimalField(
        max_digits=10,
        decimal_places=4,
        help_text="Suggested profit-target price.",
    )

    # --- Details ---
    explanation = models.TextField(
        help_text="Plain-English explanation of why this setup was flagged.",
    )
    features = models.JSONField(
        default=dict,
        blank=True,
        help_text="Raw feature data produced by the pattern detector.",
    )
    rank = models.PositiveIntegerField(
        null=True,
        blank=True,
        help_text="Rank among setups for the same scan_date.",
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-composite_score"]
        unique_together = [["stock", "scan_date", "setup_type"]]
        verbose_name = "setup"
        verbose_name_plural = "setups"

    def __str__(self) -> str:
        return (
            f"{self.stock.ticker} | {self.get_setup_type_display()} | "
            f"{self.scan_date} (score={self.composite_score})"
        )
