from django.contrib import admin

from apps.trades.models import TradePlan


@admin.register(TradePlan)
class TradePlanAdmin(admin.ModelAdmin):
    """Admin configuration for TradePlan."""

    list_display = (
        "user",
        "stock",
        "status",
        "entry_price",
        "stop_loss",
        "target_price",
        "shares",
        "risk_amount",
        "actual_pnl",
        "created_at",
    )
    list_filter = ("status", "created_at")
    search_fields = (
        "user__email",
        "stock__ticker",
        "stock__name",
        "notes",
    )
    ordering = ("-created_at",)
    raw_id_fields = ("user", "stock", "setup")
    date_hierarchy = "created_at"
