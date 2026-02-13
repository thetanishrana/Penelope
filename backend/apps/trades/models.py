from decimal import Decimal
from typing import Optional

from django.conf import settings
from django.db import models

from apps.market_data.models import Stock
from apps.setups.models import Setup


class TradeStatus(models.TextChoices):
    """Lifecycle states for a trade plan."""

    PLANNED = "PLANNED", "Planned"
    ACTIVE = "ACTIVE", "Active"
    CLOSED_WIN = "CLOSED_WIN", "Closed (Win)"
    CLOSED_LOSS = "CLOSED_LOSS", "Closed (Loss)"
    CANCELLED = "CANCELLED", "Cancelled"


class TradePlan(models.Model):
    """
    A user's trade plan built around a detected setup.

    Stores the planned entry, stop, and target prices as well as
    position-sizing info.  Once the trade is executed, the actual
    entry/exit prices and realised PnL are recorded.
    """

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="trade_plans",
    )
    stock = models.ForeignKey(
        Stock,
        on_delete=models.CASCADE,
        related_name="trade_plans",
    )
    setup = models.ForeignKey(
        Setup,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="trade_plans",
        help_text="The setup that originated this trade plan, if any.",
    )

    # --- Planned levels ---
    entry_price = models.DecimalField(
        max_digits=10,
        decimal_places=4,
        help_text="Planned entry price.",
    )
    stop_loss = models.DecimalField(
        max_digits=10,
        decimal_places=4,
        help_text="Planned stop-loss price.",
    )
    target_price = models.DecimalField(
        max_digits=10,
        decimal_places=4,
        help_text="Planned profit-target price.",
    )
    shares = models.PositiveIntegerField(
        help_text="Number of shares to trade.",
    )
    risk_amount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        help_text="Dollar amount at risk (shares * |entry - stop|).",
    )
    risk_reward_ratio = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        help_text="Planned reward-to-risk ratio.",
    )

    # --- Status ---
    status = models.CharField(
        max_length=15,
        choices=TradeStatus.choices,
        default=TradeStatus.PLANNED,
    )

    # --- Actuals (filled after execution) ---
    actual_entry_price = models.DecimalField(
        max_digits=10,
        decimal_places=4,
        null=True,
        blank=True,
        help_text="Actual fill price on entry.",
    )
    actual_exit_price = models.DecimalField(
        max_digits=10,
        decimal_places=4,
        null=True,
        blank=True,
        help_text="Actual fill price on exit.",
    )
    actual_pnl = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True,
        help_text="Realised profit or loss in USD.",
    )

    notes = models.TextField(
        blank=True,
        default="",
        help_text="Free-form notes about this trade.",
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "trade plan"
        verbose_name_plural = "trade plans"

    def __str__(self) -> str:
        return (
            f"{self.user.email} | {self.stock.ticker} | "
            f"{self.get_status_display()}"
        )

    # ------------------------------------------------------------------
    # Computed properties
    # ------------------------------------------------------------------

    @property
    def r_multiple(self) -> Optional[Decimal]:
        """
        Return the R-multiple for this trade.

        R-multiple = actual_pnl / risk_amount.  A value of 1.0 means the
        trade returned exactly the planned risk; 2.0 means twice, etc.
        Returns ``None`` if either value is missing or risk_amount is zero.
        """
        if self.actual_pnl is not None and self.risk_amount:
            return self.actual_pnl / self.risk_amount
        return None
