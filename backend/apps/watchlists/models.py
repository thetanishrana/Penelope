from django.conf import settings
from django.db import models

from apps.market_data.models import Stock


class Watchlist(models.Model):
    """
    A named watchlist belonging to a user.

    Each user may create multiple watchlists (e.g. "Swing Candidates",
    "Earnings This Week") and populate them with WatchlistItems.
    """

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="watchlists",
    )
    name = models.CharField(
        max_length=100,
        help_text="Display name for this watchlist.",
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = [["user", "name"]]
        ordering = ["name"]
        verbose_name = "watchlist"
        verbose_name_plural = "watchlists"

    def __str__(self) -> str:
        return f"{self.user.email} - {self.name}"


class WatchlistItem(models.Model):
    """
    An individual stock entry within a watchlist, with optional price alerts.
    """

    watchlist = models.ForeignKey(
        Watchlist,
        on_delete=models.CASCADE,
        related_name="items",
    )
    stock = models.ForeignKey(
        Stock,
        on_delete=models.CASCADE,
    )
    alert_price_above = models.DecimalField(
        max_digits=10,
        decimal_places=4,
        null=True,
        blank=True,
        help_text="Trigger an alert when price rises above this level.",
    )
    alert_price_below = models.DecimalField(
        max_digits=10,
        decimal_places=4,
        null=True,
        blank=True,
        help_text="Trigger an alert when price drops below this level.",
    )
    added_price = models.DecimalField(
        max_digits=10,
        decimal_places=4,
        null=True,
        blank=True,
        help_text="Stock close price at the time this item was added.",
    )

    added_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = [["watchlist", "stock"]]
        ordering = ["-added_at"]
        verbose_name = "watchlist item"
        verbose_name_plural = "watchlist items"

    def __str__(self) -> str:
        return f"{self.watchlist.name} / {self.stock.ticker}"


class PriceAlert(models.Model):
    """
    A triggered price alert for a watchlist item.

    Created by the ``check_price_alerts`` Celery task when a stock's
    latest price crosses one of the user's alert thresholds.
    """

    ALERT_TYPE_CHOICES = [
        ("ABOVE", "Price Above"),
        ("BELOW", "Price Below"),
    ]

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="price_alerts",
    )
    watchlist_item = models.ForeignKey(
        WatchlistItem,
        on_delete=models.CASCADE,
        related_name="triggered_alerts",
    )
    stock = models.ForeignKey(
        Stock,
        on_delete=models.CASCADE,
    )
    alert_type = models.CharField(
        max_length=10,
        choices=ALERT_TYPE_CHOICES,
    )
    threshold_price = models.DecimalField(max_digits=10, decimal_places=4)
    triggered_price = models.DecimalField(max_digits=10, decimal_places=4)
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["user", "-created_at"]),
            models.Index(fields=["user", "is_read"]),
        ]
        verbose_name = "price alert"
        verbose_name_plural = "price alerts"

    def __str__(self) -> str:
        return (
            f"{self.stock.ticker} {self.get_alert_type_display()} "
            f"{self.threshold_price} (triggered at {self.triggered_price})"
        )
