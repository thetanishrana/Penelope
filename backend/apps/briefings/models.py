from django.db import models

from apps.market_data.models import Stock


class CatalystType(models.TextChoices):
    """Known categories of market-moving catalysts."""

    EARNINGS = "EARNINGS", "Earnings"
    FOMC = "FOMC", "FOMC Meeting"
    CPI = "CPI", "CPI Release"
    PPI = "PPI", "PPI Release"
    JOBS = "JOBS", "Jobs Report"
    EX_DIVIDEND = "EX_DIVIDEND", "Ex-Dividend Date"
    FDA = "FDA", "FDA Decision"
    OTHER = "OTHER", "Other"


class Catalyst(models.Model):
    """
    An upcoming or recent catalyst event that may move a stock or the
    broader market.

    When ``stock`` is NULL the catalyst is considered a market-wide event
    (e.g. FOMC, CPI, Jobs).
    """

    stock = models.ForeignKey(
        Stock,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="catalysts",
        help_text="Leave blank for market-wide events.",
    )
    catalyst_type = models.CharField(
        max_length=20,
        choices=CatalystType.choices,
        help_text="Category of the catalyst.",
    )
    event_date = models.DateField(
        db_index=True,
        help_text="Date the event occurs or is expected.",
    )
    description = models.TextField(
        help_text="Details about the catalyst event.",
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["event_date"]
        verbose_name = "catalyst"
        verbose_name_plural = "catalysts"

    def __str__(self) -> str:
        label = self.stock.ticker if self.stock else "MARKET"
        return f"{label} | {self.get_catalyst_type_display()} | {self.event_date}"
